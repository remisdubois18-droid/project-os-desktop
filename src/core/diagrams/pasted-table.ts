/** Tableau collé depuis un tableur, lu pour devenir un schéma (D-724, D-963). Fichier interne : `index.ts` ne le réexporte pas. Fonctions pures. */
import { PosError } from '../contracts/errors';
import { foldText } from '../domain/text';
import { detectDelimiter, isBlankRecord, isSeparatorLine, parseCsv } from '../imports/csv';
import { CONTROL, DIAGRAM_LIMITS } from './model-rules';

const CONTROLS = new RegExp(CONTROL.source, 'g');
const oneLine = (text: string) => text.slice(0, 2_000).replace(CONTROLS, ' ').replace(/ {2,}/g, ' ').trim();

/** Texte d'une case, prêt pour un libellé : une seule ligne, longueur bornée. */
export const cleanCell = (text: string): string =>
  Array.from(oneLine(text))
    .slice(0, DIAGRAM_LIMITS.labelChars)
    .join('')
    .trim();

/** Vrai si `cleanCell` coupe ce texte : à dire à la personne. */
export const isCut = (text: string): boolean => text.trim().length > 2_000 || Array.from(oneLine(text)).length > DIAGRAM_LIMITS.labelChars;

/** Lignes non vides. `delimiter` : imposé par l'appelant ; sinon la tabulation, ou celui que le texte montre. Un tableau trop long ou mal formé est refusé, jamais coupé. */
export function tableRows(text: string, delimiter?: '\t'): string[][] {
  // Les tabulations de tête sont des cases vides : seuls les sauts de ligne partent.
  const trimmed = text.replace(/^[\r\n]+/, '').trimEnd();
  const parsed = parseCsv(trimmed, delimiter ?? (trimmed.includes('\t') ? '\t' : detectDelimiter(trimmed).delimiter), { maxRecords: DIAGRAM_LIMITS.nodes + 1 });
  if (parsed.truncated && !parsed.blankTail) throw new PosError('VALIDATION', `Ce tableau a plus de ${DIAGRAM_LIMITS.nodes.toLocaleString('fr-FR')} lignes. Collez-en une partie.`);
  const issue = parsed.issues[0];
  if (issue) throw new PosError('VALIDATION', `À la ligne ${issue.line}, un guillemet est ouvert et jamais refermé. Retirez-le, puis recommencez.`);
  return parsed.records.filter((r) => !isBlankRecord(r) && !isSeparatorLine(r)).map((r) => r.cells);
}

/** Rang de la colonne dont le titre est l'un de ces mots (écrits sans accent) ; -1 : aucune. */
export const columnOf = (heads: readonly string[] | undefined, words: readonly string[]): number => (heads ?? []).findIndex((h) => words.includes(foldText(cleanCell(h))));
