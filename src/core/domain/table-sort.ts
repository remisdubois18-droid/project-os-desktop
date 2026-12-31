/**
 * Tri d'un tableau par ses titres de colonnes (D-1540), pour les registres : budget, risques, décisions, demandes… Fonctions pures. Un registre a
 * déjà un ordre utile (le plus critique d'abord, ce qui presse d'abord) : il reste celui de départ, il départage les lignes égales, et on y revient.
 */
import type { MethodDefinition } from '../contracts/method';
import { LEVELS_MAX, type ColumnSort } from './list-levels';
import { findWorkflow } from './method-model';

/** Plusieurs valeurs se comparent l'une après l'autre : deux devises ne se mêlent jamais. Sans valeur : `null`. */
export type SortValue = string | number | null | undefined | readonly (string | number)[];

export interface SortColumn<T> {
  value: (row: T) => SortValue;
  /** Sens du premier clic : -1 pour un montant, un nombre ou un niveau, le plus grand d'abord. */
  first?: 1 | -1;
}
export type SortColumns<T> = Readonly<Record<string, SortColumn<T>>>;

const FRENCH = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
const one = (a: string | number, b: string | number): number => (typeof a === 'number' && typeof b === 'number' ? a - b : FRENCH.compare(String(a), String(b)));
const isEmpty = (v: SortValue): v is null | undefined => v === null || v === undefined || v === '' || (typeof v === 'object' && v.length === 0);

function compare(a: SortValue, b: SortValue, dir: 1 | -1): number {
  // Sans valeur en dernier dans les deux sens, comme dans les listes (D-1386).
  if (isEmpty(a) || isEmpty(b)) return Number(isEmpty(a)) - Number(isEmpty(b));
  const [x, y] = [[a].flat(), [b].flat()] as (string | number)[][];
  for (let i = 0; i < Math.min(x!.length, y!.length); i += 1) {
    const d = one(x![i]!, y![i]!);
    if (d !== 0) return d * dir;
  }
  return (x!.length - y!.length) * dir;
}

/** Lignes triées ; à égalité, l'ordre reçu. Un tri sur une colonne absente est ignoré. */
export function sortRows<T>(rows: readonly T[], sorts: readonly ColumnSort[], columns: SortColumns<T>): readonly T[] {
  const orders = sorts.flatMap((s) => {
    const column = columns[s.key];
    return column ? [{ dir: s.dir, of: new Map(rows.map((r) => [r, column.value(r)])) }] : [];
  });
  if (orders.length === 0) return rows;
  return [...rows].sort((a, b) => orders.reduce((d, o) => d || compare(o.of.get(a), o.of.get(b), o.dir), 0));
}

/**
 * Clic sur un titre : le sens de départ de la colonne, l'autre sens, puis l'ordre de départ du tableau. `add` (Maj) : la colonne départage les tris déjà
 * posés, avec les mêmes trois temps.
 */
export function nextSorts(sorts: readonly ColumnSort[], key: string, add: boolean, first: 1 | -1 = 1): ColumnSort[] {
  const at = sorts.findIndex((s) => s.key === key);
  const now = sorts[at];
  const turned: ColumnSort | null = !now ? { key, dir: first } : now.dir === first ? { key, dir: first === 1 ? -1 : 1 } : null;
  if (!add) return at > 0 ? [{ key, dir: first }] : turned ? [turned] : [];
  if (!now) return [...sorts.slice(0, LEVELS_MAX - 1), turned!];
  return sorts.flatMap((s, i) => (i !== at ? [s] : turned ? [turned] : []));
}

/** Statut rangé par sa place dans le déroulé de sa méthode, comme dans les listes. */
export function stateOrder(def: MethodDefinition, typeKey: string, state: string | null): number | null {
  const at = findWorkflow(def, typeKey)?.states.findIndex((s) => s.key === state) ?? -1;
  return at < 0 ? null : at;
}
