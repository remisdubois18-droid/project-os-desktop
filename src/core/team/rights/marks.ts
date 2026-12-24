import type { TeamValue } from '../../contracts/team';

/** Ce qui reste, au registre, d'une valeur effacée pour de bon que le contrôle des droits lit encore ; suivi d'un numéro là où des valeurs se comparent. */
export const ERASED = '\u0000effacé';
const PLAIN = /^\u0000effacé(?: (\d{1,9}))?$/;
/** Les gestes d'un automatisme, réduits à ce qu'ils demandent. La forme exacte seulement : un texte glissé derrière une marque n'en est pas une. */
const STEPS =
  /^\{"erased":"\\u0000effacé (\d{1,9})","(?:then|steps)":\[(?:\{"kind":"(?:archive|other)","typeKey":"(?:[a-z0-9_]*|\\u0000effacé)"\},?)*\](?:,"target":\{"template":"(?:[0-9a-f-]{36}|\\u0000effacé)"\})?\}$/;
const read = (value: TeamValue | undefined): RegExpExecArray | null => (typeof value === 'string' ? (PLAIN.exec(value) ?? STEPS.exec(value)) : null);

export const isErased = (value: TeamValue | undefined): boolean => read(value) !== null;
/** `null` : ce n'est pas une marque numérotée. */
export const markNumber = (value: TeamValue): number | null => {
  const n = read(value)?.[1];
  return n === undefined ? null : Number(n);
};
