/** Mise en forme des montants et quantités (français, séparateur de milliers : espace insécable). */

/**
 * Arrondi au centième, au plus proche, la moitié s'éloignant de zéro (règle commerciale) : 1,005 → 1,01 et −1,005 → −1,01.
 * RCD-16 (audit du 21/12/2026) : `Math.round(n * 100)` donnait 1 pour 1,005 (1,005 × 100 = 100,4999… en virgule flottante) ;
 * le décalage se fait maintenant sur l'écriture décimale du nombre (« 1.005e2 » = 100,5 exactement).
 */
export function roundAmount(n: number): number {
  if (!Number.isFinite(n)) return n;
  const a = Math.abs(n);
  // Au-delà de 10^15, un nombre en virgule flottante n'a plus de centimes à arrondir.
  if (a >= 1e15) return n;
  const text = String(a);
  const cents = text.includes('e') ? Math.round(a * 100 * (1 + Number.EPSILON)) : Math.round(Number(`${text}e2`));
  const r = (n < 0 ? -cents : cents) / 100;
  return r === 0 ? 0 : r;
}

/**
 * Somme de montants (RCD-16, règle du propriétaire du 21/12/2026) : chaque montant est arrondi au centième comme il est affiché,
 * puis les montants arrondis sont additionnés exactement (centimes entiers). Le total est toujours égal à la somme des montants
 * affichés : trois lignes de 0,105 (affichées 0,11) font 0,33.
 */
export function sumAmounts(values: readonly number[]): number {
  let total = 0;
  for (const v of values) total += Math.round(roundAmount(v) * 100);
  return total / 100;
}

/** Somme d'argent toujours à deux décimales (RCD-16) : 12.5 → « 12,50 » ; 2000 → « 2 000,00 ». Pour les quantités : `formatAmount`. */
export function formatMoney(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const r = roundAmount(n);
  const [int, dec] = Math.abs(r).toFixed(2).split('.');
  const grouped = int!.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  return `${r < 0 ? '−' : ''}${grouped},${dec}`;
}

/** 12345.5 → « 12 345,5 » ; −2000 → « −2 000 ». */
export function formatAmount(n: number): string {
  const r = roundAmount(n);
  const negative = r < 0;
  const [int, dec] = Math.abs(r).toFixed(2).replace(/0+$/, '').replace(/\.$/, '').split('.');
  const grouped = int!.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${negative ? '−' : ''}${grouped}${dec ? `,${dec}` : ''}`;
}
