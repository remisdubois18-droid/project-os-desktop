/** Devises des montants de plusieurs projets (D-1154, D-1220) : « € », « € HT » et « € TTC » sont la même monnaie, pas la même base. */
import { bareCurrency } from '../vat';

export const sameMoney = (a: string, b: string): boolean => bareCurrency(a) === bareCurrency(b);

/** La plus répandue ; à égalité, `preferred`, puis l'ordre des mots. Vide : `preferred`. */
export function usualCurrency(currencies: readonly string[], preferred: string): string {
  const uses = new Map<string, number>();
  for (const c of currencies) uses.set(c, (uses.get(c) ?? 0) + 1);
  return [...uses].sort(([a, n], [b, m]) => m - n || Number(b === preferred) - Number(a === preferred) || a.localeCompare(b, 'fr'))[0]?.[0] ?? preferred;
}
