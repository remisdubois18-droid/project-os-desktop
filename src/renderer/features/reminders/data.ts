/**
 * Chargeur du centre de rappels (A4, UC-15) : son propre chargement (plus de collision avec « Mon travail », dont le
 * compteur de chargement est unique). Une lecture
 * en échec est **dite**, jamais une liste vide trompeuse.
 * Le centre et le déclencheur de la notification de bureau partagent un seul chargement en cours (`loadRemindersShared`).
 */
import type { MeetingHours } from '../../../core/contracts/api/meetings';
import type { Link, PhaseOverview, ProjectSummary } from '../../../core/contracts/entities';
import { decisionReviewDeadlines, SUPERSEDES_LINK_KIND } from '../../../core/decisions/follow-up';
import { toIsoDate } from '../../../core/domain/dates';
import type { WorkcalCalendars } from '../../../core/domain/workcal-resolve';
import { calendarOfPersons, computeReminders, hasItemTrait, plannedDateOf, type CalendarOfPerson, type ReminderPhases, type ReminderProject, type Reminders } from '../../../core/reminders/compute';
import { call } from '../../api/client';
import { loadCalendarsByProject, type CalendarsByProject } from '../../api/workcal';
import { ensureLatest, loadGenerations, SupersededLoadError } from '../../api/load-generations';
import type { Skipped } from './reminders-model';
import { boardCardItems, type BoardCardProject, type CaseCard, type CaseCardProject } from '../../../core/reminders/board-cards';
import { lateCount } from '../../../core/domain/checklist-cases';
import { isClosedItem } from '../../../core/domain/work-due';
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

/** Jour local du poste (date civile), utilisé pour tout calcul de l'interface. */
export const localToday = (): string => toIsoDate(new Date());

const generations = loadGenerations();

/** À appeler quand le centre est démonté (espace quitté) : le chargement en cours cesse d'appeler le noyau. */
export const cancelReminders = (): void => generations.cancel();

export async function loadReminders(): Promise<RemindersLoad> {
  const isLatest = generations.start();
  const today = localToday();
  const skipped: Skipped = { failed: 0, phases: 0 };
  // Jours de travail (CAL-e, D-162) : lus une fois, par le crochet unique (`call`) — aucune lecture du tableau de bord.
  // Non lus (échec) : les nombres restent en jours du calendrier, et l'écran le dit.
  // CAL-i (D-177) : un seul `workcal.get` donne aussi le calendrier de chaque projet tenu par un prêt (jamais la liste des relais).
  let calendars: WorkcalCalendars | null = null;
  let loaded: CalendarsByProject | null = null;
  try {
    loaded = await loadCalendarsByProject();
    calendars = loaded.common;
  } catch {
    skipped.workdaysUnread = true;
  }
  ensureLatest(isLatest);
  // Un calendrier par nom, mémorisé pour le chargement ; chaque jour compté prend le rythme en vigueur ce jour-là (CAL-r, Demande 21). Les rappels ne lisent rien des règles d'échéance.
  // Mandat D-288, X-F2 : enveloppe unique `calendarOfPersons` (noyau des rappels), partagée avec « Mon travail » (retouche de la coordination, CH-12).
  const calendarOf: CalendarOfPerson | null = calendars ? calendarOfPersons(calendars, today) : null;
  const carriedOf = new Map<string, CalendarOfPerson | null>();
  for (const [id, cals] of loaded?.byProject ?? []) carriedOf.set(id, cals ? calendarOfPersons(cals, today) : null);
  const list: ProjectSummary[] = await call('projects.list', { status: ['active'] });
  ensureLatest(isLatest);

  const inputs: ReminderProject[] = [];
  const boardProjects: BoardCardProject[] = [];
  const caseProjects: CaseCardProject[] = [];
  for (const summary of list) {
    if (summary.copy || summary.handedBack) continue; // F3D : une copie rendue sort des rappels (D-136, Q3)
    try {
      ensureLatest(isLatest);
      const detail = await call('projects.get', { id: summary.id });
      ensureLatest(isLatest);
      const items = await call('items.list', { projectId: summary.id });
      let phases: ReminderPhases | null = null;
      if (detail.method.definition.phases.length > 0) {
        ensureLatest(isLatest);
        try {
          const overview: PhaseOverview = await call('phases.overview', { projectId: summary.id });
          phases = { current: overview.current, phases: overview.phases };
        } catch {
          skipped.phases++;
        }
      }
      // D-572 : liens de remplacement, lus seulement si une relecture approche ; lecture en échec : le rappel reste.
      let links: Link[] = [];
      if (decisionReviewDeadlines(detail.method.definition, items, today, null).length > 0) {
        ensureLatest(isLatest);
        try {
          links = await call('links.list', { projectId: summary.id, kind: SUPERSEDES_LINK_KIND });
        } catch {
          links = [];
        }
      }
      // Heures des réunions, lues seulement si une réunion vient ; lecture en échec : les réunions restent, sans leur heure.
      let meetingHours: ReadonlyMap<string, MeetingHours> = new Map();
      if (items.some((i) => hasItemTrait(detail.method.definition, i, 'meeting') && (plannedDateOf(detail.method.definition, i) ?? '') >= today)) {
        ensureLatest(isLatest);
        try {
          meetingHours = new Map(Object.entries(await call('meetings.hours', { projectId: summary.id })));
        } catch {
          // Heures non lues : l'ordre du jour près suffit, les rappels restent.
        }
      }
      // CAL-i : un projet tenu par un prêt se compte avec les jours portés (ou « jours non lus » : les lignes restent en jours du calendrier, avec la note).
      const own = carriedOf.has(summary.id) ? { calendarOf: carriedOf.get(summary.id) ?? null } : null;
      if (own) (own.calendarOf ? (skipped.carried ??= []) : (skipped.carriedUnread ??= [])).push(summary.name);
      inputs.push({ id: summary.id, name: summary.name, code: summary.code, definition: detail.method.definition, items, phases, links, meetingHours, ...(own ?? {}) });
      // Cartes du tableau : la marque « Terminé » n'est lue que s'il y a une carte candidate datée.
      // Lecture en échec : la marque est « non lue » (jamais « aucune cochée »).
      let cards = boardCardItems(detail.method.definition, items);
      // Cases en retard (T7, étape 11 bis) : `checklist.counts` ne rend jamais de texte.
      // Les échéances sont comptées ici avec la date du jour du chargeur. Une case d'un élément terminé ou annulé n'attend plus rien.
      let lateCards: CaseCard[] = [];
      ensureLatest(isLatest);
      try {
        const { counts } = await call('checklist.counts', { projectId: summary.id });
        lateCards = items
          .filter((i) => !i.deletedAt && !i.copy && !isClosedItem(detail.method.definition, i, false) && lateCount(counts[i.id]?.dues ?? [], today) > 0)
          .map((i) => ({ id: i.id, ref: i.ref, title: i.title, dues: counts[i.id]!.dues }));
      } catch {
        // Cases non lues : seules les lignes des cases manquent, les autres rappels restent.
      }
      // Archive (T4a, T4b, D-69) : une carte archivée, ou rangée dans une colonne archivée, ne rappelle plus. L'archive n'est lue que s'il y a une carte candidate ;
      // lecture impossible : toutes les cartes restent.
      if (cards.length > 0 || lateCards.length > 0) {
        ensureLatest(isLatest);
        try {
          const state = await call('board.getArchive', { projectId: summary.id });
          const archived = hiddenIds(state.cards, state.columns);
          cards = cards.filter((c) => !archived.has(c.id));
          lateCards = lateCards.filter((c) => !archived.has(c.id));
        } catch {
          // Archive non lue : mieux vaut rappeler une carte archivée qu'en taire une.
        }
      }
      if (cards.length > 0 || lateCards.length > 0) {
        let doneIds: Set<string> | null = null;
        ensureLatest(isLatest);
        try {
          doneIds = new Set((await call('board.getDone', { projectId: summary.id })).done.map((r) => r.itemId));
        } catch {
          doneIds = null;
        }
        // Marque « Terminé » non lue : les cartes du tableau ne sont pas rappelées (dit), les cases non plus (jamais « aucune cochée »).
        if (doneIds === null && cards.length > 0) skipped.doneUnread = (skipped.doneUnread ?? 0) + 1;
        if (cards.length > 0) boardProjects.push({ id: summary.id, name: summary.name, code: summary.code, definition: detail.method.definition, items: cards, doneIds, calendarOf: own ? own.calendarOf : calendarOf });
        if (doneIds !== null) {
          const open = lateCards.filter((c) => !doneIds!.has(c.id));
          if (open.length > 0) caseProjects.push({ id: summary.id, name: summary.name, code: summary.code, cards: open });
        }
      }
    } catch (e) {
      if (e instanceof SupersededLoadError) throw e;
      skipped.failed++;
    }
  }
  ensureLatest(isLatest);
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
