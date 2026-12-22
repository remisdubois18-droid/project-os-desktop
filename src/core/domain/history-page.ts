/**
 * Pages de l'historique d'un projet (TL2, UC-37, lecture seulement) : calcul pur du curseur, de la fusion et de la fin de liste.
 * `history.list` rend tout ce qui existe : page pleine = il en reste peut-être, page courte = fin exacte.
 */

/** Taille d'une page (la limite envoyée à `history.list`). */
export const HISTORY_PAGE = 300;

/** Le plus petit numéro d'ordre déjà affiché : le curseur (`beforeSeq`) de la page plus ancienne. */
export function oldestSeq(events: readonly { seq: number }[]): number | null {
  return events.length === 0 ? null : Math.min(...events.map((e) => e.seq));
}

/** Ajoute une page plus ancienne : sans doublon, du plus récent au plus ancien. */
export function mergeOlder<T extends { seq: number }>(current: readonly T[], page: readonly T[]): T[] {
  const seen = new Set(current.map((e) => e.seq));
  return [...current, ...page.filter((e) => !seen.has(e.seq))].sort((a, b) => b.seq - a.seq);
}

export type EndState = 'more' | 'end';

/** `more` : il en reste peut-être ; `end` : fin exacte. Une copie n'a pas de page plus ancienne : l'écran ne l'appelle pas pour elle. */
export function endState(pageCount: number, limit: number = HISTORY_PAGE): EndState {
  return pageCount >= limit ? 'more' : 'end';
}
