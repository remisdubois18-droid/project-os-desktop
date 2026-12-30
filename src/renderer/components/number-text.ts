/** Nombres écrits à la main dans une fenêtre (D-1223) : partout la lecture du noyau, celle des imports et des fiches. « 1 250,50 € » se lit. */
import { parseNumber } from '../../core/domain/values';

/** `null` : rien d'écrit, ou pas un nombre. */
export function readNumber(text: string): number | null {
  const read = text.trim() === '' ? null : parseNumber(text);
  return read?.ok ? read.value : null;
}
export const NOT_A_NUMBER = 'Écrivez un nombre, par exemple 1 250,50.';

/** Écrit, mais pas lisible comme un nombre. */
export const unreadable = (text: string): boolean => text.trim() !== '' && readNumber(text) === null;

/** Valeur proposée dans une case : « 1250,5 ». */
export const writtenNumber = (n: number): string => String(n).replace('.', ',');
