/**
 * Argent à recevoir, année par année (D-1536). Rien n'est recompté : les sommes sont celles de `incomeOverview`, rangées à leur date, et chaque
 * colonne additionnée redonne ses totaux. Une somme reçue va à l'année où elle est arrivée, sinon à celle où elle était attendue ; ce qui reste à
 * recevoir, à l'année où il est attendu. `null` : aucune date ne le dit.
 */
import { sumAmounts } from '../finance/format';
import type { FundingRow, IncomeOverview, PaymentRow } from './compute';

export interface IncomeYear {
  year: number | null;
  received: number;
  /** Encore attendu, d'un financement accordé ou d'une somme qui n'en a pas. */
  remaining: number;
  /** Ce qui finance le projet : reçu et attendu, sans ce qui dépasse le montant accordé. */
  granted: number;
}

type Part = { year: number | null; amount: number };

const yearOf = (date: string | null): number | null => (date === null ? null : Number(date.slice(0, 4)));
const receivedParts = (payments: readonly PaymentRow[]): Part[] => payments.flatMap((p) => (p.received === 0 ? [] : [{ year: yearOf(p.receivedOn ?? p.expected), amount: p.received }]));
const waitingParts = (payments: readonly PaymentRow[]): Part[] => payments.flatMap((p) => (p.remaining === 0 ? [] : [{ year: yearOf(p.expected), amount: p.remaining }]));

/** De quoi ramener `parts` à `total` : ce qui manque n'a pas de date ; ce qui est en trop s'enlève des années les plus lointaines. */
function correction(parts: readonly Part[], total: number): Part[] {
  let gap = sumAmounts([total, ...parts.map((p) => -p.amount)]);
  const out: Part[] = [];
  if (gap < 0) {
    for (const p of [...parts].sort((a, b) => (b.year ?? Infinity) - (a.year ?? Infinity) || 0)) {
      const cut = Math.min(-gap, Math.max(0, p.amount));
      if (cut > 0) out.push({ year: p.year, amount: -cut });
      gap = sumAmounts([gap, cut]);
      if (gap === 0) break;
    }
  }
  return gap === 0 ? out : [...out, { year: null, amount: gap }];
}

/** Années croissantes, puis ce qui n'a pas de date. */
export function incomeByYear(o: IncomeOverview): IncomeYear[] {
  const received = receivedParts(o.payments);
  const remaining: Part[] = [];
  const granted: Part[] = [...received];
  const wait = (parts: readonly Part[]) => {
    remaining.push(...parts);
    granted.push(...parts);
  };
  const funded = (f: FundingRow) => {
    const lines = waitingParts(f.payments);
    // Les lignes prévues peuvent ne pas couvrir le montant accordé, ou le dépasser.
    const parts = [...lines, ...correction(lines, f.remaining)];
    wait(parts);
    if (f.status === 'granted') granted.push(...correction([...receivedParts(f.payments), ...parts], f.amount ?? 0));
  };
  for (const f of o.funding) if (f.status === 'granted' || f.status === 'closed') funded(f);
  wait(waitingParts(o.orphans.filter((p) => p.firm)));

  const years = [...new Set([...granted, ...received, ...remaining].map((p) => p.year))].sort((a, b) => (a ?? Infinity) - (b ?? Infinity));
  const at = (parts: readonly Part[], year: number | null) => sumAmounts(parts.filter((p) => p.year === year).map((p) => p.amount));
  return years.map((year) => ({ year, received: at(received, year), remaining: at(remaining, year), granted: at(granted, year) })).filter((r) => r.received !== 0 || r.remaining !== 0 || r.granted !== 0);
}
