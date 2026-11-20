/**
 * Chargeur du centre de rappels (A4, UC-15) : son propre chargement (plus de collision avec « Mon travail », dont le
 * compteur de chargement est unique). Droits lus sans trace (`readProjectRights`, `callIfAllowed`) : aucun appel refusé
 * n'est inscrit au Journal ; une lecture sautée faute de droit ou en échec est **dite**, jamais une liste vide trompeuse.
 * Le centre et le déclencheur de la notification de bureau partagent un seul chargement en cours (`loadRemindersShared`).
 */
import type { PhaseOverview, ProjectSummary } from '../../../core/contracts/entities';
import { toIsoDate } from '../../../core/domain/dates';
import { calendarFor, type WorkcalCalendars } from '../../../core/domain/workcal-resolve';
import type { WorkCalendar } from '../../../core/domain/workdays';
import { computeReminders, MODULE_DEADLINES, type CalendarOfPerson, type ReminderPhases, type ReminderProject, type Reminders } from '../../../core/reminders/compute';
import { call, callFor } from '../../api/client';
import { loadCalendarsByProject, type CalendarsByProject } from '../../api/workcal';
import { callIfAllowed, loadGenerations, readProjectRights, SupersededLoadError } from '../../components/permissions';
import type { Skipped } from './reminders-model';
import { boardCardItems, type BoardCardProject, type CaseCard, type CaseCardProject } from '../../../core/reminders/board-cards';
import { lateCount } from '../../../core/domain/checklist-cases';
import { hiddenIds } from '../../../core/domain/board-archive';

export interface RemindersLoad {
  today: string;
  reminders: Reminders;
  skipped: Skipped;
  /**
   * Cartes du tableau (TL1B, D-69) : par projet, les cartes retenues et datées (référence, titre, date) et la marque « Terminé »
   * (`null` : non lue, jamais prise pour « aucune cochée »). Le délai « Me prévenir » s'applique à l'affichage : il ne relit rien.
   * Indépendant de `reminders`, qui est identique avec ou sans ces données.
   */
  boardProjects: BoardCardProject[];
  /**
   * Cases en retard (T7, étape 11 bis) : par projet, les cartes (référence, titre, échéances des cases non cochées) qui ont au moins
   * une case passée, ni terminées ni archivées. Jamais le texte d'une case. Indépendant de `reminders` et de `boardProjects`, donc de la
   * notification de bureau : ces lignes n'entrent dans aucun nombre.
   */
  caseProjects: CaseCardProject[];
}

const RIGHTS = ['projects.get', 'items.list', 'phases.overview', 'board.getDone', 'board.getArchive', 'checklist.counts', ...MODULE_DEADLINES.map((e) => e.needs)] as const;

/** Jour local du poste (date civile), utilisé pour tout calcul de l'interface. */
export const localToday = (): string => toIsoDate(new Date());

const generations = loadGenerations();

/** À appeler quand le centre est démonté (espace quitté) : le chargement en cours cesse d'appeler le noyau. */
export const cancelReminders = (): void => generations.cancel();

export async function loadReminders(): Promise<RemindersLoad> {
  const isLatest = generations.start();
  const today = localToday();
  const skipped: Skipped = { projects: 0, failed: 0, phases: 0 };
  const rights = await readProjectRights(RIGHTS, isLatest);
  rights.ensureCurrent();
  // Jours de travail (CAL-e, D-162) : lus une fois, par le crochet unique, sous le compte décidé (`callFor`, D-121) — aucune lecture du tableau de bord.
  // Non lus (échec) : les nombres restent en jours du calendrier, et l'écran le dit.
  // CAL-i (D-177) : un seul `workcal.get` donne aussi le calendrier de chaque projet tenu par un prêt (jamais la liste des relais).
  let calendars: WorkcalCalendars | null = null;
  let loaded: CalendarsByProject | null = null;
  try {
    loaded = await loadCalendarsByProject(rights.account);
    calendars = loaded.common;
  } catch (e) {
    if (e instanceof SupersededLoadError) throw e;
    skipped.workdaysUnread = true;
  }
  rights.ensureCurrent();
  // Un calendrier par nom, mémorisé pour le chargement ; chaque jour compté prend le rythme en vigueur ce jour-là (CAL-r, Demande 21). Les rappels ne lisent rien des règles d'échéance.
  const calendarFn = (cals: WorkcalCalendars): CalendarOfPerson => {
    const memo = new Map<string, WorkCalendar>();
    return (who) => {
      const key = who ?? '';
      let cal = memo.get(key);
      if (!cal) memo.set(key, (cal = calendarFor(who, cals, { asOf: today }).calendar));
      return cal;
    };
  };
  const calendarOf: CalendarOfPerson | null = calendars ? calendarFn(calendars) : null;
  const carriedOf = new Map<string, CalendarOfPerson | null>();
  for (const [id, cals] of loaded?.byProject ?? []) carriedOf.set(id, cals ? calendarFn(cals) : null);
  const list: ProjectSummary[] | null = await callIfAllowed('projects.list', { status: ['active'] });
  rights.ensureCurrent();
  if (list === null) return { today, reminders: computeReminders([], today, calendarOf), skipped: { ...skipped, list: true }, boardProjects: [], caseProjects: [] };

  const inputs: ReminderProject[] = [];
  const boardProjects: BoardCardProject[] = [];
  const caseProjects: CaseCardProject[] = [];
  for (const summary of list) {
    if (summary.copy || summary.handedBack) continue; // F3D : une copie rendue sort des rappels (D-136, Q3)
    try {
      const can = await rights.forProject(summary.id, false);
      if (!can('projects.get') || !can('items.list')) {
        skipped.projects++;
        continue;
      }
      rights.ensureCurrent();
      const detail = await callFor(rights.account, 'projects.get', { id: summary.id });
      rights.ensureCurrent();
      const items = await callFor(rights.account, 'items.list', { projectId: summary.id });
      let phases: ReminderPhases | null = null;
      if (detail.method.definition.phases.length > 0) {
        if (!can('phases.overview')) skipped.phases++;
        else {
          rights.ensureCurrent();
          try {
            const overview: PhaseOverview = await callFor(rights.account, 'phases.overview', { projectId: summary.id });
            phases = { current: overview.current, phases: overview.phases };
          } catch (e) {
            if (e instanceof SupersededLoadError) throw e;
            skipped.phases++;
          }
        }
      }
      // CAL-i : un projet tenu par un prêt se compte avec les jours portés (ou « jours non lus » : les lignes restent en jours du calendrier, avec la note).
      const own = carriedOf.has(summary.id) ? { calendarOf: carriedOf.get(summary.id) ?? null } : null;
      if (own) (own.calendarOf ? (skipped.carried ??= []) : (skipped.carriedUnread ??= [])).push(summary.name);
      inputs.push({ id: summary.id, name: summary.name, definition: detail.method.definition, items, phases, canRead: can, ...(own ?? {}) });
      // Cartes du tableau : la marque « Terminé » n'est lue que s'il y a une carte candidate datée et si le droit est acquis
      // (aucun appel refusé). Droit absent ou lecture en échec : la marque est « non lue » (jamais « aucune cochée »).
      let cards = boardCardItems(detail.method.definition, items);
      // Cases en retard (T7, étape 11 bis) : `checklist.counts` ne rend que les cartes que le compte lit (jamais de refus, jamais de texte).
      // Les échéances sont comptées ici avec la date du jour du chargeur ; aucune lecture si le droit manque.
      let lateCards: CaseCard[] = [];
      if (can('checklist.counts')) {
        rights.ensureCurrent();
        try {
          const { counts } = await callFor(rights.account, 'checklist.counts', { projectId: summary.id });
          lateCards = items
            .filter((i) => !i.deletedAt && !i.copy && lateCount(counts[i.id]?.dues ?? [], today) > 0)
            .map((i) => ({ id: i.id, ref: i.ref, title: i.title, dues: counts[i.id]!.dues }));
        } catch (e) {
          if (e instanceof SupersededLoadError) throw e;
        }
      }
      // Archive (T4a, T4b, D-69) : une carte archivée, ou rangée dans une colonne archivée, ne rappelle plus. L'archive n'est lue que s'il y a une carte candidate et si le droit
      // est acquis (aucun appel refusé) ; lecture impossible ou droit absent : les cartes restent telles que le compte les lit.
      if ((cards.length > 0 || lateCards.length > 0) && can('board.getArchive')) {
        rights.ensureCurrent();
        try {
          const state = await callFor(rights.account, 'board.getArchive', { projectId: summary.id });
          const archived = hiddenIds(state.cards, state.columns);
          cards = cards.filter((c) => !archived.has(c.id));
          lateCards = lateCards.filter((c) => !archived.has(c.id));
        } catch (e) {
          if (e instanceof SupersededLoadError) throw e;
        }
      }
      if (cards.length > 0 || lateCards.length > 0) {
        let doneIds: Set<string> | null = null;
        if (can('board.getDone')) {
          rights.ensureCurrent();
          try {
            doneIds = new Set((await callFor(rights.account, 'board.getDone', { projectId: summary.id })).done.map((r) => r.itemId));
          } catch (e) {
            if (e instanceof SupersededLoadError) throw e;
          }
        }
        // Marque « Terminé » non lue : les cartes du tableau ne sont pas rappelées (dit), les cases non plus (jamais « aucune cochée »).
        if (doneIds === null && cards.length > 0) skipped.doneUnread = (skipped.doneUnread ?? 0) + 1;
        if (cards.length > 0) boardProjects.push({ id: summary.id, name: summary.name, definition: detail.method.definition, items: cards, doneIds, calendarOf: own ? own.calendarOf : calendarOf });
        if (doneIds !== null) {
          const open = lateCards.filter((c) => !doneIds!.has(c.id));
          if (open.length > 0) caseProjects.push({ id: summary.id, name: summary.name, cards: open });
        }
      }
    } catch (e) {
      if (e instanceof SupersededLoadError) throw e;
      skipped.failed++;
    }
  }
  rights.ensureCurrent();
  return { today, reminders: computeReminders(inputs, today, calendarOf), skipped, boardProjects, caseProjects };
}

let inflight: Promise<RemindersLoad> | null = null;

/**
 * Chargement partagé : le centre et le déclencheur de la notification demandent ensemble au lancement, une seule lecture
 * a lieu. `fresh` (changement de données, minuit) relance une lecture ; la précédente est alors dépassée.
 */
export function loadRemindersShared(fresh = false): Promise<RemindersLoad> {
  if (inflight && !fresh) return inflight;
  const p = loadReminders().finally(() => {
    if (inflight === p) inflight = null;
  });
  inflight = p;
  return p;
}
