/**
 * Calculs sur des nombres décimaux, avec les règles du tableur : les champs calculés d'une fiche (`expressions.ts`) et les calculs d'un
 * classeur produit (`calc-results.ts`) passent par ici, pour ne jamais se contredire. Fonctions pures.
 */

/** Quinze chiffres au plus, comme le tableur : 0,1 + 0,2 donne 0,3 et 0,7 / 0,1 donne 7. */
export const fifteenDigits = (n: number): number => (n === 0 ? 0 : Number(n.toPrecision(15)));

/** Somme ou différence : un reste plus petit que la précision des deux nombres vaut zéro (0,3 − 0,2 − 0,1 donne 0). */
export function addDecimal(l: number, r: number): number {
  const sum = l + r;
  return Math.abs(sum) < 1e-15 * Math.max(Math.abs(l), Math.abs(r)) ? 0 : sum;
}

/** Arrondi à `places` décimales (négatif : à la dizaine, à la centaine…) ; la moitié s'éloigne de zéro : 9,495 donne 9,50 et −2,5 donne −3. */
export function roundDecimal(value: number, places: number): number {
  const power = 10 ** Math.abs(places);
  const scaled = Math.round(fifteenDigits(places < 0 ? Math.abs(value) / power : Math.abs(value) * power));
  if (scaled === 0) return 0;
  return Math.sign(value) * (places < 0 ? scaled * power : scaled / power);
}
