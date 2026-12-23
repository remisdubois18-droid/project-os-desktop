/**
 * Ordre manuel des cartes du tableau (D1A, UC-16) : fonctions pures. Le noyau range les cartes (`rank.ts`) ; ici on
 * calcule, d'après la position du pointeur ou une touche, le rang absolu à envoyer. Le service ne calcule jamais un rang :
 * il valide la forme et l'écrit (le rejeu est donc identique sur tous les postes).
 */
import { compareItemsByRank, rankBetween, type RankedItem } from '../../../../core/domain/rank';

export type Card = RankedItem & { id: string; ref: string; typeKey: string };

/** Les cartes d'une colonne dans l'ordre du noyau (rang, numéro, type, identifiant ; sans rang en dernier). */
export function orderColumn<T extends RankedItem>(cards: readonly T[]): T[] {
  return [...cards].sort(compareItemsByRank);
}

export interface CardBox {
  id: string;
  top: number;
  bottom: number;
}

/**
 * Index d'insertion dans la colonne **sans** la carte glissée : nombre de cartes dont le milieu est au-dessus du pointeur.
 * `boxes` est dans l'ordre d'affichage.
 */
export function insertionIndex(pointerY: number, boxes: readonly CardBox[], draggedId: string | null): number {
  return boxes.filter((b) => b.id !== draggedId && (b.top + b.bottom) / 2 < pointerY).length;
}

const hasRank = (c: RankedItem): boolean => (c.rank ?? '') !== '';

/**
 * Rang pour une carte déposée à `index` parmi `others` (colonne triée, carte glissée exclue). `null` : colonne vide, ou
 * aucune carte à rang (la carte garde le sien : une clé « au milieu de rien » sortirait de la zone des rangs de création et
 * placerait toutes les cartes futures au-dessus d'elle). Voisines de rang égal : la carte se place juste après le groupe égal.
 * Les cartes sans rang suivent toutes les cartes à rang : on ne se place jamais « entre » elles.
 */
export function rankForIndex(others: readonly RankedItem[], index: number): string | null {
  const ranked = others.filter(hasRank);
  if (ranked.length === 0) return null;
  let before: string | null = null;
  for (let i = Math.min(index, others.length) - 1; i >= 0; i--) {
    if (hasRank(others[i]!)) {
      before = others[i]!.rank!;
      break;
    }
  }
  // Cartes sans rang à gauche seulement : après la dernière carte à rang.
  if (before === null && index > 0) before = ranked[ranked.length - 1]!.rank!;
  let afterCard = index < others.length && hasRank(others[index]!) ? others[index]! : null;
  let after = afterCard?.rank ?? null;
  if (before !== null && after !== null && before === after) {
    const next = others.slice(index).find((c) => hasRank(c) && c.rank! > before!);
    afterCard = next ?? null;
    after = afterCard?.rank ?? null;
  }
  return rankBetween(before, after);
}

/**
 * Place dans la colonne entière quand une partie seulement de ses cartes est affichée (tranches, RCI-11) : `index` est compté parmi les
 * boîtes affichées, carte glissée exclue ; après la dernière boîte, la place est juste après cette carte.
 */
export function indexInColumn(index: number, boxes: readonly { id: string }[], shown: readonly { id: string }[], dragged: string | null): number {
  const drawn = boxes.filter((b) => b.id !== dragged);
  const others = shown.filter((c) => c.id !== dragged);
  const at = (id: string): number => others.findIndex((c) => c.id === id);
  if (index < drawn.length) return Math.max(at(drawn[index]!.id), 0);
  return drawn.length === 0 ? 0 : at(drawn[drawn.length - 1]!.id) + 1;
}

export interface DropPlan {
  /** Rang à envoyer ; `null` : rien à envoyer (colonne d'arrivée vide, ou dépôt à sa place). */
  rank: string | null;
  /** Position finale de la carte dans sa colonne (à partir de 1) et nombre de cartes de la colonne après le dépôt. */
  position: number;
  total: number;
  /** Dépôt à sa place actuelle : aucune écriture. */
  noop: boolean;
}

/**
 * Dépôt de `dragged` à `index` (dans la colonne sans elle). `column` est la colonne d'arrivée telle qu'elle est affichée,
 * `dragged` comprise si elle y est déjà.
 */
export function planDrop(column: readonly Card[], dragged: Card, index: number): DropPlan {
  const others = column.filter((c) => c.id !== dragged.id);
  const current = column.findIndex((c) => c.id === dragged.id);
  const total = others.length + 1;
  const rank = rankForIndex(others, index);
  const final = rank === null ? orderColumn([...others, dragged]) : orderColumn([...others, { ...dragged, rank }]);
  const position = final.findIndex((c) => c.id === dragged.id) + 1;
  if (current >= 0 && position === current + 1) return { rank: null, position, total, noop: true };
  return { rank, position, total, noop: false };
}

export type KeyDirection = 'up' | 'down' | 'left' | 'right';
export type KeyEdge = 'first' | 'last' | 'left' | 'right';
export type KeyMove =
  | { kind: 'reorder'; rank: string; position: number; total: number }
  | { kind: 'transition'; to: string; rank: string | null; position: number; total: number }
  | { kind: 'edge'; edge: KeyEdge };

/**
 * Cible d'une touche Alt + flèche : monter ou descendre d'une place dans la colonne, ou passer à la colonne voisine, en bas.
 * `columns` est dans l'ordre d'affichage, chaque colonne triée par `orderColumn`. `null` : carte inconnue.
 */
export function planKeyMove(columns: readonly { key: string; cards: readonly Card[] }[], id: string, direction: KeyDirection): KeyMove | null {
  const col = columns.findIndex((c) => c.cards.some((x) => x.id === id));
  if (col < 0) return null;
  const cards = columns[col]!.cards;
  const at = cards.findIndex((c) => c.id === id);
  const dragged = cards[at]!;
  if (direction === 'up' || direction === 'down') {
    if (direction === 'up' && at === 0) return { kind: 'edge', edge: 'first' };
    if (direction === 'down' && at === cards.length - 1) return { kind: 'edge', edge: 'last' };
    const plan = planDrop(cards, dragged, direction === 'up' ? at - 1 : at + 1);
    // Rang non envoyé (voisines de rang égal : la carte retomberait à sa place) : pas de déplacement visible.
    return plan.rank === null ? { kind: 'edge', edge: direction === 'up' ? 'first' : 'last' } : { kind: 'reorder', rank: plan.rank, position: plan.position, total: plan.total };
  }
  const next = columns[col + (direction === 'left' ? -1 : 1)];
  if (!next) return { kind: 'edge', edge: direction };
  const plan = planDrop(next.cards, dragged, next.cards.length);
  return { kind: 'transition', to: next.key, rank: plan.rank, position: plan.position, total: plan.total };
}

/**
 * Défilement vertical pendant un glisser : de combien de pixels faire défiler quand le pointeur est à `pointerY`, dans une
 * zone visible de `top` à `bottom` (négatif : vers le haut ; 0 : hors des zones de bord). Plus le pointeur est près du bord,
 * plus c'est rapide ; une zone visible trop basse réduit la zone de bord (jamais plus du quart de sa hauteur). Zone de 40 px : plus étroite que les 48 px que `helpers/kanban.ts` laisse au pointeur, pour que les essais n'y entrent pas.
 */
export function verticalScrollStep(pointerY: number, top: number, bottom: number): number {
  const edge = Math.min(40, (bottom - top) / 4);
  if (pointerY > bottom - edge) return 8 + Math.round((pointerY - (bottom - edge)) / 3);
  if (pointerY < top + edge) return -(8 + Math.round((top + edge - pointerY) / 3));
  return 0;
}
