/**
 * Graphique de l'onglet « Budget » (UC-18, BAO-6) : barres groupées prévu / engagé / réalisé par catégorie (sinon par
 * état), à partir des totaux déjà rendus par `finance.budget` et des seules mesures disponibles ; l'enveloppe en repère si
 * sa valeur n'est pas nulle. Aucun calcul nouveau : les totaux du serveur font foi (une ligne exclue reste exclue).
 * S'ajoute aux tableaux de l'onglet, ne les remplace pas.
 */
import type { BudgetSummary } from '../../../core/contracts/api/finance';
import { Chart } from '../../components/chart/Chart';
import type { ChartModel } from '../../components/chart/model';

export function budgetChartModel(summary: BudgetSummary): ChartModel {
  const byCategory = summary.byCategory.length > 0;
  const groups = byCategory ? summary.byCategory : summary.byState;
  const measures = summary.measures.filter((m) => m.available);
  return {
    title: byCategory ? 'Budget par catégorie' : 'Budget par statut',
    categoryHeader: byCategory ? 'Catégorie' : 'Statut',
    categoryNoun: byCategory ? ['catégorie', 'catégories'] : ['statut', 'statuts'],
    categories: groups.map((g) => g.label),
    series: measures.map((m) => ({ key: m.key, label: m.label, tone: m.key, values: groups.map((g) => g.totals[m.key]) })),
    unit: { kind: 'amount', currency: summary.currency },
    marker: summary.envelope && summary.envelope.value !== null ? { label: summary.envelope.label, value: summary.envelope.value } : null,
    notes: groups.map((g) => (g.overrun ? 'dépassement' : null)),
  };
}

export function BudgetChart({ summary }: { summary: BudgetSummary }) {
  const model = budgetChartModel(summary);
  if (model.series.length === 0 || model.categories.length === 0) return null;
  return (
    <section className="finance-block" aria-labelledby="finance-chart-title">
      <h2 id="finance-chart-title">{model.title}</h2>
      <Chart model={model} name="budget" height={Math.max(240, Math.min(360, 160 + model.categories.length * 24))} />
    </section>
  );
}
