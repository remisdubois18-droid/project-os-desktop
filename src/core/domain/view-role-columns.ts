/**
 * Dates et responsable dans l'export d'une vue sans colonnes réglées (UC-16) : le Planning, le Calendrier et le Kanban les montrent, mais pas en
 * colonnes. Elles se lisent par le rôle du champ : une même vue mélange des types qui nomment leur date chacun à sa façon.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition, RoleKey, ViewDef } from '../contracts/method';
import { displayValue } from './fields';
import { findType, roleField } from './method-model';
import type { ShownSpans } from './wbs-rollup';

/** `:` n'est permis dans aucune clé de champ : ces colonnes ne se confondent avec aucune autre. */
const COLUMNS: readonly { key: string; label: string; roles: readonly RoleKey[]; bound?: 'start' | 'end' }[] = [
  { key: 'role:start', label: 'Début', roles: ['start'], bound: 'start' },
  { key: 'role:end', label: 'Échéance', roles: ['due', 'date'], bound: 'end' },
  { key: 'role:assignee', label: 'Responsable', roles: ['assignee'] },
];

/** Colonnes ajoutées à la table d'une vue : celles qu'au moins un de ses types connaît. Une Liste a déjà ses colonnes à l'écran. */
export function roleColumnKeys(def: MethodDefinition, view: ViewDef): string[] {
  if (view.kind === 'list') return [];
  const types = view.typeKeys.map((k) => findType(def, k));
  return COLUMNS.filter((c) => types.some((t) => c.roles.some((r) => roleField(t, r)))).map((c) => c.key);
}

export const roleColumnLabel = (key: string): string | undefined => COLUMNS.find((c) => c.key === key)?.label;

/** Vrai si un élément qui a des sous-éléments prend leurs dates dans la table : le Planning et le Calendrier les montrent, une carte montre les siennes. */
export const rollsDates = (view: ViewDef, keys: readonly string[]): boolean => view.kind !== 'kanban' && COLUMNS.some((c) => c.bound && keys.includes(c.key));

/**
 * Texte d'une de ces colonnes, `null` pour une autre clé : la valeur saisie. Avec `spans`, un élément qui a des sous-éléments datés prend les
 * dates que la vue lui montre ; un élément sans début le reste, même si sa barre est dessinée à l'échéance.
 */
export function roleCellText(def: MethodDefinition, item: Item, key: string, spans: ShownSpans | undefined): string | null {
  const column = COLUMNS.find((c) => c.key === key);
  if (!column) return null;
  const type = findType(def, item.typeKey);
  const rolled = column.bound ? spans?.rolled(item) : null;
  if (rolled) return displayValue({ key, label: column.label, type: 'date' }, rolled[column.bound!]);
  return column.roles.map((r) => roleField(type, r)).map((f) => (f ? displayValue(f, item.fields[f.key]) : '')).find((t) => t !== '') ?? '';
}
