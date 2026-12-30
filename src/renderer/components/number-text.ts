/**
 * Nombres écrits à la main dans une fenêtre (D-1223) : partout la lecture du noyau, celle des imports et des fiches. « 1 250,50 € » se lit. « HT » ou
 * « TTC » après le nombre est refusé : la case dit déjà lequel elle attend, et l'autre ne doit pas passer sans être vu.
 */
import { parseNumber } from '../../core/domain/values';

/** Écritures courantes à la main, qu'un fichier n'a pas : espace fine d'un texte copié, « ,5 » et « 5, ». */
const tidy = (text: string): string =>
  text
    .replace(/\p{Zs}/gu, ' ')
    .trim()
    .replace(/^([-+\u2212]?)([.,]\d)/, '$10$2')
    .replace(/(\d)[.,](?=\s*€?$)/, '$1');

/** `null` : rien d'écrit, ou pas un nombre. */
export function readNumber(text: string): number | null {
  const read = text.trim() === '' ? null : parseNumber(tidy(text));
  return read?.ok ? read.value : null;
}
export const NOT_A_NUMBER = 'Écrivez un nombre, par exemple 1 250,50.';

/** Écrit, mais pas lisible comme un nombre. */
export const unreadable = (text: string): boolean => text.trim() !== '' && readNumber(text) === null;

/** Valeur proposée dans une case : « 1250,5 ». */
export const writtenNumber = (n: number): string => String(n).replace('.', ',');
