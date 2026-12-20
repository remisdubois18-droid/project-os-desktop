/**
 * Règle de mots de la recherche globale (T10, point 3) : **une seule** règle pour dire « ce mot se trouve dans ce texte ».
 * Pure : aucune lecture de l'heure, de la base ni de l'écran ; aucune expression régulière construite depuis la requête, aucun
 * `LIKE` (les signes `%`, `_`, `*`, `"`, `\` sont des signes ordinaires).
 *
 * - `searchFold` : `foldText` (sans accents ni casse) + « œ → oe », « æ → ae » + apostrophes typographiques (’ ‘ ʼ) → `'`
 *   + toute suite d'espaces (dont U+00A0 et U+202F) → une espace. Appliquée **des deux côtés** (texte et mots tapés).
 * - Tous les mots tapés doivent se trouver ; un mot correspond s'il est **contenu** dans le texte plié (« réuni » trouve
 *   « réunion »). Le type de correspondance (mot entier, début de mot, morceau) sert au tri (`search-rank.ts`).
 * - Une lettre ne suffit pas : un mot d'une seule lettre est écarté ; sans aucun mot d'au moins deux lettres, la requête
 *   est refusée avec sa phrase (`SEARCH_TOO_SHORT`).
 * - Petits mots de liaison (« de », « en », « les »…, `SEARCH_LINK_WORDS`) : ignorés quand d'autres mots sont tapés (U3).
 *
 * Écarts écrits avec le filtre du tableau (TL3 : découpe en mots, `foldText`, `includes`) : pour les mots d'au
 * moins deux lettres, **quand le filtre dit oui, la recherche dit oui** ; la recherche est plus tolérante sur « œ/æ »,
 * les apostrophes typographiques et les espaces insécables, et plus stricte sur un mot d'une lettre.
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

/**
 * Requête gardée : coupée à 200 signes puis à 10 mots, **telle que tapée** (casse, accents), mots séparés par une seule
 * espace. **Idempotente** : `cutQuery(cutQuery(x)) === cutQuery(x)`.
 */
export function cutQuery(query: string): string {
  const words = cutText(query, SEARCH_QUERY_MAX).split(SPACES).filter((w) => w !== '');
  return words.slice(0, SEARCH_WORDS_MAX).join(' ');
}

export interface ParsedQuery {
  /** Mots pliés, sans doublon, dans l'ordre de saisie (au plus 10). */
  words: string[];
  /** `'empty'` : rien de tapé ; `'short'` : aucun mot d'au moins deux lettres ; `null` : requête utilisable. */
  problem: 'empty' | 'short' | null;
}

export function parseQuery(query: string): ParsedQuery {
  const kept = cutQuery(query);
  if (kept === '') return { words: [], problem: 'empty' };
  const words: string[] = [];
  for (const raw of kept.split(' ')) {
    const w = searchFold(raw).trim();
    // Un mot d'une lettre est écarté ; compté en caractères visibles, pas en unités UTF-16.
    if ([...w].length < SEARCH_WORD_MIN) continue;
    if (!words.includes(w)) words.push(w);
  }
  if (words.length === 0) return { words, problem: 'short' };
  // U3 (audit du 18/12/2026, TRV-02) : « tâches de Thomas », « en retard » : les petits mots de liaison sont ignorés quand la
  // saisie a aussi d'autres mots (une saisie faite seulement de petits mots est cherchée telle quelle).
  const useful = words.filter((w) => !SEARCH_LINK_WORDS.has(w));
  return { words: useful.length > 0 ? useful : words, problem: null };
}

/** Petits mots de liaison (pliés) ignorés à côté d'autres mots (U3). */
export const SEARCH_LINK_WORDS: ReadonlySet<string> = new Set(['le', 'la', 'les', 'un', 'une', 'des', 'de', 'du', 'au', 'aux', 'et', 'ou', 'en', 'par', 'pour', 'sur', 'dans', 'avec', 'mon', 'ma', 'mes', "l'", "d'"]);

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

/** Position, dans `flat`, du signe qui produit le `foldedAt`-ième signe du texte plié (reconstruit signe à signe). */
function originalIndex(flat: string, foldedAt: number): number {
  if (foldedAt <= 0) return 0;
  let produced = 0;
  let i = 0;
  for (const ch of flat) {
    if (produced >= foldedAt) break;
    produced += searchFold(ch).length;
    i += ch.length;
  }
  return i;
}
