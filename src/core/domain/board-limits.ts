/**
 * Limite de cartes d'une colonne du tableau Kanban (D2a, UC-37, UC-42) : fonctions pures, sans importation hors du noyau.
 * Une limite est un réglage du projet : elle **signale**, elle ne bloque jamais (aucune règle de passage ne la lit). Le
 * comptage porte sur les cartes réelles de la colonne, filtre ignoré. L'absence de réglage veut dire « aucune limite ».
 * Aucune fonction de ce fichier ne refuse un geste : elles disent seulement où l'on en est et ce que l'écran doit annoncer.
 */
import { plural } from './text';

export const BOARD_LIMIT_MIN = 1;
export const BOARD_LIMIT_MAX = 999;

export type LimitState = 'none' | 'below' | 'reached' | 'exceeded';

export const LIMIT_PROBLEM = `La limite est un nombre entier de ${BOARD_LIMIT_MIN} à ${BOARD_LIMIT_MAX}.`;

/** `null` : valeur admise ; sinon la phrase à afficher. */
export function limitProblem(value: unknown): string | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= BOARD_LIMIT_MIN && value <= BOARD_LIMIT_MAX ? null : LIMIT_PROBLEM;
}

/** État d'une colonne qui compte `cards` cartes pour la limite `limit` (`null` : aucune). */
export function limitState(cards: number, limit: number | null): LimitState {
  if (limit === null) return 'none';
  return cards > limit ? 'exceeded' : cards === limit ? 'reached' : 'below';
}

/** Ajouter une carte venue d'ailleurs dépasserait-il la limite (la colonne est déjà à sa limite ou au-delà) ? Une carte déjà dans la colonne : jamais. */
export function addWouldExceed(cards: number, limit: number | null, alreadyIn: boolean): boolean {
  return !alreadyIn && limit !== null && cards >= limit;
}

/** Ce que l'ajout d'une carte venue d'ailleurs fait à la limite : l'atteint, la dépasse, ou rien. */
export function reachedByAdding(cards: number, limit: number | null, alreadyIn: boolean): 'reached' | 'exceeded' | null {
  if (alreadyIn || limit === null) return null;
  const after = limitState(cards + 1, limit);
  return after === 'reached' || after === 'exceeded' ? after : null;
}

const cardsOf = (n: number): string => plural(n, 'carte', 'cartes');

/**
 * En-tête d'une colonne qui porte une limite : le sens est écrit, jamais la couleur seule. `cards` : les cartes **comptées**
 * (les cartes terminées ne comptent pas, D3) ; `notCounted` : les cartes terminées de la colonne, dites à part.
 */
export function limitHeader(cards: number, limit: number, notCounted = 0): string {
  const base = `${cardsOf(cards)} sur ${limit}`;
  const state = limitState(cards, limit);
  const text = state === 'reached' ? `${base} : limite atteinte` : state === 'exceeded' ? `${base} : limite dépassée` : base;
  return notCounted > 0 ? `${text} (${plural(notCounted, 'terminée non comptée', 'terminées non comptées')})` : text;
}

/** Annonce de la zone d'état quand un geste fait atteindre ou dépasser la limite. */
export function limitAnnouncement(column: string, cards: number, limit: number): string {
  return cards > limit ? `« ${column} » dépasse sa limite : ${cardsOf(cards)} sur ${limit}.` : `« ${column} » a atteint sa limite : ${cardsOf(cards)} sur ${limit}.`;
}

/** Confirmation avant d'ajouter une carte à une colonne déjà à sa limite ou au-delà. */
export function confirmSentence(column: string, cards: number, limit: number, ref: string): string {
  const where = cards > limit ? `dépasse déjà sa limite (${cardsOf(cards)} sur ${limit})` : `a déjà atteint sa limite (${cardsOf(cards)} sur ${limit})`;
  return `La colonne « ${column} » ${where}. Placer quand même ${ref} ici ?`;
}

/* ------------------------------------------------------------------------------------ Phrases du Journal (résumés) */
// L'ancienne et la nouvelle valeur sont écrites dans la phrase : le Journal n'a aucun champ technique à montrer.

export function limitSetSummary(column: string, before: number | null, after: number): string {
  return before === null ? `Limite de « ${column} » : ${cardsOf(after)} (aucune avant)` : `Limite de « ${column} » : de ${before} à ${cardsOf(after)}`;
}

export function limitClearedSummary(column: string, before: number): string {
  return `Limite de « ${column} » retirée (c’était ${cardsOf(before)})`;
}
