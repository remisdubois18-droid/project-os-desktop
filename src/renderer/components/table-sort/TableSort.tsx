/**
 * Tableau d'un registre trié par ses titres (D-1540) : un clic trie, un deuxième inverse, un troisième rend l'ordre de départ ; Maj et un clic ajoutent
 * un tri. Mêmes signes et mêmes mots lus que les titres d'une liste (D-1386).
 */
import { useMemo, type ReactNode } from 'react';
import type { ColumnSort } from '../../../core/domain/list-levels';
import { nextSorts, sortRows, type SortColumns } from '../../../core/domain/table-sort';
import { Sign } from '../icons';
import { keepSorts, useKeptSorts } from './kept-sorts';
import './table-sort.css';

export interface TableSort<T> {
  rows: readonly T[];
  sorts: readonly ColumnSort[];
  columns: SortColumns<T>;
  click: (key: string, add: boolean) => void;
}

/** `id` : ce tableau, dans ce projet s'il en a un. */
export function useTableSort<T>(id: string, rows: readonly T[], columns: SortColumns<T>): TableSort<T> {
  const all = useKeptSorts(id);
  // Une colonne qui n'est plus montrée fait tomber son tri : un ordre ne vient jamais d'une colonne invisible.
  const sorts = useMemo(() => (all.every((s) => columns[s.key]) ? all : all.filter((s) => columns[s.key])), [all, columns]);
  const sorted = useMemo(() => sortRows(rows, sorts, columns), [rows, sorts, columns]);
  return { rows: sorted, sorts, columns, click: (key, add) => keepSorts(id, nextSorts(sorts, key, add, columns[key]?.first)) };
}

/** Titre d'une colonne. Sans valeur à comparer, un titre ordinaire. `lead` : la case qui choisit toutes les lignes. */
export function SortTh<T>({ by, id, className, lead, children }: { by: TableSort<T>; id: string; className?: string | undefined; lead?: ReactNode; children: ReactNode }) {
  if (!by.columns[id])
    return (
      <th scope="col" className={className}>
        {lead}
        {children}
      </th>
    );
  const rank = by.sorts.findIndex((s) => s.key === id);
  const sorted = by.sorts[rank];
  return (
    <th scope="col" className={className} aria-sort={rank === 0 ? (sorted!.dir === 1 ? 'ascending' : 'descending') : 'none'}>
      {lead}
      <button
        type="button"
        className="th-sort"
        // Maj et un clic : sans cela, la page choisirait du texte jusqu'au titre.
        onMouseDown={(e) => e.shiftKey && e.preventDefault()}
        onClick={(e) => by.click(id, e.shiftKey)}
      >
        {children}
        {sorted && (
          <>
            {' '}
            <Sign kind={sorted.dir === 1 ? 'up' : 'down'} />
          </>
        )}
        {sorted && by.sorts.length > 1 && (
          <span className="th-rank">
            <span className="sr-only">tri </span>
            {rank + 1}
          </span>
        )}
      </button>
    </th>
  );
}
