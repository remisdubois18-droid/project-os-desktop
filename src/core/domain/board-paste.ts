/**
 * Règle pure du collage de plusieurs lignes en plusieurs cartes (T5b, UC-16) et nettoyage d'une ligne de texte (partagé avec les
 * modèles de carte, `board-templates.ts`). Aucune importation hors du noyau, aucun texte d'écran (les phrases vivent dans
 * `kanban-paste-messages.ts`) : `normalizePaste` rend les lignes ou un **refus structuré** que l'écran dit.
 *
 * Rien n'est coupé en silence : un dépassement (texte, nombre de lignes, longueur d'une ligne) refuse **tout**. Aucune interprétation
 * (ni HTML, ni Markdown, ni formule) : un titre `=2+2` est un texte. Idempotent : `normalizePaste(lignes.join('\n'))` rend les mêmes lignes.
 */

/** Texte collé au plus (au-delà : refus sans parcours). */
export const PASTE_TEXT_MAX = 20_000;
/** Cartes créées d'un collage au plus. */
export const PASTE_MAX_LINES = 50;
/** Signes d'un titre de carte (borne de `items.create`). */
export const PASTE_LINE_MAX = 500;

/** Séparateurs de ligne : `\r\n`, `\r`, `\n`, U+2028, U+2029, U+0085. */
const LINE_BREAKS = /\r\n|[\r\n\u2028\u2029\u0085]/;
/** Caractères supprimés : contrôle (hors tabulation, traitée à part), séparateurs de ligne et de paragraphe. */
const CONTROL = /[\p{Cc}\p{Zl}\p{Zp}]/gu;
/** Bidirectionnalité et largeur nulle : un titre ne s'affiche pas à l'envers. */
const INVISIBLE = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
/** Une seule puce de début de ligne (`-`, `*`, `•`, `–`) suivie d'un espace. */
const BULLET = /^[-*•–] /u;

/**
 * Nettoie une ligne : tabulation → espace, caractères de contrôle, bidirectionnels et de largeur nulle supprimés, blancs rognés aux
 * deux bouts. Ne retire **pas** la puce (propre au collage) et ne coupe jamais. Idempotent.
 */
export function cleanLine(text: string): string {
  return text.replace(/\t/g, ' ').replace(CONTROL, '').replace(INVISIBLE, '').trim();
}

export type PasteRefusal =
  | { kind: 'tooLong'; length: number }
  | { kind: 'tooManyLines'; count: number }
  | { kind: 'lineTooLong'; line: number; length: number }
  | { kind: 'empty' };

export type PasteResult = { ok: true; lines: string[] } | { ok: false; refusal: PasteRefusal };

/** Découpe et nettoie un texte collé. `line` d'un refus est le numéro (à partir de 1) parmi les lignes non vides conservées. */
export function normalizePaste(text: string): PasteResult {
  if (text.length > PASTE_TEXT_MAX) return { ok: false, refusal: { kind: 'tooLong', length: text.length } };
  const lines: string[] = [];
  for (const raw of text.split(LINE_BREAKS)) {
    const cleaned = cleanLine(raw);
    const line = cleanLine(cleaned.replace(BULLET, ''));
    if (line !== '') lines.push(line);
  }
  if (lines.length === 0) return { ok: false, refusal: { kind: 'empty' } };
  if (lines.length > PASTE_MAX_LINES) return { ok: false, refusal: { kind: 'tooManyLines', count: lines.length } };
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
