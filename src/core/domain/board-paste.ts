/**
 * Règle pure du collage de plusieurs lignes en plusieurs cartes (T5b, UC-16) et nettoyage d'une ligne de texte (partagé avec les
 * modèles de carte, `board-templates.ts`). Aucune importation hors du noyau, aucun texte d'écran (les phrases vivent dans
 * `kanban-paste-messages.ts`) : `normalizePaste` rend les lignes ou un **refus structuré** que l'écran dit.
 *
 * Rien n'est coupé en silence : un dépassement (texte, nombre de lignes, longueur d'une ligne) refuse **tout**. Aucune interprétation
 * (ni HTML, ni Markdown, ni formule) : un titre `=2+2` est un texte. Idempotent : `normalizePaste(lignes.join('\n'))` rend les mêmes lignes.
 */
import { stripInvisibleChars } from './text';

/** Texte collé au plus (au-delà : refus sans parcours). */
export const PASTE_TEXT_MAX = 20_000;
/** Cartes créées d'un collage au plus. */
export const PASTE_MAX_LINES = 50;
/** Signes d'un titre de carte (borne de `items.create`). */
export const PASTE_LINE_MAX = 500;
/** Titres créés d'un collage hors du tableau (sous-éléments, lignes d'une liste) : autant que de cases sur un élément, en un seul lot. */
export const PASTE_TITLES_MAX = 200;

/** Séparateurs de ligne : `\r\n`, `\r`, `\n`, U+2028, U+2029, U+0085. */
const LINE_BREAKS = /\r\n|[\r\n\u2028\u2029\u0085]/;
/** Une seule puce de début de ligne (`-`, `*`, `•`, `–`) suivie d'un espace. */
const BULLET = /^[-*•–] /u;
/** Hors du tableau : une puce ou un numéro, puis une case à cocher écrite. Une ligne qui n'a que cela est vide. */
const LIST_MARK = /^(?:(?:[-*•–—·▪◦]|\d{1,3}[.)])(?:\s+|$))?(?:\[[ xX]?\](?:\s+|$))?/u;

/**
 * Nettoie une ligne : tabulation → espace, puis chaque caractère invisible ou trompeur retiré par l'aide commune
 * (`stripInvisibleChars`, `text.ts`, CH-12 : contrôles, sauts de ligne, direction, ignorables, non-caractères ; les emoji
 * composés bien formés sont gardés, D-267, réponse 1), puis blancs rognés aux deux bouts. Ne retire **pas** la puce (propre au
 * collage) et ne coupe jamais. Idempotent (lot A de D-274).
 */
export function cleanLine(text: string): string {
  return stripInvisibleChars(text.replace(/\t/g, ' ')).trim();
}

export type PasteRefusal =
  | { kind: 'tooLong'; length: number }
  | { kind: 'tooManyLines'; count: number }
  | { kind: 'lineTooLong'; line: number; length: number }
  | { kind: 'empty' };

export type PasteResult = { ok: true; lines: string[] } | { ok: false; refusal: PasteRefusal };

/** Découpe et nettoie un texte collé. `line` d'un refus est le numéro (à partir de 1) parmi les lignes non vides conservées. */
export const normalizePaste = (text: string): PasteResult => splitPaste(text, BULLET, PASTE_MAX_LINES, PASTE_TEXT_MAX);

/** Même règle pour des sous-éléments, des lignes ou des cases : une ligne, un titre, au plus `max`. */
export const pasteTitles = (text: string, max = PASTE_TITLES_MAX): PasteResult => splitPaste(text, LIST_MARK, max, PASTE_TITLES_MAX * PASTE_LINE_MAX);

function splitPaste(text: string, mark: RegExp, maxLines: number, maxText: number): PasteResult {
  if (text.length > maxText) return { ok: false, refusal: { kind: 'tooLong', length: text.length } };
  const lines: string[] = [];
  for (const raw of text.split(LINE_BREAKS)) {
    const cleaned = cleanLine(raw);
    const line = cleanLine(cleaned.replace(mark, ''));
    if (line !== '') lines.push(line);
  }
  if (lines.length === 0) return { ok: false, refusal: { kind: 'empty' } };
  if (lines.length > maxLines) return { ok: false, refusal: { kind: 'tooManyLines', count: lines.length } };
  const tooLong = lines.findIndex((l) => l.length > PASTE_LINE_MAX);
  if (tooLong >= 0) return { ok: false, refusal: { kind: 'lineTooLong', line: tooLong + 1, length: lines[tooLong]!.length } };
  return { ok: true, lines };
}

/** Un collage ouvre l'aperçu seulement s'il porte plus d'une ligne non vide ; sinon le champ garde son comportement normal (le texte nettoyé y est inséré). */
export function isMultiLinePaste(text: string): boolean {
  if (text.length > PASTE_TEXT_MAX) return true;
  let count = 0;
  for (const raw of text.split(LINE_BREAKS)) {
    if (cleanLine(raw) !== '' && ++count > 1) return true;
  }
  return false;
}
