/**
 * Règle pure du choix de plusieurs cartes du tableau Kanban (T5a, UC-16, UC-37, UC-42). Aucun accès à la base ni à l'écran, aucun
 * texte d'écran : « une carte choisie », « l'ordre du choix » et « le plan d'un déplacement groupé » ont une seule définition, ici.
 * D-66 : choisir, déplacer ou copier des cartes ne change jamais l'étape d'une carte. La liste de cartes (1 à 500, sans doublon,
 * de la forme d'un identifiant) est validée par `validateArchiveCards` (T4), appelée telle quelle par le service et par l'écran.
 */
import { ranksToAppend, validateArchiveCards } from './board-archive';

/** Nombre maximal de cartes copiées d'un coup (la copie crée les cartes une par une : hypothèse [H], non calibrée). */
export const COPY_MAX_CARDS = 25;

export const SELECTION_EMPTY_MESSAGE = 'Aucune carte choisie.';

/** Liste de cartes d'une action groupée : 1 à 500, sans doublon, de la forme d'un identifiant. `null` : valide. */
export function validateSelection(ids: readonly string[]): string | null {
  return validateArchiveCards(ids, SELECTION_EMPTY_MESSAGE);
}

/** Une carte d'une colonne, dans l'ordre d'affichage de la colonne (le rang peut manquer : ligne ancienne ou copie partielle). */
export interface SelectionCard {
  id: string;
  rank?: string | undefined;
}

/** Une colonne du tableau avec ses cartes dans l'ordre d'affichage. */
export interface SelectionColumn {
  id: string;
  cards: readonly SelectionCard[];
}

/** Cartes choisies qui sont encore affichées, **dans l'ordre d'affichage** (colonne par colonne, rang par rang). */
export function pruneSelection(selected: readonly string[], shownIds: readonly string[]): string[] {
  const chosen = new Set(selected);
  return shownIds.filter((id) => chosen.has(id));
}

/** Cartes choisies dans l'ordre de l'écran : colonne par colonne, carte par carte. Une carte absente des colonnes est ignorée. */
export function orderSelection(columns: readonly SelectionColumn[], selected: readonly string[]): string[] {
  const chosen = new Set(selected);
  const out: string[] = [];
  for (const column of columns) for (const card of column.cards) if (chosen.has(card.id)) out.push(card.id);
  return out;
}

/** Une carte à poser dans une colonne, à un rang absolu (ce que `board.moveCards` reçoit). */
export interface CardPlacement {
  itemId: string;
  columnId: string;
  rank: string;
}

export interface MovePlan {
  /** Placements d'arrivée : à la **fin** de la colonne d'arrivée, dans l'ordre de l'écran. */
  moves: CardPlacement[];
  /** Anciennes places (colonne, rang) des mêmes cartes, dans le même ordre : c'est « Annuler » en une opération. */
  undo: CardPlacement[];
}

/**
 * Plan d'un déplacement groupé vers `destinationId`. `columns` est l'état **entier** du tableau (cartes masquées par un filtre
 * comprises). Les cartes arrivent à la fin de la colonne d'arrivée, dans l'ordre de l'écran, à des rangs absolus croissants qui
 * prolongent le dernier rang des cartes qui y restent (une carte choisie déjà dans cette colonne est déplacée à la fin comme les
 * autres) ; une carte sans rang passe après les cartes à rang. `null` : colonne d'arrivée inconnue ou aucune carte choisie
 * trouvée. Lève la phrase de dépassement de `rank.ts` si une clé deviendrait trop longue (rien n'est envoyé).
 * Une carte sans rang d'origine garde, pour « Annuler », le rang qu'elle reçoit (sa colonne revient, pas sa position).
 */
export function planMoveCards(columns: readonly SelectionColumn[], selected: readonly string[], destinationId: string): MovePlan | null {
  const destination = columns.find((c) => c.id === destinationId);
  if (!destination) return null;
  const ordered = orderSelection(columns, selected);
  if (ordered.length === 0) return null;
  const chosen = new Set(ordered);
  let lastRank: string | null = null;
  for (const card of destination.cards) if (!chosen.has(card.id) && card.rank !== undefined && card.rank !== '') lastRank = card.rank;
  const ranks = ranksToAppend(lastRank, ordered.length);
  const where = new Map<string, { columnId: string; rank?: string | undefined }>();
  for (const column of columns) for (const card of column.cards) where.set(card.id, { columnId: column.id, rank: card.rank });
  const moves: CardPlacement[] = [];
  const undo: CardPlacement[] = [];
  ordered.forEach((id, i) => {
    const rank = ranks[i]!;
    const before = where.get(id)!;
    moves.push({ itemId: id, columnId: destinationId, rank });
    undo.push({ itemId: id, columnId: before.columnId, rank: before.rank !== undefined && before.rank !== '' ? before.rank : rank });
  });
  return { moves, undo };
}
