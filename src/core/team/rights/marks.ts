import type { TeamValue } from '../../contracts/team';

/** Ce qui reste, au registre, d'une valeur effacée pour de bon que le contrôle des droits lit encore. Aucune saisie ne commence ainsi. */
export const ERASED = '\u0000effacé';
/** `null` : ce n'est pas une marque numérotée. */
export function markNumber(value: TeamValue): number | null {
  const n = isErased(value) ? NUMBER.exec(String(value))?.[1] : undefined;
  return n === undefined ? null : Number(n);
}
const NUMBER = /effacé (\d{1,9})(?:$|")/;
const IN_JSON = `{"erased":${JSON.stringify(ERASED).slice(0, -1)}`;
export const isErased = (value: TeamValue | undefined): boolean => typeof value === 'string' && (value.startsWith(ERASED) || value.startsWith(IN_JSON));
