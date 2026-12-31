/**
 * Accords des textes de l'interface (R10 du chantier U, guide du ton `docs/ergonomie/TON.md`) : une seule règle de
 * pluriel, celle du noyau (`src/core/domain/text.ts`), réexportée pour l'interface (MC72-R-6) ; plus de pluriel entre
 * parenthèses.
 */
export { plural } from '../../core/domain/text';

/** « Ana, Bo et Cléo ». */
export const andList = (words: readonly string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} et ${words.at(-1)}`);

/** « de Camille », « d’Inès », « d’Yves », « de Yann » (le h, muet ou non, garde « de »). */
export const ofPerson = (name: string): string => (/^(?:[aeiouœæ]|y(?![aeiou]))/iu.test(name.normalize('NFD').replace(/\p{M}/gu, '')) ? `d’${name}` : `de ${name}`);

/**
 * Nom d'une suite de statuts sans le préfixe « Statuts : » que l'assistant de méthode y met déjà (W3-2, W4-5) : l'écran qui
 * écrit « Statuts » devant ne le répète pas. Partagé par le Studio et la bibliothèque d'éléments (aucun module d'interface
 * n'importe un autre, `check-boundaries.mjs`).
 */
export function statutsSansPrefixe(label: string): string {
  return label.startsWith('Statuts : ') && label.length > 'Statuts : '.length ? label.slice('Statuts : '.length) : label;
}
