/**
 * Rappels du jour (A4, UC-15, UC-20, UC-29) : calcul pur, sans lecture ni écriture. Les retards et les décisions
 * attendues viennent de `computeCockpit` (aucune seconde règle de retard) ; les échéances proches, les jalons et les
 * réunions s'y ajoutent. Un élément n'apparaît qu'une fois, dans le premier groupe qui le concerne :
 * « En retard », « Jalons », « Réunions », « Échéances proches », « Décisions à prendre ». Les nombres de la
 * notification de bureau sont ceux de ce calcul : une seule fonction pour le centre et la notification.
 */
import type { Item, PhaseState } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { computeCockpit } from '../domain/cockpit';
import { OPEN_STATE_CATEGORIES } from '../domain/dashboard';
import { dayNumber } from '../domain/dates';
import { findState, findType, findWorkflow, roleDate } from '../domain/method-model';

/** Horizon d'une échéance proche ou d'un jalon, aujourd'hui compris (à ratifier). */
export const SOON_DAYS = 3;
/** Réunions rappelées : aujourd'hui et demain (à ratifier). */
export const MEETING_DAYS = 1;

export const REMINDER_GROUP_ORDER = ['overdue', 'milestones', 'meetings', 'soon', 'decisions'] as const;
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
}

export interface Reminders {
  groups: { key: ReminderGroupKey; lines: ReminderLine[] }[];
  counts: Record<ReminderGroupKey, number>;
  total: number;
}

const REF_ORDER = new Intl.Collator('fr', { numeric: true });

function byDateThenRef(a: ReminderLine, b: ReminderLine): number {
  if (a.date !== b.date) return (a.date ?? '9999') < (b.date ?? '9999') ? -1 : 1;
  return REF_ORDER.compare(a.ref ?? '', b.ref ?? '');
}

export function computeReminders(projects: readonly ReminderProject[], today: string): Reminders {
  const base = dayNumber(today);
  const lines: Record<ReminderGroupKey, ReminderLine[]> = { overdue: [], milestones: [], meetings: [], soon: [], decisions: [] };

  for (const p of projects) {
    if (p.copy) continue;
    const def = p.definition;
    const items = p.items.filter((i) => !i.deletedAt && !i.copy);
    const cockpit = computeCockpit(def, [...items], today);
    const byId = new Map(items.map((i) => [i.id, i]));
    const placed = new Set<string>();
    const gap = (date: string | null) => (date === null ? null : dayNumber(date) - base);
    const add = (group: ReminderGroupKey, item: Item, date: string | null) => {
      placed.add(item.id);
      lines[group].push({ group, projectId: p.id, projectName: p.name, itemId: item.id, ref: item.ref, title: item.title, date, days: gap(date), phaseKey: null });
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
        if (date !== null && dayNumber(date) - base <= SOON_DAYS) add('milestones', i, date);
        continue;
      }
      // 3. Réunions : aujourd'hui et demain.
      if (hasTrait(i, 'meeting')) {
        const date = dateOf(i, 'date', 'due', 'start');
        if (date !== null && dayNumber(date) - base >= 0 && dayNumber(date) - base <= MEETING_DAYS) add('meetings', i, date);
        continue;
      }
    }

    // Sortie de la phase courante : jalon de phase dépassé ou proche ; sans date planifiée, rien.
    const current = p.phases?.phases.find((ph) => ph.key === p.phases?.current && ph.status === 'active');
    if (current?.plannedEnd && dayNumber(current.plannedEnd) - base <= SOON_DAYS) {
      lines.milestones.push({
        group: 'milestones',
        projectId: p.id,
        projectName: p.name,
        itemId: null,
        ref: null,
        title: `Sortie de la phase « ${current.label} »`,
        date: current.plannedEnd,
        days: gap(current.plannedEnd),
        phaseKey: current.key,
      });
    }

    // 4. Échéances proches : aujourd'hui, demain et jusqu'à +3 jours.
    for (const i of items) {
      if (placed.has(i.id) || !isOpen(i) || hasTrait(i, 'milestone') || hasTrait(i, 'meeting')) continue;
      const date = dateOf(i, 'due');
      if (date !== null && dayNumber(date) - base >= 0 && dayNumber(date) - base <= SOON_DAYS) add('soon', i, date);
    }

    // 5. Décisions attendues : le calcul du tableau de bord, tel quel.
    for (const e of cockpit.pendingDecisions) {
      const item = byId.get(e.id);
      if (item && !placed.has(item.id)) add('decisions', item, e.date);
    }
  }

  for (const key of REMINDER_GROUP_ORDER) lines[key].sort(byDateThenRef);
  const counts = Object.fromEntries(REMINDER_GROUP_ORDER.map((k) => [k, lines[k].length])) as Record<ReminderGroupKey, number>;
  return { groups: REMINDER_GROUP_ORDER.map((key) => ({ key, lines: lines[key] })), counts, total: REMINDER_GROUP_ORDER.reduce((n, k) => n + counts[k], 0) };
}
