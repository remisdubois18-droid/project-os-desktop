/** Barres « créés, terminés » par mois (D-1551), les mêmes pour le tableau Kanban et pour le suivi des sprints. */
import type { MonthlyFlow } from '../../../core/domain/board-flow';
import { monthLabel } from '../../../core/portfolio/months';
import type { ChartModel, ChartUnit } from './model';

export function monthlyChartModel(flow: MonthlyFlow, title: string, unit: ChartUnit, feminine = false): ChartModel {
  const e = feminine ? 'e' : '';
  return {
    title,
    categoryHeader: 'Mois',
    categoryNoun: ['mois', 'mois'],
    categories: flow.months.map((m) => monthLabel(m.month)),
    series: [
      { key: 'created', label: `Créé${e}s`, tone: 'planned', values: flow.months.map((m) => m.created) },
      { key: 'finished', label: `Terminé${e}s`, tone: 'actual', values: flow.months.map((m) => m.finished) },
    ],
    unit,
    whole: true,
    manyCategories: true,
    notes: flow.months.map((_, i) => (i === flow.months.length - 1 ? 'mois en cours' : null)),
  };
}
