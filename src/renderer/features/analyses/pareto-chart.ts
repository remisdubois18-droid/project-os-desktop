/**
 * Modèle du graphique d'une Pareto pour l'enveloppe commune (BAO-6) : part en barres et part cumulée en courbe (forme `line`
 * ajoutée par BAO-19 ; BAO-22-D6, FINITIONS-D280 F1), en pour cent, repère à 80 %. Les nombres restent dans le tableau de
 * l'onglet : des barres en « quantité » demanderaient un second axe que le modèle commun n'a pas (`ChartModel.unit` unique ;
 * demande au titulaire de `components/chart/**`). Aucun calcul ici : le résultat de `computePareto`.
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
      { key: 'cumulative', label: 'Part cumulée', tone: 'planned', shape: 'line', values: result.rows.map((r) => r.cumulativePercent) },
    ],
    unit: { kind: 'percent' },
    marker: { label: 'Repère 80 %', value: 80 },
    notes: result.rows.map((r) => (r.tied ? 'à égalité' : null)),
  };
}
