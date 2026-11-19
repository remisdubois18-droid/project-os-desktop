/**
 * Petit graphique de l'encart « Budget » du tableau de bord (UC-15, BAO-6) : une barre par mesure disponible
 * (`summary.totals`) et l'enveloppe, mêmes chiffres que la liste `cockpit-figures`, qui reste.
 */
import type { BudgetSummary } from '../../../core/contracts/api/finance';
import { Chart } from '../../components/chart/Chart';
import type { ChartModel, ChartTone } from '../../components/chart/model';

export function budgetCockpitChartModel(summary: BudgetSummary): ChartModel {
  const measures = summary.measures.filter((m) => m.available);
  const envelope = summary.envelope && summary.envelope.value !== null ? summary.envelope : null;
  const categories = [...measures.map((m) => m.label), ...(envelope ? [envelope.label] : [])];
  const tones: ChartTone[] = [...measures.map((m) => m.key), ...(envelope ? (['envelope'] as const) : [])];
  return {
    title: 'Totaux du budget',
    categoryHeader: 'Mesure',
    categoryNoun: ['montant', 'montants'],
    categories,
    series: [{ key: 'amount', label: 'Montant', tone: 'planned', values: [...measures.map((m) => summary.totals[m.key]), ...(envelope ? [envelope.value] : [])] }],
    categoryTones: tones,
    unit: { kind: 'amount', currency: summary.currency },
  };
}

export function BudgetCockpitChart({ summary }: { summary: BudgetSummary }) {
  const model = budgetCockpitChartModel(summary);
  if (model.categories.length === 0) return null;
  return <Chart model={model} name="budget-tableau-de-bord" height={150} compact />;
}
