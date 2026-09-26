/** Mise en forme des montants et quantités (français, séparateur de milliers : espace insécable). */

/** Arrondi au centième, pour éviter les écarts de virgule flottante dans les sommes. */
export function roundAmount(n: number): number {
  return Math.round(n * 100) / 100;
}

/** 12345.5 → « 12 345,5 » ; −2000 → « −2 000 ». */
export function formatAmount(n: number): string {
  const r = roundAmount(n);
  const negative = r < 0;
  const [int, dec] = Math.abs(r).toFixed(2).replace(/0+$/, '').replace(/\.$/, '').split('.');
  const grouped = int!.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${negative ? '−' : ''}${grouped}${dec ? `,${dec}` : ''}`;
}
