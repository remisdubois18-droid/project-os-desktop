/** Tableau collé depuis un tableur, lu pour devenir un schéma (D-724, D-963). Fichier interne : `index.ts` ne le réexporte pas. Fonctions pures. */
import { PosError } from '../contracts/errors';
import { foldText } from '../domain/text';
import { detectDelimiter, isBlankRecord, parseCsv } from '../imports/csv';
import { CONTROL, DIAGRAM_LIMITS } from './model-rules';

/** Texte d'une case, prêt pour un libellé : une seule ligne, longueur bornée. */
export const cleanCell = (text: string): string =>
  Array.from(text.slice(0, 2_000).replace(new RegExp(CONTROL.source, 'g'), ' ').replace(/ {2,}/g, ' ').trim())
    .slice(0, DIAGRAM_LIMITS.labelChars)
    .join('')
    .trim();

/** Lignes non vides. Un tableau trop long ou mal formé est refusé, jamais coupé. */
export function tableRows(text: string): string[][] {
  // Les tabulations de tête sont des cases vides : seuls les sauts de ligne partent.
  const trimmed = text.replace(/^[\r\n]+/, '').trimEnd();
  const parsed = parseCsv(trimmed, trimmed.includes('\t') ? '\t' : detectDelimiter(trimmed).delimiter, { maxRecords: DIAGRAM_LIMITS.nodes + 1 });
  if (parsed.truncated && !parsed.blankTail) throw new PosError('VALIDATION', `Ce tableau a plus de ${DIAGRAM_LIMITS.nodes.toLocaleString('fr-FR')} lignes. Collez-en une partie.`);
  const issue = parsed.issues[0];
  if (issue) throw new PosError('VALIDATION', `À la ligne ${issue.line}, un guillemet est ouvert et jamais refermé. Retirez-le, puis recommencez.`);
  return parsed.records.filter((r) => !isBlankRecord(r)).map((r) => r.cells);
}

/** Rang de la colonne dont le titre est l'un de ces mots (écrits sans accent) ; -1 : aucune. */
export const columnOf = (heads: readonly string[] | undefined, words: readonly string[]): number => (heads ?? []).findIndex((h) => words.includes(foldText(cleanCell(h))));
