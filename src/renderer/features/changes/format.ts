/** Mise en forme des impacts et des écarts de l'onglet « Suivi des changements » (BAO-15). */
import { plural } from '../../../core/domain/text';

/** « 1 jour de travail », « 3 jours de travail ». */
export const days = (n: number) => plural(n, 'jour de travail', 'jours de travail');

export function signed(n: number, unit: (n: number) => string): string {
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${unit(Math.abs(n))}`;
}
