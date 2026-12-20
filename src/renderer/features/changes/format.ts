/** Mise en forme des impacts et des écarts des pages « Demandes de changement » et « Dates réelles de fin » (BAO-15). */

/** « 1 jour de travail », « 3 jours de travail ». */
export const days = (n: number) => `${n} jour${Math.abs(n) > 1 ? 's' : ''} de travail`;

export function signed(n: number, unit: (n: number) => string): string {
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${unit(Math.abs(n))}`;
}
