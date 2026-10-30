/**
 * Pages de l'historique d'un projet (TL2, UC-37, lecture seulement) : calcul pur du curseur, de la fusion et de la fin de liste.
 * Le service borne **avant** le contrôle d'accès : pour un compte qui ne lit pas tout le projet, une page peut revenir plus courte
 * sans que l'historique soit épuisé ; on n'y affirme donc jamais « fin » et on ne propose pas de relecture plus ancienne (le filtre
 * « commentaires » y est local aux événements déjà chargés). Pour un compte qui lit tout, page pleine = il en reste peut-être,
 * page courte = fin exacte.
 */

/** Taille d'une page (la limite envoyée à `history.list`). */
export const HISTORY_PAGE = 300;

export type HistoryMode = 'server' | 'local' | 'none';

/** `server` : le compte lit tout le projet ; `local` : lecture partielle, refusée ou pas encore lue ; `none` : copie (autre pagination). */
export function historyMode(a: { copy: boolean; permission: 'yes' | 'no' | 'partial' | null }): HistoryMode {
  if (a.copy) return 'none';
  return a.permission === 'yes' ? 'server' : 'local';
}

/** Le plus petit numéro d'ordre déjà affiché : le curseur (`beforeSeq`) de la page plus ancienne. */
export function oldestSeq(events: readonly { seq: number }[]): number | null {
  return events.length === 0 ? null : Math.min(...events.map((e) => e.seq));
}

/** Ajoute une page plus ancienne : sans doublon, du plus récent au plus ancien. */
export function mergeOlder<T extends { seq: number }>(current: readonly T[], page: readonly T[]): T[] {
  const seen = new Set(current.map((e) => e.seq));
  return [...current, ...page.filter((e) => !seen.has(e.seq))].sort((a, b) => b.seq - a.seq);
}

export type EndState = 'more' | 'end' | 'unknown';

/** `unknown` : on ne sait pas (jamais « fin » dite) ; `more` : il en reste peut-être ; `end` : fin exacte. */
export function endState(mode: HistoryMode, pageCount: number, limit: number = HISTORY_PAGE): EndState {
  if (mode !== 'server') return 'unknown';
  return pageCount >= limit ? 'more' : 'end';
}
