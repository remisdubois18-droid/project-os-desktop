/**
 * Budget de tous les projets, année par année (D-1535, D-1536). Aucune règle d'année n'est écrite ici : les montants d'un projet sont les
 * rangées « Par année » de son budget (`computeBudgetOutlook`), son argent celui de `incomeByYear`. Les rapports lisent les mêmes rangées
 * (D-1537). Fonctions pures.
 */
import { BUDGET_YEAR_MEASURES, type BudgetYearAmounts, type BudgetYearMeasure, type BudgetYearRow, type ProjectBudgetYears } from '../contracts/api/portfolio-budget';
import type { BudgetSummary } from '../contracts/api/finance';
import type { FieldValues, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { plural } from '../domain/text';
import { formatMoney, sumAmounts } from '../finance/format';
import { projectBudget } from '../finance/project-budget';
import { incomeByYear } from '../income/by-year';
import { incomeOverview } from '../income/compute';
import { resolveIncomeConfig } from '../income/config';
import { sameMoney, usualCurrency } from './currency';

export const UNALLOCATED_KEY = '__unallocated__';
export const UNKNOWN_YEAR_KEY = '__unknown_year__';

/** Mêmes mots que le budget d'un projet. */
export const budgetYearLabel = (key: string): string => (key === '' ? 'Sans année' : key === UNALLOCATED_KEY ? 'Non réparti' : key === UNKNOWN_YEAR_KEY ? 'Année non connue' : key);
const RANK = [UNALLOCATED_KEY, UNKNOWN_YEAR_KEY, ''];
/** Années croissantes, puis « Non réparti », « Année non connue » et « Sans année ». */
export const byBudgetYear = (a: string, b: string): number => RANK.indexOf(a) - RANK.indexOf(b) || Number(a) - Number(b);

export const BUDGET_YEAR_LABELS: Record<BudgetYearMeasure, string> = { planned: 'Prévu', committed: 'Commandé', actual: 'Payé', received: 'Argent reçu', expected: 'Argent attendu', toFund: 'Reste à financer' };

type Spent = Record<'planned' | 'committed' | 'actual', number | null>;

/** Rangées « Par année » d'un budget qui portent un montant ; `null` : la méthode ne suit pas la mesure. */
export function budgetYearsOf(b: BudgetSummary): { key: string; amounts: Spent }[] {
  const has = (m: keyof Spent) => b.measures.some((x) => x.key === m && x.available);
  return (b.outlook?.byYear ?? [])
    .filter((g) => (['planned', 'committed', 'actual'] as const).some((m) => g.totals[m] !== 0))
    .map((g) => ({
      key: g.kind === 'year' || g.kind === 'unallocated' || g.kind === 'unknown_year' ? g.key : '',
      amounts: { planned: has('planned') ? g.totals.planned : null, committed: has('committed') ? g.totals.committed : null, actual: has('actual') ? g.totals.actual : null },
    }));
}

export function projectBudgetYears(def: MethodDefinition, items: Item[], fields: FieldValues, today: string): Pick<ProjectBudgetYears, 'currency' | 'rows' | 'income' | 'otherMoney'> {
  const b = projectBudget(def, items, fields);
  const { config } = resolveIncomeConfig(def);
  const money = config && incomeOverview(def, config, items, today);
  // Sans budget, l'argent à recevoir garde sa propre monnaie.
  const currency = b.configured || !money ? b.currency : money.currency;
  const income = money !== null && sameMoney(money.currency, currency);
  const spent = new Map(b.configured ? budgetYearsOf(b).map((r) => [r.key, r.amounts]) : []);
  const got = new Map(income ? incomeByYear(money).map((r) => [r.year === null ? '' : String(r.year), r]) : []);
  const has = (m: keyof Spent) => b.configured && b.measures.some((x) => x.key === m && x.available);
  const rows = [...new Set([...spent.keys(), ...got.keys()])].sort(byBudgetYear).map((key): BudgetYearRow => {
    const s = spent.get(key);
    const g = got.get(key);
    const of = (m: keyof Spent) => (has(m) ? (s?.[m] ?? 0) : null);
    const planned = of('planned');
    return {
      key,
      amounts: {
        planned,
        committed: of('committed'),
        actual: of('actual'),
        received: income ? (g?.received ?? 0) : null,
        expected: income ? (g?.remaining ?? 0) : null,
        toFund: planned === null ? null : sumAmounts([planned, -(g?.granted ?? 0)]),
      },
    };
  });
  return { currency, rows, income, otherMoney: money && !income && incomeByYear(money).length > 0 ? money.currency : null };
}

export interface BudgetYearLine {
  project: Pick<ProjectBudgetYears, 'projectId' | 'code' | 'name'>;
  amounts: BudgetYearAmounts;
}
export interface BudgetYearGroup {
  key: string;
  label: string;
  amounts: BudgetYearAmounts;
  /** Projets qui ont un montant cette année-là, par nom. */
  lines: BudgetYearLine[];
}
export interface BudgetYearTable {
  currency: string;
  /** Mesures à montrer : l'argent et le reste à financer seulement si un projet suit l'argent à recevoir. */
  measures: BudgetYearMeasure[];
  groups: BudgetYearGroup[];
  totals: BudgetYearAmounts;
  /** Projets comptés. */
  count: number;
  /** Ce qui n'est pas dans le tableau, ou qui le ferait mal lire, en phrases. */
  notes: string[];
  /** Projets comptés dans un autre tableau, en une phrase : le fichier, qui les contient tous, ne la dit pas. */
  elsewhere: string | null;
}

const NAMES = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
const total = (list: readonly BudgetYearAmounts[]): BudgetYearAmounts =>
  Object.fromEntries(BUDGET_YEAR_MEASURES.map((m) => [m, ((known) => (known.length === 0 ? null : sumAmounts(known)))(list.flatMap((a) => a[m] ?? []))])) as BudgetYearAmounts;

/** Devises des projets qui ont un montant, la plus répandue d'abord : « € HT » et « € TTC » ne s'additionnent pas. */
export function budgetYearCurrencies(projects: readonly ProjectBudgetYears[]): string[] {
  const all = projects.filter((p) => p.rows.length > 0).map((p) => p.currency);
  const first = usualCurrency(all, '€');
  return [first, ...[...new Set(all)].filter((c) => c !== first).sort(NAMES.compare)].filter((c) => all.includes(c));
}

/** Tableau d'une devise, sur les projets donnés. */
export function budgetYearTable(projects: readonly ProjectBudgetYears[], currency: string): BudgetYearTable {
  const money = (n: number) => `${formatMoney(n)} ${currency}`;
  const mine = projects.filter((p) => p.rows.length > 0 && p.currency === currency).sort((a, b) => NAMES.compare(a.name, b.name));
  const keys = [...new Set(mine.flatMap((p) => p.rows.map((r) => r.key)))].sort(byBudgetYear);
  const groups = keys.map((key): BudgetYearGroup => {
    const lines = mine.flatMap((project) => project.rows.filter((r) => r.key === key).map((r) => ({ project, amounts: r.amounts })));
    return { key, label: budgetYearLabel(key), amounts: total(lines.map((l) => l.amounts)), lines };
  });
  const income = mine.some((p) => p.income);
  const measures = BUDGET_YEAR_MEASURES.filter((m) => (['received', 'expected', 'toFund'].includes(m) ? income : mine.some((p) => p.rows.some((r) => r.amounts[m] !== null))));

  const notes: string[] = [];
  const empty = projects.filter((p) => p.rows.length === 0).length;
  if (empty > 0) notes.push(`${plural(empty, 'projet n’a', 'projets n’ont')} aucun montant.`);
  const foreign = projects.filter((p) => p.rows.length > 0 && p.currency !== currency).length;
  const elsewhere = foreign === 0 ? null : `${plural(foreign, 'projet compte', 'projets comptent')} dans une autre devise, ou dans une autre base (HT ou TTC) : ${foreign > 1 ? 'ils ont leur' : 'il a son'} propre tableau.`;
  for (const [m, what] of [['planned', 'le prévu'], ['committed', 'le commandé'], ['actual', 'le payé']] as const) {
    const lacking = measures.includes(m) ? mine.filter((p) => p.rows.every((r) => r.amounts[m] === null)).length : 0;
    if (lacking > 0) notes.push(`${plural(lacking, 'projet ne suit pas', 'projets ne suivent pas')} ${what} : rien n’y est compté.`);
  }
  if (income) {
    const lacking = mine.filter((p) => !p.income && p.rows.some((r) => r.amounts.planned)).length;
    if (lacking > 0) notes.push(`${plural(lacking, 'projet ne suit pas', 'projets ne suivent pas')} l’argent à recevoir : tout ${lacking > 1 ? 'leur' : 'son'} prévu compte comme reste à financer.`);
    const over = mine.flatMap((p) => ((n) => (n !== null && n < 0 ? [-n] : []))(total(p.rows.map((r) => r.amounts)).toFund));
    if (over.length > 0) notes.push(`${plural(over.length, 'projet a', 'projets ont')} plus d’argent que de dépenses prévues (${money(sumAmounts(over))}) : cela baisse le reste à financer de l’ensemble.`);
  }
  for (const c of new Set(mine.flatMap((p) => p.otherMoney ?? []))) {
    const n = mine.filter((p) => p.otherMoney === c).length;
    notes.push(`${plural(n, 'projet reçoit', 'projets reçoivent')} de l’argent en ${c} : il n’est pas compté.`);
  }
  return { currency, measures, groups, totals: total(groups.map((g) => g.amounts)), count: mine.length, notes, elsewhere };
}

/** « Comment est-ce calculé ? », à l'écran et dans le fichier. */
export const BUDGET_YEAR_RULES: readonly string[] = [
  'Les montants sont ceux du tableau « Par année » du budget de chaque projet. Le prévu va à l’année de la répartition, sinon du paiement prévu, sinon de la ligne. Le commandé et le payé vont à l’année de la commande et du paiement, sinon de la ligne.',
  'L’argent reçu va à l’année où il est arrivé. L’argent attendu est celui qui est accordé et pas encore reçu, à l’année où il est attendu. Un financement demandé mais pas encore accordé n’est pas compté.',
  'Reste à financer : le prévu, moins l’argent reçu et attendu de la même année. Un montant négatif veut dire que l’argent dépasse les dépenses de cette année. Une somme reçue au-delà du montant accordé n’est pas retirée.',
];
