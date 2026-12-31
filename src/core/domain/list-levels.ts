/**
 * Tri et regroupement sur plusieurs niveaux (D-1386) : communs à la liste d'un projet, à « Toutes les tâches » et à leurs exports. Fonctions pures.
 * Le premier tri et le premier regroupement restent où ils étaient (`sort`, `groupBy`) : une vue gardée avant n'a rien à changer.
 */

/** Au plus trois tris, et trois regroupements l'un dans l'autre. */
export const LEVELS_MAX = 3;

export interface ColumnSort {
  key: string;
  dir: 1 | -1;
}

/** Tris dans l'ordre où ils départagent, sans deux fois la même colonne. */
export function sortsOf({ sort, sortThen = [] }: { sort: ColumnSort; sortThen?: readonly ColumnSort[] | undefined }): ColumnSort[] {
  const all = [sort, ...sortThen];
  return all.filter((s, i) => all.findIndex((x) => x.key === s.key) === i).slice(0, LEVELS_MAX);
}

/** Sous la forme gardée ; aucun tri de plus : le membre reste absent, comme avant. */
export const storedSorts = ([sort, ...rest]: readonly ColumnSort[]): { sort: ColumnSort; sortThen?: ColumnSort[] } => ({ sort: sort!, ...(rest.length > 0 ? { sortThen: rest } : {}) });

/**
 * Clic sur un titre de colonne : un seul tri, que le clic suivant inverse. `add` (Maj) : la colonne départage les précédentes, puis s'inverse, puis
 * s'en va. Une colonne de plus que le nombre permis prend la place de la dernière.
 */
export function clickSort(sorts: readonly ColumnSort[], key: string, add: boolean): ColumnSort[] {
  const at = sorts.findIndex((s) => s.key === key);
  const turned: ColumnSort = { key, dir: sorts[at]?.dir === 1 ? -1 : 1 };
  if (!add) return [at === 0 ? turned : { key, dir: 1 }];
  if (at < 0) return [...sorts.slice(0, LEVELS_MAX - 1), { key, dir: 1 }];
  if (sorts[at]!.dir === 1 || sorts.length === 1) return sorts.map((s, i) => (i === at ? turned : s));
  return sorts.filter((_, i) => i !== at);
}

/** Regroupements dans l'ordre, sans « Aucun » ni doublon. */
export const groupsOf = ({ groupBy, groupThen = [] }: { groupBy: string; groupThen?: readonly string[] | undefined }): string[] => (groupBy === 'none' ? [] : [...new Set([groupBy, ...groupThen.filter((g) => g !== 'none')])].slice(0, LEVELS_MAX));

export const storedGroups = ([groupBy = 'none', ...rest]: readonly string[]): { groupBy: string; groupThen?: string[] } => ({ groupBy, ...(rest.length > 0 ? { groupThen: rest } : {}) });

/** Un groupe à sa place : ses groupes parents, et s'il montre des lignes (`leaf`) ou d'autres groupes. */
export type Nested<G> = G & { depth: number; parents: readonly string[]; leaf: boolean };

const JOIN = '\u0001';

/**
 * Groupes l'un dans l'autre, chaque parent juste avant les siens. `groupOf` range des lignes selon un choix, `null` si ce choix n'existe plus : ce
 * niveau est alors sauté. `within` : ce qu'un groupe reçoit de son parent. `null` : aucun regroupement.
 */
export function nestGroups<T, G extends { key: string; label: string }>(
  rows: readonly T[],
  levels: readonly string[],
  groupOf: (rows: readonly T[], by: string) => G[] | null,
  rowsOf: (group: G) => readonly T[],
  within: (parent: G, group: G) => G = (_, g) => g,
): Nested<G>[] | null {
  const walk = (list: readonly T[], [by, ...rest]: readonly string[], parent: Nested<G> | null): Nested<G>[] | null => {
    if (by === undefined) return null;
    const groups = groupOf(list, by);
    if (!groups) return walk(list, rest, parent);
    return groups.flatMap((g): Nested<G>[] => {
      const own = parent ? { ...within(parent, g), key: `${parent.key}${JOIN}${g.key}` } : g;
      const at: Nested<G> = { ...own, depth: parent ? parent.depth + 1 : 0, parents: parent ? [...parent.parents, parent.key] : [], leaf: true };
      const inner = walk(rowsOf(g), rest, at);
      return inner ? [{ ...at, leaf: false }, ...inner] : [at];
    });
  };
  return walk(rows, levels, null);
}
