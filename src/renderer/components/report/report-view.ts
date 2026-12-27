/** Passage d'un résultat de rapport au modèle neutre des graphiques, et mise en forme des valeurs (D-577). Fonctions pures. */
import { REPORT_DIM_LABELS, REPORT_MEASURE_DEFS, type ProjectChart, type ReportMeasure, type ReportWidgetResult } from '../../../core/contracts/api/portfolio-reports';
import { groupTones, isAcross, isStacked, seriesTones, unitText } from '../../../core/portfolio/chart-look';
import type { ChartModel } from '../chart/model';

export const valueLabel = (value: number | null | undefined, measure: ReportMeasure, currency: string): string => unitText(value, REPORT_MEASURE_DEFS[measure].unit, currency);

export function chartModel(w: ProjectChart, r: ReportWidgetResult, currency: string, narrow = true): ChartModel {
  const unit = REPORT_MEASURE_DEFS[w.measures[0]!].unit;
  const tones = seriesTones(r);
  const byGroup = groupTones(w, r);
  const label = REPORT_DIM_LABELS[w.group!];
  return {
    title: r.title,
    categoryHeader: label,
    categoryNoun: ['valeur', 'valeurs'],
    categories: r.groups.map((g) => g.label),
    series: r.series.map((s, i) => ({ key: s.key, label: s.label, tone: tones[i]!, values: r.groups.map((g) => g.values[i] ?? null), shape: w.kind === 'line' ? 'line' : 'bar' })),
    unit: unit === 'amount' ? { kind: 'amount', currency } : unit === 'percent' ? { kind: 'percent' } : { kind: 'count', label: unit === 'days' ? 'j' : '' },
    ...(isAcross(w) ? { horizontal: true } : {}),
    ...(isStacked(w) ? { stacked: true } : {}),
    legendLines: legendLines(r, narrow),
    ...(byGroup ? { categoryTones: byGroup } : {}),
  };
}

/** Lignes de légende d'après la longueur des noms : 7 points par signe, 45 pour la pastille et l'écart. */
function legendLines(r: ReportWidgetResult, narrow: boolean): number {
  const room = narrow ? 380 : 800;
  let lines = 1;
  let used = 0;
  for (const s of r.series) {
    const size = 45 + s.label.length * 7;
    if (used > 0 && used + size > room) {
      lines += 1;
      used = 0;
    }
    used += size;
  }
  return lines;
}

export function chartHeight(w: ProjectChart, r: ReportWidgetResult, narrow = true): number {
  const more = (legendLines(r, narrow) - 1) * 24;
  if (w.kind === 'line' || w.group === 'due_month' || w.group === 'created_month') return 240 + more;
  return Math.max(160, Math.min(460, 60 + r.groups.length * (isStacked(w) ? 34 : 14 + 14 * r.series.length))) + more;
}
