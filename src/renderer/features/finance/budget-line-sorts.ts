/** Ce que compare chaque colonne du tableau « Lignes du budget » (D-1540). « Alerte » : ce qui dépasse, puis ce qui reste à regarder. */
import type { BudgetLine, BudgetSummary } from '../../../core/contracts/api/finance';
import type { MethodDefinition } from '../../../core/contracts/method';
import { stateOrder, type SortColumn, type SortColumns } from '../../../core/domain/table-sort';
import { lineAlertText } from '../../../core/finance/budget-transfers';
import { plannedSplitSignal } from '../../../core/finance/budget-outlook';
import { estimateSourceLabel, lineMeasures, outlookColumns } from './BudgetOutlookSection';

const amount = (value: (l: BudgetLine) => number | null | undefined): SortColumn<BudgetLine> => ({ value, first: -1 });

function alertRank(l: BudgetLine): number | null {
  if (l.excluded) return null;
  return lineAlertText(l) !== null ? 3 : l.paidOverrun ? 2 : plannedSplitSignal(l, String) ? 1 : null;
}

export function budgetLineSorts(def: MethodDefinition, s: BudgetSummary | undefined): SortColumns<BudgetLine> {
  if (!s) return {};
  return {
    ref: { value: (l) => l.ref },
    title: { value: (l) => l.title },
    alert: { value: alertRank, first: -1 },
    state: { value: (l) => stateOrder(def, l.typeKey, l.state) },
    category: { value: (l) => l.budgetCategoryLabel },
    year: { value: (l) => l.year },
    nature: { value: (l) => l.natureLabel },
    ...Object.fromEntries(lineMeasures(s).map((m) => [m.key, amount((l) => l[m.key])])),
    ...Object.fromEntries(outlookColumns(s).map((c) => [c.key, amount((l) => l[c.lineKey])])),
    source: { value: (l) => estimateSourceLabel(l) },
  };
}
