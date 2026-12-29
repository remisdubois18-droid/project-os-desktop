/**
 * Toutes les tâches de tous les projets (D-614 à D-616) : éléments montrés, colonnes communes du Kanban, passage d'une carte, filtres. Fonctions pures.
 *
 * - Une tâche est un élément d'un type de trait « action ». Les exigences, risques, incidents… gardent leurs propres tableaux.
 * - La colonne se lit sur le vrai statut : annulé (hors du tableau), terminé, puis bloqué, en cours, à faire. Une carte sans statuts (tableau libre)
 *   est « Terminé » si sa case est cochée, sinon « Sans statut ».
 * - Le statut d'arrivée vient toujours de la méthode du projet ; plusieurs possibles : la personne choisit.
 */
import type { Item, TransitionOption } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { addDays } from './dates';
import { findState, findType, findWorkflow, roleDate, roleValue, typesWithTrait } from './method-model';
import { dueOr } from './work-due';

export type CommonColumn = 'none' | 'todo' | 'active' | 'blocked' | 'done';
export const COMMON_COLUMNS: readonly CommonColumn[] = ['none', 'todo', 'active', 'blocked', 'done'];
export const COMMON_LABELS: Readonly<Record<CommonColumn, string>> = { none: 'Sans statut', todo: 'À faire', active: 'En cours', blocked: 'Bloqué', done: 'Terminé' };

/** Colonne d'un statut de la méthode ; `null` : annulé, ou statut que la méthode ne connaît plus. */
export function columnOfState(def: MethodDefinition, typeKey: string, state: string | null): CommonColumn | null {
  const s = findState(findWorkflow(def, typeKey), state);
  if (!s || s.category === 'cancelled') return null;
  if (s.category === 'done') return 'done';
  return s.blocked ? 'blocked' : s.category;
}

export function columnOfTask(def: MethodDefinition, item: Pick<Item, 'typeKey' | 'state' | 'id'>, doneIds: ReadonlySet<string>): CommonColumn | null {
  if (!findWorkflow(def, item.typeKey)) return doneIds.has(item.id) ? 'done' : 'none';
  return columnOfState(def, item.typeKey, item.state);
}

export type CommonView = 'list' | 'kanban' | 'calendar' | 'timeline';

/** Types montrés par un affichage commun. Liste et Kanban : les tâches. Calendrier et planning : ce que montrent ceux du projet, plus ses tâches et ses jalons. */
export function typesShown(def: MethodDefinition, view: CommonView): ReadonlySet<string> {
  const tasks = typesWithTrait(def, 'action').map((t) => t.key);
  if (view === 'kanban' || view === 'list') return new Set(tasks);
  return new Set([...def.views.flatMap((v) => (v.kind === view ? v.typeKeys : [])), ...tasks, ...typesWithTrait(def, 'milestone').map((t) => t.key)]);
}

/** Éléments d'un projet de ces types (les tâches par défaut), hors corbeille et hors cartes archivées. */
export function tasksOf(def: MethodDefinition, items: readonly Item[], archived: ReadonlySet<string>, types: ReadonlySet<string> = typesShown(def, 'kanban')): Item[] {
  return items.filter((i) => types.has(i.typeKey) && !i.deletedAt && !archived.has(i.id));
}

/** Colonnes où cette carte peut aller d'après la méthode de son projet, sans juger les conditions d'un passage. */
export function columnsFor(def: MethodDefinition, typeKey: string): CommonColumn[] {
  const flow = findWorkflow(def, typeKey);
  if (!flow) return ['none', 'done'];
  return COMMON_COLUMNS.filter((c) => flow.states.some((s) => columnOfState(def, typeKey, s.key) === c));
}

export type MovePlan =
  | { kind: 'same' }
  /** Case « Terminé » d'une carte sans statuts. */
  | { kind: 'box'; done: boolean }
  | { kind: 'state'; to: string; label: string }
  | { kind: 'choose'; options: { to: string; label: string }[] }
  | { kind: 'refused'; why: string };

/** Ce que fait le dépôt d'une carte dans une colonne commune. `options` : passages offerts par le service pour cette carte. */
export function planMove(def: MethodDefinition, item: Pick<Item, 'typeKey' | 'state'>, from: CommonColumn, to: CommonColumn, options: readonly TransitionOption[]): MovePlan {
  if (from === to) return { kind: 'same' };
  const flow = findWorkflow(def, item.typeKey);
  if (!flow) {
    if (to === 'done') return { kind: 'box', done: true };
    if (to === 'none') return { kind: 'box', done: false };
    return { kind: 'refused', why: 'Cette carte n’a pas de statut dans son projet. Elle peut seulement être marquée terminée.' };
  }
  const states = flow.states.filter((s) => columnOfState(def, item.typeKey, s.key) === to);
  if (states.length === 0) return { kind: 'refused', why: `La méthode de ce projet n’a pas de statut pour la colonne « ${COMMON_LABELS[to]} ».` };
  const offered = options.filter((o) => states.some((s) => s.key === o.to));
  const label = (key: string) => states.find((s) => s.key === key)!.label;
  const open = offered.filter((o) => o.allowed);
  if (open.length === 1) return { kind: 'state', to: open[0]!.to, label: label(open[0]!.to) };
  if (open.length > 1) return { kind: 'choose', options: open.map((o) => ({ to: o.to, label: label(o.to) })) };
  const reasons = [...new Set(offered.flatMap((o) => o.reasons))].join(' ');
  if (offered.some((o) => o.derogable)) return { kind: 'refused', why: `${reasons} Une exception justifiée se demande dans la fiche.`.trim() };
  return { kind: 'refused', why: reasons || `La méthode de ce projet ne permet pas de passer de « ${findState(flow, item.state)?.label ?? 'ce statut'} » à « ${COMMON_LABELS[to]} ».` };
}

export const taskPerson = (def: MethodDefinition, item: Item): string | null => {
  const v = roleValue(findType(def, item.typeKey), 'assignee', item.fields);
  return typeof v === 'string' && v.trim() !== '' ? v : null;
};
export const taskDue = (def: MethodDefinition, item: Item): string | null => dueOr(def, item, roleDate(findType(def, item.typeKey), item.fields, 'due', 'date'));

export type DueFilter = 'all' | 'late' | 'week' | 'none';

/** Filtre d'échéance ; `late` : la marque de retard de la tâche, pour que le filtre et l'écran disent la même chose. */
export function dueMatches(filter: DueFilter, due: string | null, late: boolean, today: string): boolean {
  if (filter === 'all') return true;
  if (filter === 'late') return late;
  if (filter === 'none') return due === null;
  return due !== null && due >= today && due <= addDays(today, 6);
}

/** Ordre d'une colonne : échéance la plus proche d'abord, sans date à la fin ; « Terminé » : la plus récemment modifiée d'abord. */
export function compareTasks(column: CommonColumn, a: { due: string | null; updatedAt: string; ref: string }, b: { due: string | null; updatedAt: string; ref: string }): number {
  if (column === 'done') return b.updatedAt.localeCompare(a.updatedAt) || a.ref.localeCompare(b.ref, 'fr', { numeric: true });
  return (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.ref.localeCompare(b.ref, 'fr', { numeric: true });
}
