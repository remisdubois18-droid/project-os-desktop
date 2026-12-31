/** Budget de tous les projets par année → document imprimable (D-1535) : un tableau par devise, puis le détail par projet. Fonction pure. */
import { type BudgetYearAmounts, type ProjectBudgetYears } from '../contracts/api/portfolio-budget';
import { formatDateFr } from '../domain/dates';
import { plural } from '../domain/text';
import { formatMoney } from '../finance/format';
import { BUDGET_YEAR_LABELS, BUDGET_YEAR_RULES, budgetYearCurrencies, budgetYearTable } from '../portfolio/budget-years';
import { NO_VALUE } from './dashboard-print';
import type { PrintDocument, PrintTable } from './print-html';
import type { PrintWorkbookCell, PrintWorkbookTyped } from './print-workbook';

type Typed = (PrintWorkbookCell | null)[][];

export function budgetYearsPrintDocument({ projects, program, includeClosed, today, footer }: { projects: readonly ProjectBudgetYears[]; program: string | null; includeClosed: boolean; today: string; footer: string }): { doc: PrintDocument; typed: PrintWorkbookTyped } {
  const tables: PrintTable[] = [];
  const typed: Typed[] = [];
  const add = (table: PrintTable, cells: Typed) => {
    tables.push(table);
    typed.push(cells);
  };
  const currencies = budgetYearCurrencies(projects);
  const notes = new Set<string>();
  for (const currency of currencies) {
    const t = budgetYearTable(projects, currency);
    const text = (a: BudgetYearAmounts) => t.measures.map((m) => ((v) => (v === null ? NO_VALUE : `${formatMoney(v)} ${currency}`))(a[m]));
    const cells = (a: BudgetYearAmounts) => t.measures.map((m): PrintWorkbookCell | null => ((v) => (v === null ? null : { kind: 'amount', value: v, currency }))(a[m]));
    // Une année est un nombre dans le classeur : elle se trie et se filtre.
    const year = (key: string): PrintWorkbookCell | null => (/^\d+$/.test(key) ? { kind: 'number', value: Number(key) } : null);
    const heads = t.measures.map((m) => BUDGET_YEAR_LABELS[m]);
    const of = currencies.length > 1 ? ` (${currency})` : '';
    add(
      { heading: `Tous les projets${of}`, columns: ['Année', 'Projets', ...heads], rows: [...t.groups.map((g) => [g.label, String(g.lines.length), ...text(g.amounts)]), ['Ensemble', String(t.count), ...text(t.totals)]] },
      [...t.groups.map((g) => [year(g.key), { kind: 'number' as const, value: g.lines.length }, ...cells(g.amounts)]), [null, { kind: 'number', value: t.count }, ...cells(t.totals)]],
    );
    const lines = t.groups.flatMap((g) => g.lines.map((l) => ({ g, l })));
    add(
      { heading: `Projet par projet${of}`, columns: ['Année', 'Code', 'Projet', ...heads], rows: lines.map(({ g, l }) => [g.label, l.project.code ?? NO_VALUE, l.project.name, ...text(l.amounts)]) },
      lines.map(({ g, l }) => [year(g.key), null, null, ...cells(l.amounts)]),
    );
    for (const n of t.notes) notes.add(currencies.length > 1 ? `${currency} : ${n}` : n);
  }
  const said = [...notes, ...BUDGET_YEAR_RULES];
  add({ heading: 'À savoir', columns: ['Remarque'], rows: said.map((n) => [n]) }, said.map(() => [null]));
  const counted = projects.filter((p) => p.rows.length > 0).length;
  return {
    doc: {
      title: 'Budget de tous les projets, année par année',
      subtitle: `Situation au ${formatDateFr(today)} — ${[plural(counted, 'projet', 'projets'), ...(program ? [`Programme : ${program}`] : []), ...(includeClosed ? ['Projets clôturés et archivés compris'] : [])].join(' ; ')}`,
      orientation: 'landscape',
      footer,
      tables,
    },
    typed: { currency: '', tables: typed },
  };
}
