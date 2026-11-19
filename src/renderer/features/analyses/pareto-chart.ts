/**
 * Modèle du graphique d'une Pareto pour l'enveloppe commune (BAO-6) : part et part cumulée en pour cent, repère à 80 %.
 * Sans courbe ni unité « nombre » tant que BAO-19 ne les a pas ajoutées au modèle commun (demande BAO-22-D6) : la part cumulée
 * est dessinée en barres, les nombres sont dans le tableau de l'onglet. Aucun calcul ici : le résultat de `computePareto`.
 */
import type { ParetoResult } from '../../../core/analyses/pareto';
import type { ChartModel } from '../../components/chart/model';

export function paretoChartModel(title: string, result: ParetoResult): ChartModel {
  return {
    title,
    categoryHeader: 'Catégorie',
    categoryNoun: ['catégorie', 'catégories'],
    categories: result.rows.map((r) => r.label),
    series: [
      { key: 'share', label: 'Part', tone: 'progress', values: result.rows.map((r) => r.sharePercent) },
      { key: 'cumulative', label: 'Part cumulée', tone: 'planned', values: result.rows.map((r) => r.cumulativePercent) },
    ],
    unit: { kind: 'percent' },
    marker: { label: 'Repère 80 %', value: 80 },
    notes: result.rows.map((r) => (r.tied ? 'à égalité' : null)),
  };
}
