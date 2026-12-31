/** Tris choisis dans les registres (D-1540), gardés tant que l'application est ouverte : au retour d'une fiche, le tableau est comme on l'a laissé. */
import { useCallback, useSyncExternalStore } from 'react';
import type { ColumnSort } from '../../../core/domain/list-levels';

const NONE: readonly ColumnSort[] = [];
const kept = new Map<string, readonly ColumnSort[]>();
const listeners = new Set<() => void>();
const subscribe = (changed: () => void) => {
  listeners.add(changed);
  return () => void listeners.delete(changed);
};

export function keepSorts(id: string, sorts: readonly ColumnSort[]): void {
  if (sorts.length > 0) kept.set(id, sorts);
  else if (!kept.delete(id)) return;
  for (const changed of [...listeners]) changed();
}

export function useKeptSorts(id: string): readonly ColumnSort[] {
  const read = useCallback(() => kept.get(id) ?? NONE, [id]);
  return useSyncExternalStore(subscribe, read, read);
}

/** Vrai si l'un de ces tableaux (`id`, colonnes montrées) est trié par une colonne montrée. */
export function useAnySorted(tables: ReadonlyMap<string, ReadonlySet<string>>): boolean {
  const read = () => [...tables].some(([id, columns]) => (kept.get(id) ?? NONE).some((s) => columns.has(s.key)));
  return useSyncExternalStore(subscribe, read, read);
}
