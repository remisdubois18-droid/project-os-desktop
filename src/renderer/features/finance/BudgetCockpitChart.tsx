/**
 * Petit graphique de l'encart « Budget » du tableau de bord (UC-15, BAO-6) : une barre par mesure disponible
 * (`summary.totals`) et l'enveloppe, mêmes chiffres que la liste `cockpit-figures`, qui reste.
 */
import type { BudgetSummary } from '../../../core/contracts/api/finance';
// Modèle déplacé tel quel dans le noyau (Demande BAO-16-R4, CH-146) : une seule règle pour l'écran et le PDF du tableau de bord.
import { budgetCockpitChartModel } from '../../../core/documents/chart-svg';
import { Chart } from '../../components/chart/Chart';

export function BudgetCockpitChart({ summary }: { summary: BudgetSummary }) {
  const model = budgetCockpitChartModel(summary);
  // Rien à dessiner quand tout est à zéro : les chiffres de l'encart le disent déjà.
  if (!model.series.some((s) => s.values.some((v) => v))) return null;
  return <Chart model={model} name="budget-tableau-de-bord" height={150} compact />;
}
