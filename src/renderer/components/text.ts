/**
 * Accords des textes de l'interface (R10 du chantier U, guide du ton `docs/ergonomie/TON.md`) : une seule fonction
 * `plural()` pour l'interface ; plus de pluriel entre parenthèses. Le noyau garde sa propre fonction (il n'importe pas l'interface).
 */

/** « 1 élément », « 3 éléments » ; `zero` (facultatif) pour 0 : « Aucun élément ». */
export function plural(n: number, one: string, many: string, zero?: string): string {
  if (n === 0 && zero !== undefined) return zero;
  return `${n} ${n > 1 ? many : one}`;
}
