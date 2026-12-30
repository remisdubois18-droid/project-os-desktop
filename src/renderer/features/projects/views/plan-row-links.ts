const NONE: readonly never[] = [];

/** Ce qu'attend chaque élément, rangé une fois pour toutes les lignes : relire tous les liens à chaque ligne coûtait cher (D-1241). */
export function bySuccessor<T>(links: readonly T[], succOf: (link: T) => string): (id: string) => readonly T[] {
  const map = new Map<string, T[]>();
  for (const l of links) (map.get(succOf(l)) ?? map.set(succOf(l), []).get(succOf(l))!).push(l);
  return (id) => map.get(id) ?? NONE;
}
