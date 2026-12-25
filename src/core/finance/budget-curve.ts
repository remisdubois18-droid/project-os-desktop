/**
 * Courbe cumulée des dépenses (D-571, UC-18) : prévu, commandé et payé mois après mois, puis ce qui reste à payer d'après le coût final
 * estimé. Calculée sur les lignes déjà comptées par `computeBudget` : le dernier point de chaque courbe égale le total daté. Un montant
 * sans date n'est placé nulle part ; il est donné à part. Fonction pure.
 */
import type { BudgetLine, BudgetSummary } from '../contracts/api/finance';
import { budgetPlannedDate } from './budget-outlook';

export interface BudgetCurve {
  /** Mois AAAA-MM, sans trou. */
  months: string[];
  /** Cumuls à la fin de chaque mois ; commandé et payé : `null` après le mois en cours. */
  planned: number[];
  committed: (number | null)[];
  actual: (number | null)[];
  /** Payé, puis dépenses à venir au coût final estimé ; `null` avant le mois en cours. */
  forecast: (number | null)[];
  /** Montants sans date, par mesure. */
  undated: { planned: number; committed: number; actual: number };
  /** Commandé et payé datés après le mois en cours, pas encore dessinés. */
  later: { committed: number; actual: number };
}

const cents = (n: number | null | undefined) => Math.round((n ?? 0) * 100);
const monthOf = (d: string | null | undefined) => (d ? d.slice(0, 7) : null);
/** Une courbe de plus de dix ans vient d'une date mal saisie : elle n'est pas dessinée. */
const MAX_MONTHS = 120;

function nextMonth(m: string): string {
  const [y, k] = m.split('-').map(Number) as [number, number];
  return k === 12 ? `${y + 1}-01` : `${y}-${String(k + 1).padStart(2, '0')}`;
}

type Dated = { month: string | null; amount: number };

/** Commandé ou payé d'une ligne, daté par ses pièces quand elles sont comptées, sinon par la date de la ligne. */
function dated(l: BudgetLine, measure: 'committed' | 'actual'): Dated[] {
  const counted = measure === 'committed' ? l.linked?.counted?.committed : l.linked?.counted?.paid;
  if (!counted) return l[measure] ? [{ month: monthOf(l.date), amount: cents(l[measure]) }] : [];
  const kind = measure === 'committed' ? 'order' : 'invoice';
  const parts = (l.linked?.sources ?? [])
    .filter((s) => s.kind === kind && typeof s.amount === 'number' && (kind === 'order' || s.paidDate))
    .map((s) => ({ month: monthOf(kind === 'order' ? s.date : s.paidDate), amount: cents(s.amount) }));
  // Le total de la ligne fait foi : un écart avec ses pièces est placé sans date, jamais perdu.
  const rest = cents(l[measure]) - parts.reduce((n, p) => n + p.amount, 0);
  return rest === 0 ? parts : [...parts, { month: null, amount: rest }];
}

export function computeBudgetCurve(summary: BudgetSummary, today: string): BudgetCurve | null {
  const now = monthOf(today)!;
  const lines = summary.lines.filter((l) => !l.excluded);
  const planned: Dated[] = lines.filter((l) => l.planned).map((l) => ({ month: monthOf(budgetPlannedDate(l)), amount: cents(l.planned) }));
  const committed = lines.flatMap((l) => dated(l, 'committed'));
  const actual = lines.flatMap((l) => dated(l, 'actual'));
  const all = [...planned, ...committed, ...actual].flatMap((d) => (d.month ? [d.month] : []));
  if (all.length === 0) return null;
  all.push(now);
  all.sort();
  const months: string[] = [];
  for (let m = all[0]!; m <= all.at(-1)!; m = nextMonth(m)) {
    months.push(m);
    if (months.length > MAX_MONTHS) return null;
  }
  // Une seule fin de mois ne fait pas une courbe.
  if (months.length < 2) return null;
  const upTo = (list: Dated[], m: string) => list.reduce((n, d) => (d.month !== null && d.month <= m ? n + d.amount : n), 0) / 100;
  const undated = (list: Dated[]) => list.reduce((n, d) => (d.month === null ? n + d.amount : n), 0) / 100;
  const after = (list: Dated[]) => list.reduce((n, d) => (d.month !== null && d.month > now ? n + d.amount : n), 0) / 100;
  // Reste à payer d'une ligne : au mois prévu s'il est à venir, sinon au mois en cours.
  const toCome: Dated[] = lines
    .map((l) => ({ month: monthOf(budgetPlannedDate(l)) ?? now, amount: Math.max(0, cents(l.forecast) - cents(l.actual)) }))
    .map((d) => ({ ...d, month: d.month < now ? now : d.month }));
  const paidTotal = actual.reduce((n, d) => n + d.amount, 0) / 100;
  return {
    months,
    planned: months.map((m) => upTo(planned, m)),
    committed: months.map((m) => (m <= now ? upTo(committed, m) : null)),
    actual: months.map((m) => (m <= now ? upTo(actual, m) : null)),
    forecast: months.map((m) => (m < now ? null : Math.round((paidTotal + upTo(toCome, m)) * 100) / 100)),
    later: { committed: after(committed), actual: after(actual) },
    undated: { planned: undated(planned), committed: undated(committed), actual: undated(actual) },
  };
}
