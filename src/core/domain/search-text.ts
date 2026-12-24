/**
 * Règle de mots de la recherche globale (T10, point 3) : **une seule** règle pour dire « ce mot se trouve dans ce texte ».
 * Pure : aucune lecture de l'heure, de la base ni de l'écran ; aucune expression régulière construite depuis la requête, aucun
 * `LIKE` (les signes `%`, `_`, `*`, `\` sont des signes ordinaires).
 *
 * - `searchFold` : `foldText` (sans accents ni casse) + « œ → oe », « æ → ae » + apostrophes typographiques (’ ‘ ʼ) → `'`
 *   + toute suite d'espaces (dont U+00A0 et U+202F) → une espace. Appliquée **des deux côtés** (texte et mots tapés).
 * - `queryWords` : seule découpe en mots, pour les mots cherchés comme pour les mots à écarter. L'espace et le point-virgule séparent, la
 *   virgule aussi, sauf entre deux chiffres (« 3,5 »). La ponctuation de phrase, les guillemets et les parenthèses aux deux bouts d'un
 *   mot sont ignorés ; tout autre signe compte (« C++ », « 50% », « A-3 », « l'accord », « 1.2 »).
 * - Tous les mots tapés doivent se trouver ; un mot correspond s'il est **contenu** dans le texte plié (« réuni » trouve
 *   « réunion »). Le type de correspondance (mot entier, début de mot, morceau) sert au tri (`search-rank.ts`).
 * - Une lettre ne suffit pas : un mot d'une seule lettre est écarté ; sans aucun mot d'au moins deux lettres, la requête
 *   est refusée avec sa phrase (`SEARCH_TOO_SHORT`).
 *
 * Écarts écrits avec le filtre du tableau (TL3 : découpe sur les espaces, `foldText`, `includes`) : dès qu'il reste un mot d'au
 * moins deux lettres une fois la ponctuation retirée, **quand le filtre dit oui, la recherche dit oui** (chaque mot cherché est un
 * morceau d'un mot du filtre) ; la recherche est plus tolérante sur la ponctuation, « œ/æ », les apostrophes typographiques et les
 * espaces insécables, et plus stricte quand il ne reste que des lettres seules (« (a) » est refusé).
 */
import { foldText } from './text';

/** Longueur maximale gardée d'une requête tapée. */
export const SEARCH_QUERY_MAX = 200;
/** Nombre maximal de mots d'une requête. */
export const SEARCH_WORDS_MAX = 10;
/** Nombre minimal de lettres d'un mot cherché. */
export const SEARCH_WORD_MIN = 2;
/** Longueur maximale d'un texte lu avant pliage (une ligne illisible ou énorme ne ralentit jamais l'appel). */
export const SEARCH_FIELD_TEXT_MAX = 20_000;
/** Longueur maximale d'un extrait rendu. */
export const SEARCH_SNIPPET_MAX = 120;

export const SEARCH_TOO_SHORT = 'Tapez au moins deux lettres.';

export type MatchKind = 'word' | 'prefix' | 'part';

const APOSTROPHES = /[’‘ʼ]/g;
const SPACES = /\s+/g;

/** Pliage de recherche : voir l'en-tête du fichier. Idempotent. */
export function searchFold(text: string): string {
  return foldText(text).replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(APOSTROPHES, "'").replace(SPACES, ' ');
}

/** Coupe à `max` unités sans séparer une paire de substitution ni un signe de ses accents décomposés. Idempotente. */
export function cutText(text: string, max: number): string {
  if (text.length <= max) return text;
  let end = max;
  if (/[\uD800-\uDBFF]/.test(text.charAt(end - 1))) end -= 1;
  while (end > 0 && /^\p{M}/u.test(text.slice(end))) {
    end -= 1;
    if (end > 0 && /[\uDC00-\uDFFF]/.test(text.charAt(end)) && /[\uD800-\uDBFF]/.test(text.charAt(end - 1))) end -= 1;
  }
  return text.slice(0, end);
}

const WORD_BREAKS = /[\s;]+|(?<!\d),|,(?!\d)/;
const EDGES = /^[\s.,;:!?…"«»“”„‹›'’‘ʼ‚()]+|[\s.,;:!?…"«»“”„‹›'’‘ʼ‚()]+$/g;

/** Texte sans espaces, ponctuation de phrase, guillemets ni parenthèses aux deux bouts. */
export const trimPunctuation = (text: string): string => text.replace(EDGES, '');

/** Mots tels que tapés (casse, accents) : voir l'en-tête du fichier. */
const splitWords = (text: string): string[] => text.split(WORD_BREAKS).map(trimPunctuation).filter((w) => w !== '');

/** Mots pliés d'une saisie, sans doublon, dans l'ordre ; un mot d'une lettre est écarté (caractères visibles, pas unités UTF-16). */
export function queryWords(text: string): string[] {
  return [...new Set(splitWords(text).map((w) => searchFold(w)))].filter((w) => [...w].length >= SEARCH_WORD_MIN);
}

/**
 * Requête gardée : coupée à 200 signes puis à 10 mots, casse et accents tels que tapés, mots séparés par une seule espace.
 * **Idempotente** : `cutQuery(cutQuery(x)) === cutQuery(x)`.
 */
export function cutQuery(query: string): string {
  return splitWords(cutText(query, SEARCH_QUERY_MAX)).slice(0, SEARCH_WORDS_MAX).join(' ');
}

export interface ParsedQuery {
  /** Mots pliés, sans doublon, dans l'ordre de saisie (au plus 10). */
  words: string[];
  /** `'empty'` : rien de tapé ; `'short'` : aucun mot d'au moins deux lettres ; `null` : requête utilisable. */
  problem: 'empty' | 'short' | null;
}

export function parseQuery(query: string): ParsedQuery {
  if (query.trim() === '') return { words: [], problem: 'empty' };
  const words = queryWords(cutQuery(query));
  return { words, problem: words.length === 0 ? 'short' : null };
}

const WORD_CHAR = /[\p{L}\p{N}]/u;
const isWordChar = (ch: string | undefined): boolean => ch !== undefined && ch !== '' && WORD_CHAR.test(ch);

/** Meilleur type de correspondance d'un mot plié dans un texte plié, ou `null`. Mot entier > début de mot > morceau. */
export function matchKind(folded: string, word: string): MatchKind | null {
  let at = folded.indexOf(word);
  if (at < 0) return null;
  let best: MatchKind = 'part';
  while (at >= 0) {
    const startsWord = !isWordChar(folded[at - 1]);
    const endsWord = !isWordChar(folded[at + word.length]);
    if (startsWord && endsWord) return 'word';
    if (startsWord) best = 'prefix';
    at = folded.indexOf(word, at + 1);
  }
  return best;
}

export interface FieldMatch {
  /** Mots (indices dans `words`) trouvés dans ce texte, avec leur meilleur type de correspondance. */
  hits: { word: number; kind: MatchKind }[];
  /** Extrait du texte (120 signes au plus) centré sur le premier mot trouvé ; `''` si rien n'est trouvé. */
  snippet: string;
}

/** Mots trouvés dans un texte (lu tel quel, espaces repliées, coupé à 20 000 signes avant pliage) : rien trouvé = `hits` vide. */
export function matchText(text: string, words: readonly string[]): FieldMatch {
  const flat = cutText(text, SEARCH_FIELD_TEXT_MAX).replace(SPACES, ' ').trim();
  const folded = searchFold(flat);
  const hits: FieldMatch['hits'] = [];
  let first = -1;
  words.forEach((w, word) => {
    const kind = matchKind(folded, w);
    if (kind) {
      hits.push({ word, kind });
      const at = folded.indexOf(w);
      if (first < 0 || at < first) first = at;
    }
  });
  return { hits, snippet: hits.length === 0 ? '' : excerptAround(flat, first) };
}

/**
 * Extrait de `SEARCH_SNIPPET_MAX` signes au plus autour de la position `foldedAt` du texte plié de `flat` (texte aux espaces
 * déjà repliées) : la position est reportée sur le texte tel qu'écrit (le pliage change des longueurs : « œ »), jamais au milieu
 * d'un signe composé. Un texte court est rendu entier. Au plus 120 signes, marques « … » comprises.
 */
export function excerptAround(flat: string, foldedAt: number): string {
  if (flat.length <= SEARCH_SNIPPET_MAX) return flat;
  const at = originalIndex(flat, foldedAt);
  const start = alignStart(flat, Math.max(0, at - 40));
  const room = SEARCH_SNIPPET_MAX - (start > 0 ? 1 : 0);
  const head = start > 0 ? '…' : '';
  if (flat.length - start <= room) return `${head}${flat.slice(start)}`;
  return `${head}${cutText(flat.slice(start), room - 1).trimEnd()}…`;
}

/** Début de coupe jamais au milieu d'une paire de substitution ni d'un accent décomposé. */
function alignStart(text: string, start: number): number {
  let s = start;
  while (s > 0 && (/[\uDC00-\uDFFF]/.test(text.charAt(s)) || /^\p{M}/u.test(text.slice(s)))) s -= 1;
  return s;
}

/** Signes gardés de chaque côté d'une suite de mots trouvée (recherche de l'onglet Documents). */
const PHRASE_AROUND = 60;

/**
 * Extrait autour d'une suite de `foldedLength` signes trouvée en `foldedAt` dans le texte plié de `flat` (texte aux espaces déjà
 * repliées) : la suite entière, 60 signes de chaque côté, « … » là où le texte est coupé. Positions reportées sur le texte écrit.
 */
export function excerptOfPhrase(flat: string, foldedAt: number, foldedLength: number): string {
  const start = alignStart(flat, Math.max(0, originalIndex(flat, foldedAt) - PHRASE_AROUND));
  const rest = flat.slice(start);
  const kept = cutText(rest, originalIndex(flat, foldedAt + foldedLength) + PHRASE_AROUND - start);
  return `${start > 0 ? '…' : ''}${kept.trim()}${kept.length < rest.length ? '…' : ''}`;
}

/** Signes pliés d'un coup pour avancer vite dans un long texte. */
const FOLD_BLOCK = 4_096;

/** Position, dans `flat`, du signe qui produit le `foldedAt`-ième signe du texte plié (par blocs, puis signe à signe) ; temps linéaire. */
function originalIndex(flat: string, foldedAt: number): number {
  if (foldedAt <= 0) return 0;
  let produced = 0;
  let i = 0;
  while (i < flat.length) {
    // Deux signes de plus que le bloc : `cutText` voit ainsi si la coupe tombe au milieu d'un signe composé.
    const block = cutText(flat.slice(i, i + FOLD_BLOCK + 2), FOLD_BLOCK);
    const length = searchFold(block).length;
    if (block === '' || produced + length >= foldedAt) break;
    produced += length;
    i += block.length;
  }
  while (i < flat.length && produced < foldedAt) {
    const ch = String.fromCodePoint(flat.codePointAt(i)!);
    produced += searchFold(ch).length;
    i += ch.length;
  }
  return i;
}
