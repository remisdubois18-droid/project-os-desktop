/**
 * Rappels du jour (A4, UC-15, UC-20, UC-29) : calcul pur, sans lecture ni écriture. Les retards et les décisions
 * attendues viennent de `computeCockpit` (aucune seconde règle de retard) ; les échéances proches, les jalons et les
 * réunions s'y ajoutent. Un élément n'apparaît qu'une fois, dans le premier groupe qui le concerne :
 * « En retard », « Jalons », « Réunions », « Échéances proches », « Décisions à prendre », puis « Échéances des
 * modules » (BAO-11 : aides de la liste fermée `MODULE_DEADLINES`, chacune sous le droit de lecture qu'elle exige). Les
 * nombres de la notification de bureau sont ceux de ce calcul : une seule fonction pour le centre et la notification
 * (six nombres, `modules` compris).
 */
import type { Item, PhaseState } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { computeCockpit } from '../domain/cockpit';
import { OPEN_STATE_CATEGORIES } from '../domain/dashboard';
import { dayNumber } from '../domain/dates';
import { findState, findType, findWorkflow, roleDate } from '../domain/method-model';
import { calendarFor } from '../domain/workcal-resolve';
import type { WorkCalendar } from '../domain/workdays';
import { riskReviewDeadlines } from '../raid/review';
import { procurementNoticeDeadlines } from '../procurement/reminders';
import type { ModuleDeadlineEntry } from './module-deadlines';
import { assigneeOf, reminderWork, SOON_DAYS, type CalendarOfPerson, type ReminderWork } from './work';

export type { ModuleDeadline, ModuleDeadlineEntry, ModuleDeadlineHelper } from './module-deadlines';
export { assigneeOf, reminderWork, SOON_DAYS, type CalendarOfPerson, type ReminderWork } from './work';

/** Réunions rappelées : aujourd'hui et le prochain jour de travail (« demain » compté en jours de travail ; à ratifier). */
export const MEETING_DAYS = 1;

let departure: WorkCalendar | null = null;
/** Calendrier de départ (Q3) : lundi à vendredi, fériés de métropole proposés. Sert quand l'appelant ne donne aucun calendrier. */
export const departureCalendarOf: CalendarOfPerson = () => (departure ??= calendarFor(null, { team: null, people: [], project: null }).calendar);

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
  definition: MethodDefinition;
  items: readonly Item[];
  phases?: ReminderPhases | null;
  /** Copie partielle reçue (lecture seule) : jamais de rappel. */
  copy?: boolean;
  /**
   * Calendrier de ce projet (CAL-i, D-177), à trois états : **absent**, le calendrier commun donné à `computeReminders` ; **`null`**, jours non lus (copie
   * des jours portés par un prêt illisible) : les lignes de ce projet restent en jours du calendrier ; **une fonction**, ce calendrier (projet tenu par un prêt).
   */
  calendarOf?: CalendarOfPerson | null;
  /**
   * Droits de lecture du compte dans ce projet, tels que l'écran les a déjà lus (aucun appel de plus) : une aide « échéances des modules »
   * n'est appelée que si le droit qu'elle exige (`ModuleDeadlineEntry.needs`) est acquis. **Absent** : aucune restriction (calcul pur, hors équipe).
   */
  canRead?: (method: string) => boolean;
}

export interface ReminderLine {
  group: ReminderGroupKey;
  projectId: string;
  projectName: string;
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
  /** Compte en jours de travail (CAL-e) ; absent : les jours du calendrier, seuls, sont connus. */
  work?: ReminderWork;
}

export interface Reminders {
  groups: { key: ReminderGroupKey; lines: ReminderLine[] }[];
  counts: Record<ReminderGroupKey, number>;
  total: number;
}

/**
 * Liste fermée des aides « échéances des modules », dans l'ordre d'appel, chacune avec le droit de lecture qu'elle exige
 * (`ReminderProject.canRead`). Types : `module-deadlines.ts`. Un module ajoute ici une ligne, rien d'autre.
 */
export const MODULE_DEADLINES: readonly ModuleDeadlineEntry[] = [{ needs: 'risks.register', helper: riskReviewDeadlines }, { needs: 'procurement.summary', helper: procurementNoticeDeadlines }];

const REF_ORDER = new Intl.Collator('fr', { numeric: true });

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
    const placed = new Set<string>();
    const gap = (date: string | null) => (date === null ? null : dayNumber(date) - base);
    const workOf = (item: Item | null, date: string | null): { work?: ReminderWork } => {
      const w = calOf && date !== null ? reminderWork(calOf(item ? assigneeOf(def, item) : null), today, date) : undefined;
      return w ? { work: w } : {};
    };
    /** Jours de travail après aujourd'hui jusqu'à `date` (horizons) ; sans calendrier, l'écart en jours du calendrier. */
    const afterOf = (item: Item | null, date: string): number => workOf(item, date).work?.after ?? dayNumber(date) - base;
    const add = (group: ReminderGroupKey, item: Item, date: string | null) => {
      placed.add(item.id);
      lines[group].push({ group, projectId: p.id, projectName: p.name, itemId: item.id, ref: item.ref, title: item.title, date, days: gap(date), phaseKey: null, ...workOf(item, date) });
    };
    const isOpen = (i: Item) => {
      const category = findState(findWorkflow(def, i.typeKey), i.state)?.category ?? null;
      return category === null || OPEN_STATE_CATEGORIES.includes(category);
    };
    const hasTrait = (i: Item, trait: 'meeting' | 'milestone') => !!findType(def, i.typeKey)?.traits.includes(trait);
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
        const date = dateOf(i, 'date', 'due', 'start');
        if (date !== null && (dayNumber(date) < base || afterOf(i, date) <= SOON_DAYS)) add('milestones', i, date);
        continue;
      }
      // 3. Réunions : aujourd'hui et demain.
      if (hasTrait(i, 'meeting')) {
        const date = dateOf(i, 'date', 'due', 'start');
        if (date !== null && dayNumber(date) >= base && afterOf(i, date) <= MEETING_DAYS) add('meetings', i, date);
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
      const date = dateOf(i, 'due');
      if (date !== null && dayNumber(date) >= base && afterOf(i, date) <= SOON_DAYS) add('soon', i, date);
    }

    // 5. Décisions attendues : le calcul du tableau de bord, tel quel.
    for (const e of cockpit.pendingDecisions) {
      const item = byId.get(e.id);
      if (item && !placed.has(item.id)) add('decisions', item, e.date);
    }

    // 6. Échéances des modules : les aides de `MODULE_DEADLINES`, après tous les autres groupes.
    // Une aide dont le droit manque dans ce projet n'est pas appelée : ni ligne, ni nombre.
    for (const { needs, helper } of MODULE_DEADLINES) {
      if (p.canRead && !p.canRead(needs)) continue;
      for (const d of helper(def, items, today, calOf)) {
        if (placed.has(d.item.id) || !byId.has(d.item.id)) continue;
        add('modules', d.item, d.date);
        lines.modules[lines.modules.length - 1]!.title = d.title;
      }
    }
  }

  for (const key of REMINDER_GROUP_ORDER) lines[key].sort(byDateThenRef);
  const counts = Object.fromEntries(REMINDER_GROUP_ORDER.map((k) => [k, lines[k].length])) as Record<ReminderGroupKey, number>;
  return { groups: REMINDER_GROUP_ORDER.map((key) => ({ key, lines: lines[key] })), counts, total: REMINDER_GROUP_ORDER.reduce((n, k) => n + counts[k], 0) };
}
