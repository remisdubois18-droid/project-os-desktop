/**
 * Chargeur du centre de rappels (A4, UC-15) : son propre chargement (plus de collision avec « Mon travail », dont le
 * compteur de chargement est unique). Une lecture
 * en échec est **dite**, jamais une liste vide trompeuse.
 * Le centre et le déclencheur de la notification de bureau partagent un seul chargement en cours (`loadRemindersShared`).
 */
import type { MeetingHours } from '../../../core/contracts/api/meetings';
import type { Item, Link, PhaseOverview, ProjectSummary } from '../../../core/contracts/entities';
import { decisionReviewDeadlines, SUPERSEDES_LINK_KIND } from '../../../core/decisions/follow-up';
import { toIsoDate } from '../../../core/domain/dates';
import type { WorkcalCalendars } from '../../../core/domain/workcal-resolve';
import { calendarOfPersons, computeReminders, hasItemTrait, plannedDateOf, type CalendarOfPerson, type ReminderPhases, type ReminderProject, type Reminders } from '../../../core/reminders/compute';
import { splitReminders, stageDecider } from '../../../core/reminders/mine';
import { concernsPerson } from '../../../core/people/designation';
import { deliverablesToAccept } from '../../../core/deliverables/for-acceptor';
import { call } from '../../api/client';
import { currentPerson, isMe, namesOf, type Me } from '../../api/me';
import { loadCalendarsByProject, type CalendarsByProject } from '../../api/workcal';
import { ensureLatest, loadGenerations, SupersededLoadError } from '../../api/load-generations';
import type { Skipped, VisaToGive } from './reminders-model';
import { boardCardItems, type BoardCardProject, type CaseCard, type CaseCardProject } from '../../../core/reminders/board-cards';
import { lateCount } from '../../../core/domain/checklist-cases';
import { isClosedItem } from '../../../core/domain/work-due';
import { hiddenIds } from '../../../core/domain/board-archive';
import { withProjectCode } from '../../../core/domain/qualified-ref';

export interface RemindersLoad {
  today: string;
  /** Ce qui concerne la personne, seul compté par le bouton et la notification de bureau (UX-04, D-643) ; `others` : le reste de ses projets. */
  reminders: Reminders;
  others: Reminders;
  /** Rien ne porte le nom de la personne : `reminders` compte tous ses projets et `others` est vide. */
  everyone: boolean;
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
  /** Visas que la personne de cet ordinateur peut donner maintenant, dans ses projets partagés (D-535). Hors de la notification de bureau. */
  visas: VisaToGive[];
}

/** Jour local du poste (date civile), utilisé pour tout calcul de l'interface. */
export const localToday = (): string => toIsoDate(new Date());

const generations = loadGenerations();

/** À appeler quand le centre est démonté (espace quitté) : le chargement en cours cesse d'appeler le noyau. */
export const cancelReminders = (): void => generations.cancel();

/** Le noyau dit lui-même quel visa est attendu de la personne (`canGive`) : son nom dans l'équipe, ses droits, son tour. */
async function visasToGive(project: ProjectSummary, items: readonly Item[], isLatest: () => boolean): Promise<VisaToGive[]> {
  const out: VisaToGive[] = [];
  for (const p of await call('docReview.pending', { projectId: project.id })) {
    ensureLatest(isLatest);
    const { circuits } = await call('docReview.list', { documentId: p.documentId });
    const doc = items.find((i) => i.id === p.documentId);
    if (doc && circuits.some((c) => c.id === p.circuitId && c.reviewers.some((r) => r.canGive))) {
      out.push({ projectId: project.id, projectName: project.name, ...withProjectCode(project), itemId: doc.id, ref: doc.ref, title: doc.title, version: p.version, dueOn: p.dueOn });
    }
  }
  return out;
}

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
  const me = await currentPerson();
  ensureLatest(isLatest);
  /** Éléments au nom de la personne, et projets dont elle décide la fin d'étape. */
  const mineIds = new Set<string>();
  const decides = new Set<string>();

  const inputs: ReminderProject[] = [];
  const boardProjects: BoardCardProject[] = [];
  const caseProjects: CaseCardProject[] = [];
  const visas: VisaToGive[] = [];
  for (const summary of list) {
    if (summary.copy || summary.handedBack) continue; // F3D : une copie rendue sort des rappels (D-136, Q3)
    try {
      ensureLatest(isLatest);
      const detail = await call('projects.get', { id: summary.id });
      ensureLatest(isLatest);
      const items = await call('items.list', { projectId: summary.id });
      const names = namesOf(me);
      for (const i of items) if (names.some((n) => concernsPerson({ typeKey: i.typeKey, subject: { fields: i.fields } }, n, detail.method.definition))) mineIds.add(i.id);
      if (names.length > 0) for (const e of deliverablesToAccept(detail.method.definition, items, names)) mineIds.add(e.id);
      let phases: ReminderPhases | null = null;
      if (detail.method.definition.phases.length > 0) {
        ensureLatest(isLatest);
        try {
          const overview: PhaseOverview = await call('phases.overview', { projectId: summary.id });
          phases = { current: overview.current, phases: overview.phases };
          if (isMe(me, stageDecider(detail.method.definition, overview)?.person)) decides.add(summary.id);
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
      if (own && !own.calendarOf) (skipped.carriedUnread ??= []).push(summary.name);
      else if (loaded?.state.carried?.some((c) => c.projectId === summary.id)) (skipped.carried ??= []).push(summary.name);
      inputs.push({ id: summary.id, name: summary.name, code: summary.code, definition: detail.method.definition, items, fields: detail.project.fields, phases, links, meetingHours, ...(own ?? {}) });
      if (summary.teamRights) {
        ensureLatest(isLatest);
        try {
          visas.push(...(await visasToGive(summary, items, isLatest)));
        } catch (e) {
          if (e instanceof SupersededLoadError) throw e;
          skipped.visas = (skipped.visas ?? 0) + 1;
        }
      }
      // Cartes du tableau : la marque « Terminé » n'est lue que s'il y a une carte candidate datée.
      // Lecture en échec : la marque est « non lue » (jamais « aucune cochée »).
      let cards = boardCardItems(detail.method.definition, items);
      // Cases en retard (T7, étape 11 bis) : `checklist.counts` ne rend jamais de texte.
      // Les échéances sont comptées ici avec la date du jour du chargeur. Une case d'un élément terminé ou annulé n'attend plus rien.
      let lateCards: CaseCard[] = [];
      ensureLatest(isLatest);
      try {
        const { counts } = await call('checklist.counts', { projectId: summary.id });
        // Un élément terminé ou annulé par son statut n'attend plus rien, même sans case « Terminé » cochée au tableau.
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
  // D-794 : les suites d'un projet clôturé ou archivé se rappellent encore, et elles seules.
  try {
    for (const { id, typeKey } of await call('followups.projects', {})) {
      try {
        ensureLatest(isLatest);
        const detail = await call('projects.get', { id });
        ensureLatest(isLatest);
        const items = await call('items.list', { projectId: id, typeKeys: [typeKey] });
        const names = namesOf(me);
        const { definition } = detail.method;
        for (const i of items) if (names.some((n) => concernsPerson({ typeKey, subject: { fields: i.fields } }, n, definition))) mineIds.add(i.id);
        inputs.push({ id, name: detail.project.name, code: detail.project.code, definition, items, phases: null, links: [], ...(carriedOf.has(id) ? { calendarOf: carriedOf.get(id) ?? null } : {}) });
      } catch (e) {
        if (e instanceof SupersededLoadError) throw e;
        skipped.failed++;
      }
    }
  } catch (e) {
    if (e instanceof SupersededLoadError) throw e;
    skipped.failed++;
  }
  ensureLatest(isLatest);
  const all = computeReminders(inputs, today, calendarOf);
  const meetings = me ? await myMeetings(all, me, isLatest) : { mine: [], unread: [] };
  for (const id of meetings.mine) mineIds.add(id);
  // Une réunion non lue est rappelée, sans décider à elle seule que quelque chose porte le nom de la personne.
  const unread = new Set(meetings.unread);
  const everyone = mineIds.size === 0 && decides.size === 0;
  const { mine, others } = splitReminders(all, (l) => everyone || (l.itemId === null ? decides.has(l.projectId) : mineIds.has(l.itemId) || unread.has(l.itemId)));
  return { today, reminders: mine, others, everyone, skipped, boardProjects, caseProjects, visas };
}

/** Réunions rappelées où la personne est attendue ; participants non lus : la réunion est rappelée, mieux vaut trop qu'une réunion manquée. */
async function myMeetings(all: Reminders, me: Me, isLatest: () => boolean): Promise<{ mine: string[]; unread: string[] }> {
  const mine: string[] = [];
  const unread: string[] = [];
  for (const l of all.groups.find((g) => g.key === 'meetings')?.lines ?? []) {
    ensureLatest(isLatest);
    try {
      const { participants } = await call('meetings.get', { meetingId: l.itemId! });
      if (participants.some((p) => isMe(me, p.name))) mine.push(l.itemId!);
    } catch {
      unread.push(l.itemId!);
    }
  }
  return { mine, unread };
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
