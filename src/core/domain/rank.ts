/**
 * Rang d'une carte (D1A, UC-16, UC-42) : clé fractionnaire en chaîne de caractères. Chiffres `0-9A-Za-z` (62), comparés
 * octet à octet (l'ordre de l'alphabet est celui des codes ASCII) — jamais `localeCompare`, dont le résultat dépend du poste.
 *
 * Placer une carte entre deux voisines crée UNE clé entre les leurs : une seule ligne écrite par déplacement, aucune
 * renumérotation (deux postes qui déplacent dans la même colonne n'échangent pas leurs numéros). Le rang ne contient aucune
 * notion de colonne : il ordonne les cartes d'un projet entre elles.
 *
 * Fonctions pures, sans importation : le noyau ne dépend de rien d'autre ici.
 */

export const RANK_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
export const RANK_MAX_LENGTH = 128;
export const RANK_OVERFLOW_MESSAGE = 'Cette colonne a été réorganisée trop de fois à cet endroit : déplacez la carte ailleurs.';

const BASE = RANK_ALPHABET.length;
const RANK_PATTERN = /^[0-9A-Za-z]{1,128}$/;
/** Capacité des 8 signes d'une clé de départ ou d'un instant, des 3 signes d'un numéro de séquence. */
const START_CAPACITY = BASE ** 8;
const SEQ_CAPACITY = BASE ** 3;

/** Forme d'un rang : 1 à 128 signes de l'alphabet. */
export function isValidRank(value: unknown): value is string {
  return typeof value === 'string' && RANK_PATTERN.test(value);
}

/** Comparaison octet à octet (les signes sont tous ASCII). */
export function compareRank(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function encode(n: number, width: number): string {
  let out = '';
  let rest = n;
  for (let i = 0; i < width; i++) {
    out = RANK_ALPHABET[rest % BASE]! + out;
    rest = Math.floor(rest / BASE);
  }
  return out;
}

/** Clé de départ d'un index (0, 1, 2…) : entier en base 62 sur 8 signes. */
export function rankFromIndex(index: number): string {
  if (!Number.isInteger(index) || index < 0 || index >= START_CAPACITY) throw new Error(`Index de rang hors limites : ${index}`);
  return encode(index, 8);
}

/**
 * Rang posé à la création : instant de l'opération (millisecondes, 8 signes) puis numéro de séquence (3 signes). L'instant
 * est celui de l'opération d'origine au rejeu : la clé est identique sur tous les postes et dépasse toute clé de départ.
 */
export function rankForNewItem(instantMs: number, seq: number): string {
  const ms = Math.min(Math.max(Math.trunc(instantMs), 0), START_CAPACITY - 1);
  const n = Math.min(Math.max(Math.trunc(seq), 0), SEQ_CAPACITY - 1);
  return encode(ms, 8) + encode(n, 3);
}

/**
 * Instant (ms) porté par un identifiant UUID v7 (48 premiers bits), `null` si l'identifiant n'en est pas un. L'identifiant
 * d'une entité est créé par l'origine et imposé au rejeu : c'est l'instant **identique sur tous les postes** (l'heure
 * d'écriture d'un rejeu, elle, diffère de quelques millisecondes de celle que l'origine a écrite).
 */
export function instantOfId(id: string): number | null {
  const m = /^([0-9a-f]{8})-([0-9a-f]{4})-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/.exec(id);
  return m ? Number.parseInt(m[1]! + m[2]!, 16) : null;
}

const digit = (c: string | undefined): number => (c === undefined ? 0 : RANK_ALPHABET.indexOf(c));

/** Clé strictement entre `a` ('' = tout en bas) et `b` (null = sans borne haute). Suppose `a < b`. */
function midpoint(a: string, b: string | null): string {
  if (b !== null) {
    let n = 0;
    while ((a[n] ?? '0') === b[n]) n++;
    if (n > 0) return b.slice(0, n) + midpoint(a.slice(n), b.slice(n));
  }
  const da = digit(a[0]);
  const db = b === null ? BASE : digit(b[0]);
  if (db - da > 1) return RANK_ALPHABET[Math.floor((da + db) / 2)]!;
  if (b !== null && b.length > 1) return b.slice(0, 1);
  return RANK_ALPHABET[da]! + midpoint(a.slice(1), null);
}

/** Plus petit pas après `a` sans quitter sa zone : on monte le dernier signe ; au bout de l'alphabet, on prolonge. */
function after(a: string): string {
  const last = a[a.length - 1]!;
  const up = digit(last) + 1;
  return up < BASE ? a.slice(0, -1) + RANK_ALPHABET[up]! : a + RANK_ALPHABET[Math.floor(BASE / 2)]!;
}

/**
 * Clé entre deux voisines. `before` absent : avant la première ; `after` absent : après la dernière (on prolonge la clé de
 * la dernière carte, sans sauter dans l'espace des clés : une carte créée ensuite reste au-dessous de la carte déposée en
 * bas) ; les deux absents : liste vide (l'écran ne l'appelle jamais, voir D1A). Lève une erreur si aucune clé ne tient
 * entre les deux ou si la clé dépasserait la borne : jamais de troncature.
 */
export function rankBetween(before: string | null, afterKey: string | null): string {
  if (before !== null && !isValidRank(before)) throw new Error(`Rang invalide : « ${before} »`);
  if (afterKey !== null && !isValidRank(afterKey)) throw new Error(`Rang invalide : « ${afterKey} »`);
  let key: string;
  if (before === null && afterKey === null) key = RANK_ALPHABET[Math.floor(BASE / 2)]!;
  else if (afterKey === null) key = after(before!);
  else {
    const lo = before ?? '';
    if (!(lo < afterKey)) throw new Error('Les deux rangs voisins ne sont pas dans l’ordre.');
    // « a » puis « a0 » : rien ne tient entre une clé et la même clé suivie de zéros
    if (afterKey.startsWith(lo) && /^0*$/.test(afterKey.slice(lo.length))) throw new Error('Aucun rang ne tient entre ces deux voisines.');
    key = midpoint(lo, afterKey);
  }
  if (key.length > RANK_MAX_LENGTH) throw new Error(RANK_OVERFLOW_MESSAGE);
  return key;
}

export interface RankedItem {
  id: string;
  ref: string;
  typeKey: string;
  rank?: string | undefined;
}

function refNumber(ref: string): number {
  const n = Number(ref.split('-').pop());
  return Number.isFinite(n) ? n : 0;
}

/**
 * Ordre d'affichage, total et identique partout : rang (octet à octet), numéro de référence, type, identifiant. Une carte
 * sans rang (absent ou vide : copie partielle, ligne ancienne) passe après les cartes à rang.
 */
export function compareItemsByRank(a: RankedItem, b: RankedItem): number {
  const ra = a.rank ?? '';
  const rb = b.rank ?? '';
  if ((ra === '') !== (rb === '')) return ra === '' ? 1 : -1;
  return compareRank(ra, rb) || refNumber(a.ref) - refNumber(b.ref) || compareRank(a.typeKey, b.typeKey) || compareRank(a.id, b.id);
}

/** Rang de planning d'un projet neuf (D-1228) : dans l'ordre donné, et avant tout élément créé ensuite, dont la place vient de sa référence. */
export const rankAhead = (index: number): string => '0'.repeat(8) + rankFromIndex(index + 1).slice(-4);

/** Élément rangé dans le planning (D-945) : sa place choisie, sinon celle de sa référence. */
export interface PlanRankedItem {
  id: string;
  ref: string;
  planRank?: string | undefined;
}

/**
 * Clé d'une ligne du planning : le rang choisi ; sinon une clé tirée de la référence (son numéro sur 8 signes, puis ses lettres), qui donne l'ordre des
 * références. Ranger une ligne n'écrit donc qu'elle, et un élément créé ensuite se met à sa place, en bas.
 */
export function planKey(i: PlanRankedItem): string {
  return i.planRank ?? encode(Math.min(refNumber(i.ref), START_CAPACITY - 1), 8) + i.ref.replace(/-?\d+$/, '').replace(/[^0-9A-Za-z]/g, '').slice(0, 12);
}

/** Ordre des lignes sœurs du planning, total et identique partout. */
export const comparePlanOrder = (a: PlanRankedItem, b: PlanRankedItem): number => compareRank(planKey(a), planKey(b)) || compareRank(a.ref, b.ref) || compareRank(a.id, b.id);
