/**
 * Rappels du jour (A4, UC-15, UC-20, UC-29) : calcul pur. Retards et décisions viennent de `computeCockpit`, une seule règle de retard.
 * Un élément n'apparaît que dans le premier groupe qui le concerne ; les échéances des modules (`MODULE_DEADLINES`) viennent en dernier.
 * Le centre et la notification de bureau prennent leurs nombres ici.
 */
import { withProjectCode } from '../domain/qualified-ref';
import type { DependencyConflictKind, DependencyEdge } from '../contracts/api/portfolio';
import type { MeetingHours } from '../contracts/api/meetings';
import type { FieldValues, Item, Link, PhaseState } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { computeCockpit } from '../domain/cockpit';
import { OPEN_STATE_CATEGORIES } from '../domain/dashboard';
import { dayNumber } from '../domain/dates';
import { dayAhead } from '../domain/last-day';
import { findState, findType, findWorkflow, roleDate } from '../domain/method-model';
import { calendarFor, type WorkcalCalendars } from '../domain/workcal-resolve';
import { compareMeetingStart } from '../meetings/order';
import type { WorkCalendar } from '../domain/workdays';
import { dueOr } from '../domain/work-due';
import { riskReviewDeadlines } from '../raid/review';
import { decisionReviewDeadlines } from '../decisions/follow-up';
import { deliverableAcceptDeadlines } from '../deliverables/to-accept';
import { procurementNoticeDeadlines } from '../procurement/reminders';
import { complianceDeadlines } from '../compliance/reminders';
import { guestsDeadlines } from '../guests/reminders';
import { trainingDeadlines } from '../training/reminders';
import { incomeDeadlines } from '../income/reminders';
import { followupDeadlines } from '../followups/reminders';
import type { ModuleDeadlineHelper } from './module-deadlines';
import { assigneeOf, reminderWork, SOON_DAYS, type CalendarOfPerson, type ReminderWork } from './work';

export type { ModuleDeadline, ModuleDeadlineHelper } from './module-deadlines';
export { assigneeOf, reminderWork, SOON_DAYS, type CalendarOfPerson, type ReminderWork } from './work';

/** Réunions rappelées : aujourd'hui et le prochain jour de travail (« demain » compté en jours de travail ; à ratifier). */
export const MEETING_DAYS = 1;

let departure: WorkCalendar | null = null;
/** Calendrier de départ (Q3) : lundi à vendredi, fériés de métropole proposés. Sert quand l'appelant ne donne aucun calendrier. */
export const departureCalendarOf: CalendarOfPerson = () => (departure ??= calendarFor(null, { team: null, people: [], project: null }).calendar);

/**
 * Calendrier de chaque personne tiré des jours de travail lus (`workcal.get`), mémorisé par nom pour un chargement ; chaque jour compté prend le
 * rythme en vigueur au jour `asOf` (CAL-r). Même résolution que le centre de rappels (`calendarFor`) ; « Mon travail » l'emploie (X-F2).
 */
export function calendarOfPersons(cals: WorkcalCalendars, asOf: string): CalendarOfPerson {
  const memo = new Map<string, WorkCalendar>();
  return (who) => {
    const key = who ?? '';
    let cal = memo.get(key);
    if (!cal) memo.set(key, (cal = calendarFor(who, cals, { asOf }).calendar));
    return cal;
  };
}

/** `calendarOf` donné, sinon le départ ; `null` : aucun calendrier (compte en jours du calendrier). */
export function resolveCalendarOf(calendarOf: CalendarOfPerson | null | undefined): CalendarOfPerson | null {
  return calendarOf === undefined ? departureCalendarOf : calendarOf;
}

export const REMINDER_GROUP_ORDER = ['overdue', 'milestones', 'meetings', 'soon', 'decisions', 'modules'] as const;
export type ReminderGroupKey = (typeof REMINDER_GROUP_ORDER)[number];

/** Vue d'ensemble des phases d'un projet, réduite à ce que le calcul lit (`phases.overview`). */
export interface ReminderPhases {
  current: string | null;
  phases: readonly Pick<PhaseState, 'key' | 'label' | 'status' | 'plannedEnd'>[];
}

export interface ReminderProject {
  id: string;
  name: string;
  /** Code du projet, écrit devant les références des lignes (RCD-19). */
  code?: string | null;
  definition: MethodDefinition;
  items: readonly Item[];
  /** Champs du projet : sa TVA y est réglée (D-1455) ; absents, les montants se lisent tels qu'écrits. */
  fields?: FieldValues;
  phases?: ReminderPhases | null;
  /** Liens de remplacement des décisions (D-572) ; absents : aucune décision n'est tenue pour remplacée. */
  links?: readonly Link[];
  /** Heures des réunions, par identifiant ; absentes : les réunions d'un même jour se suivent par la référence. */
  meetingHours?: ReadonlyMap<string, MeetingHours>;
  /** Copie partielle reçue (lecture seule) : jamais de rappel. */
  copy?: boolean;
  /**
   * Calendrier de ce projet (CAL-i, D-177), à trois états : **absent**, le calendrier commun donné à `computeReminders` ; **`null`**, jours non lus (copie
   * des jours portés par un prêt illisible) : les lignes de ce projet restent en jours du calendrier ; **une fonction**, ce calendrier (projet tenu par un prêt).
   */
  calendarOf?: CalendarOfPerson | null;
}

export interface ReminderLine {
  group: ReminderGroupKey;
  projectId: string;
  projectName: string;
  /** Code du projet, absent s'il n'en a pas (RCD-19). */
  projectCode?: string;
  /** `null` pour la sortie d'une phase (aucun élément). */
  itemId: string | null;
  ref: string | null;
  title: string;
  /** AAAA-MM-JJ ; `null` pour une décision sans date. */
  date: string | null;
  /** Écart en jours avec aujourd'hui (négatif : en retard) ; `null` sans date. */
  days: number | null;
  /** Clé de la phase pour une sortie de phase, sinon `null`. */
  phaseKey: string | null;
  /** Élément au statut « bloqué » (règle du tableau de bord) ; absent sinon. */
  blocked?: true;
  /** Compte en jours de travail (CAL-e) ; absent : les jours du calendrier, seuls, sont connus. */
  work?: ReminderWork;
  /** Heures d'une réunion ; absentes : journée entière, non lues, ou autre élément. */
  hours?: MeetingHours;
}

export interface Reminders {
  groups: { key: ReminderGroupKey; lines: ReminderLine[] }[];
  counts: Record<ReminderGroupKey, number>;
  total: number;
}

/** Aides « échéances des modules », dans l'ordre d'appel. Un module ajoute ici une ligne, rien d'autre. */
export const MODULE_DEADLINES: readonly ModuleDeadlineHelper[] = [riskReviewDeadlines, procurementNoticeDeadlines, decisionReviewDeadlines, deliverableAcceptDeadlines, complianceDeadlines, trainingDeadlines, guestsDeadlines, incomeDeadlines, followupDeadlines];

const REF_ORDER = new Intl.Collator('fr', { numeric: true });

/**
 * L'élément porte-t-il ce trait (`milestone`, `meeting`) par son type ? Seul prédicat de trait des rappels et des jalons à surveiller, repris
 * par « Mon travail » (X-F2) pour savoir s'il faut lire les dépendances. Distinct de `isMilestoneType` (Gantt), qui compte aussi un type à seul rôle « date ».
 */
export function hasItemTrait(def: MethodDefinition, i: Pick<Item, 'typeKey'>, trait: 'meeting' | 'milestone'): boolean {
  return !!findType(def, i.typeKey)?.traits.includes(trait);
}

/** Date d'un jalon ou d'une réunion : rôle « date », sinon « échéance », sinon « début » (une seule lecture, rappels et jalons à surveiller). */
export function plannedDateOf(def: MethodDefinition, i: Item): string | null {
  return roleDate(findType(def, i.typeKey), i.fields, 'date', 'due', 'start');
}

/** Compte en jours de travail d'une ligne, avec le calendrier de la personne responsable (sinon de l'équipe) ; rien sans calendrier ni date. */
function workFor(calOf: CalendarOfPerson | null, def: MethodDefinition, item: Item | null, today: string, date: string | null): { work?: ReminderWork } {
  const w = calOf && date !== null ? reminderWork(calOf(item ? assigneeOf(def, item) : null), today, date) : undefined;
  return w ? { work: w } : {};
}

function byDateThenRef(a: ReminderLine, b: ReminderLine): number {
  if (a.date !== b.date) return (a.date ?? '9999') < (b.date ?? '9999') ? -1 : 1;
  return REF_ORDER.compare(a.ref ?? '', b.ref ?? '');
}

/**
 * `calendarOf` : le calendrier de travail de la personne nommée responsable (sinon l'équipe) ; absent : le départ (lundi à vendredi) ; `null` :
 * aucun calendrier lu, les lignes restent en jours du calendrier. « En retard » et le groupe d'une ligne ne dépendent jamais du calendrier.
 */
export function computeReminders(projects: readonly ReminderProject[], today: string, calendarOf?: CalendarOfPerson | null): Reminders {
  const base = dayNumber(today);
  const commonCalOf = resolveCalendarOf(calendarOf);
  const lines: Record<ReminderGroupKey, ReminderLine[]> = { overdue: [], milestones: [], meetings: [], soon: [], decisions: [], modules: [] };

  for (const p of projects) {
    if (p.copy) continue;
    const def = p.definition;
    const calOf = p.calendarOf === undefined ? commonCalOf : p.calendarOf; // CAL-i : le calendrier propre au projet tenu par un prêt, `null` = jours non lus
    const items = p.items.filter((i) => !i.deletedAt && !i.copy);
    const cockpit = computeCockpit(def, [...items], today);
    const byId = new Map(items.map((i) => [i.id, i]));
    const blocked = new Set(cockpit.blocked.map((e) => e.id));
    const placed = new Set<string>();
    const gap = (date: string | null) => (date === null ? null : dayNumber(date) - base);
    const workOf = (item: Item | null, date: string | null) => workFor(calOf, def, item, today, date);
    /** Jours de travail après aujourd'hui jusqu'à `date` (horizons) ; sans calendrier, l'écart en jours du calendrier. */
    const afterOf = (item: Item | null, date: string): number => workOf(item, date).work?.after ?? dayNumber(date) - base;
    const add = (group: ReminderGroupKey, item: Item, date: string | null) => {
      placed.add(item.id);
      lines[group].push({ group, projectId: p.id, projectName: p.name, ...withProjectCode(p), itemId: item.id, ref: item.ref, title: item.title, date, days: gap(date), phaseKey: null, ...(blocked.has(item.id) ? { blocked: true as const } : {}), ...workOf(item, date) });
    };
    const isOpen = (i: Item) => {
      const category = findState(findWorkflow(def, i.typeKey), i.state)?.category ?? null;
      return category === null || OPEN_STATE_CATEGORIES.includes(category);
    };
    const hasTrait = (i: Item, trait: 'meeting' | 'milestone') => hasItemTrait(def, i, trait);
    const dateOf = (i: Item, ...roles: ('due' | 'date' | 'start')[]) => roleDate(findType(def, i.typeKey), i.fields, ...roles);

    // 1. En retard : le calcul du tableau de bord, tel quel.
    for (const e of cockpit.overdue) {
      const item = byId.get(e.id);
      if (item) add('overdue', item, e.date);
    }

    for (const i of items) {
      if (placed.has(i.id) || !isOpen(i)) continue;
      // 2. Jalons : élément de trait « jalon » proche ou dépassé.
      if (hasTrait(i, 'milestone')) {
        const date = dayAhead(def, i, today) ?? plannedDateOf(def, i);
        if (date !== null && (dayNumber(date) < base || afterOf(i, date) <= SOON_DAYS)) add('milestones', i, date);
        continue;
      }
      // 3. Réunions : aujourd'hui et demain.
      if (hasTrait(i, 'meeting')) {
        const date = plannedDateOf(def, i);
        if (date !== null && dayNumber(date) >= base && afterOf(i, date) <= MEETING_DAYS) {
          add('meetings', i, date);
          const hours = p.meetingHours?.get(i.id);
          if (hours) lines.meetings.at(-1)!.hours = hours;
        }
        continue;
      }
    }

    // Sortie de la phase courante : jalon de phase dépassé ou proche ; sans date planifiée, rien.
    const current = p.phases?.phases.find((ph) => ph.key === p.phases?.current && ph.status === 'active');
    if (current?.plannedEnd && (dayNumber(current.plannedEnd) < base || afterOf(null, current.plannedEnd) <= SOON_DAYS)) {
      lines.milestones.push({
        group: 'milestones',
        projectId: p.id,
        projectName: p.name,
        ...withProjectCode(p),
        itemId: null,
        ref: null,
        title: `Sortie de l’étape « ${current.label} »`,
        date: current.plannedEnd,
        days: gap(current.plannedEnd),
        phaseKey: current.key,
        ...workOf(null, current.plannedEnd),
      });
    }

    // 4. Échéances proches : aujourd'hui, demain et jusqu'à +3 jours.
    for (const i of items) {
      if (placed.has(i.id) || !isOpen(i) || hasTrait(i, 'milestone') || hasTrait(i, 'meeting')) continue;
      const date = dueOr(def, i, dateOf(i, 'due'));
      if (date !== null && dayNumber(date) >= base && afterOf(i, date) <= SOON_DAYS) add('soon', i, date);
    }

    // 5. Décisions attendues : le calcul du tableau de bord, tel quel.
    for (const e of cockpit.pendingDecisions) {
      const item = byId.get(e.id);
      if (item && !placed.has(item.id)) add('decisions', item, e.date);
    }

    // 6. Échéances des modules : les aides de `MODULE_DEADLINES`, après tous les autres groupes.
    for (const helper of MODULE_DEADLINES) {
      for (const d of helper(def, items, today, calOf, p.links, p.fields)) {
        if (!byId.has(d.item.id)) continue;
        if (placed.has(d.item.id)) {
          // Somme déjà en retard ou proche : sa ligne dit le justificatif à remettre, s'il y en a un (D-796).
          // Livrable remis, déjà en retard ou proche : sa ligne dit qu'une réponse est attendue, et de qui.
          const line = helper === deliverableAcceptDeadlines || helper === incomeDeadlines ? REMINDER_GROUP_ORDER.flatMap((k) => lines[k]).find((l) => l.itemId === d.item.id && l.projectId === p.id) : undefined;
          if (line) line.title = d.title;
          continue;
        }
        add('modules', d.item, d.date);
        lines.modules[lines.modules.length - 1]!.title = d.title;
      }
    }
  }

  for (const key of REMINDER_GROUP_ORDER) lines[key].sort(byDateThenRef);
  lines.meetings.sort(compareMeetingStart);
  const counts = Object.fromEntries(REMINDER_GROUP_ORDER.map((k) => [k, lines[k].length])) as Record<ReminderGroupKey, number>;
  return { groups: REMINDER_GROUP_ORDER.map((key) => ({ key, lines: lines[key] })), counts, total: REMINDER_GROUP_ORDER.reduce((n, k) => n + counts[k], 0) };
}

/* ------------------------------------------------------------------ Jalons à surveiller (MANDAT-AUTONOMIE, extension F, X-F2) */

/**
 * Genres de conflit de dépendance qui disent qu'un prédécesseur en retard menace son aval (EXT-F-3) : amont non terminé dont l'échéance
 * est passée, amont qui finit après le début ou l'échéance de l'aval (règle du Gantt, L1-A). Un amont supprimé ou annulé est une autre
 * question (il n'y a plus de retard à rattraper) : il reste dans l'onglet « Dépendances ».
 */
export const LATE_PREDECESSOR_KINDS: readonly DependencyConflictKind[] = ['upstream_overdue', 'upstream_after_start', 'upstream_after_due'];

/** Prédécesseur en retard d'un jalon : extrémité amont telle que `portfolio.dependencies` la rend, et l'explication du conflit (même texte). */
export interface MilestoneThreat {
  itemId: string;
  projectId: string;
  /** Projet du prédécesseur, écrit devant sa référence (RCD-19) : il peut être dans un autre projet que le jalon. */
  projectName: string;
  projectCode?: string;
  ref: string;
  title: string;
  /** Explication des conflits retenus, mot pour mot celle de l'onglet « Dépendances » (`dependencyConflicts`). */
  message: string;
}

/**
 * Pourquoi un jalon est à surveiller : `overdue`, sa date est passée (comparaison de dates, comme « En retard ») ; `soon`, il tombe dans
 * l'horizon des rappels (`SOON_DAYS` jours de travail) ; `threatened`, ni l'un ni l'autre, mais un prédécesseur en retard le menace.
 */
export type MilestoneWatchReason = 'overdue' | 'soon' | 'threatened';

/** Ligne de « Jalons à surveiller » : la ligne des rappels, la personne responsable du jalon et ses prédécesseurs en retard. */
export interface MilestoneWatchLine extends ReminderLine {
  reason: MilestoneWatchReason;
  /** Personne responsable du jalon (rôle `assignee` du type) ; `null` : non renseignée, ou sortie d'étape (le décideur est dit ailleurs). */
  assignee: string | null;
  /** Prédécesseurs directs en retard (liens « dépend de » dont ce jalon est l'aval) ; vide : aucun connu. */
  threats: MilestoneThreat[];
}

/**
 * Jalons à surveiller dès l'accueil (EXT-F-3) : jalons **dépassés ou proches** et sorties de l'étape courante dépassées ou proches — les
 * lignes de `computeReminders` (groupe « Jalons », plus un jalon que le groupe « En retard » a pris parce que son type le date par une
 * échéance), sans seconde règle d'horizon ni de retard — puis jalons **menacés par un prédécesseur en retard** : jalon ouvert aval d'une
 * arête de `portfolio.dependencies` qui porte un conflit de `LATE_PREDECESSOR_KINDS`. Les conflits sont ceux du module (`buildEdges`, règle
 * du Gantt), jamais recalculés ici. Seules comptent les arêtes dont les deux extrémités sont lues en clair (`nature` absente ou `real`) :
 * une extrémité masquée, réduite ou de remplacement n'apprend ni retard ni date, et ne fait rien apparaître (accès limité).
 * Projets en copie partielle : rien, comme les rappels. Ordre : date, puis référence ; sans date à la fin.
 */
export function computeMilestoneWatch(
  projects: readonly ReminderProject[],
  today: string,
  calendarOf?: CalendarOfPerson | null,
  edges: readonly DependencyEdge[] = [],
): MilestoneWatchLine[] {
  const reminders = computeReminders(projects, today, calendarOf);
  const commonCalOf = resolveCalendarOf(calendarOf);
  const byProject = new Map(projects.filter((p) => !p.copy).map((p) => [p.id, p]));
  const itemOf = (p: ReminderProject, id: string | null) => (id === null ? undefined : p.items.find((i) => i.id === id && !i.deletedAt && !i.copy));
  const isMilestone = (p: ReminderProject, i: Item) => hasItemTrait(p.definition, i, 'milestone');
  const clear = (nature: string | undefined) => nature === undefined || nature === 'real';
  const threatsOf = (projectId: string, itemId: string): MilestoneThreat[] =>
    edges
      .filter((e) => e.downstream.projectId === projectId && e.downstream.itemId === itemId && clear(e.downstream.nature) && clear(e.upstream.nature))
      .flatMap((e) => {
        // Un prédécesseur par arête : ses conflits retenus dits ensemble (retard et écart de dates d'un même amont).
        const late = e.conflicts.filter((c) => LATE_PREDECESSOR_KINDS.includes(c.kind));
        return late.length === 0 ? [] : [{ itemId: e.upstream.itemId, projectId: e.upstream.projectId, projectName: e.upstream.projectName, ...withProjectCode({ code: e.upstream.projectCode }), ref: e.upstream.ref, title: e.upstream.title, message: late.map((c) => c.message).join(' ') }];
      });

  const out: MilestoneWatchLine[] = [];
  const seen = new Set<string>();
  for (const g of reminders.groups) {
    if (g.key !== 'overdue' && g.key !== 'milestones') continue;
    for (const line of g.lines) {
      const p = byProject.get(line.projectId);
      if (!p) continue;
      const item = itemOf(p, line.itemId);
      if (line.itemId !== null && (!item || !isMilestone(p, item))) continue; // « En retard » : jalons seulement
      if (line.itemId === null && g.key !== 'milestones') continue;
      if (item) seen.add(`${p.id}\u0000${item.id}`);
      const reason: MilestoneWatchReason = line.days !== null && line.days < 0 ? 'overdue' : 'soon';
      out.push({ ...line, reason, assignee: item ? assigneeOf(p.definition, item) : null, threats: item ? threatsOf(p.id, item.id) : [] });
    }
  }
  // Jalons seulement menacés : aval d'un conflit « prédécesseur en retard », ni dépassés ni proches (le conflit dit déjà que l'aval est ouvert).
  const base = dayNumber(today);
  for (const e of edges) {
    const p = byProject.get(e.downstream.projectId);
    if (!p || seen.has(`${p.id}\u0000${e.downstream.itemId}`)) continue;
    const item = itemOf(p, e.downstream.itemId);
    if (!item || !isMilestone(p, item)) continue;
    const threats = threatsOf(p.id, item.id);
    if (threats.length === 0) continue;
    seen.add(`${p.id}\u0000${item.id}`);
    const date = plannedDateOf(p.definition, item);
    const calOf = p.calendarOf === undefined ? commonCalOf : p.calendarOf;
    out.push({
      group: 'milestones',
      projectId: p.id,
      projectName: p.name,
      ...withProjectCode(p),
      itemId: item.id,
      ref: item.ref,
      title: item.title,
      date,
      days: date === null ? null : dayNumber(date) - base,
      phaseKey: null,
      ...workFor(calOf, p.definition, item, today, date),
      reason: 'threatened',
      assignee: assigneeOf(p.definition, item),
      threats,
    });
  }
  return out.sort(byDateThenRef);
}
