/** Passage d'un résultat de rapport au modèle neutre des graphiques, et mise en forme des valeurs (D-577). Fonctions pures. */
import { isMonthDim, placeLabel, type ProjectChart, type ReportWidgetResult } from '../../../core/contracts/api/portfolio-reports';
import { chartUnitOf, groupTones, isAcross, isStacked, seriesTones, unitOfSeries } from '../../../core/portfolio/chart-look';
import type { ChartModel } from '../chart/model';

export function chartModel(w: ProjectChart, r: ReportWidgetResult, currency: string, narrow = true): ChartModel {
  const tones = seriesTones(r);
  const byGroup = groupTones(w, r);
  const label = placeLabel(w.group!, { period: w.period, fields: r.fields });
  return {
    title: r.title,
    categoryHeader: label,
    categoryNoun: ['valeur', 'valeurs'],
    categories: r.groups.map((g) => g.label),
    series: r.series.map((s, i) => ({ key: s.key, label: s.label, tone: tones[i]!, values: r.groups.map((g) => g.values[i] ?? null), shape: w.kind === 'line' ? 'line' : 'bar' })),
    unit: chartUnitOf(unitOfSeries(r.series[0]!, currency)),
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
  if (w.kind === 'line' || isMonthDim(w.group) || w.group === 'budget_year') return 240 + more;
  return Math.max(160, Math.min(460, 60 + r.groups.length * (isStacked(w) ? 34 : 14 + 14 * r.series.length))) + more;
}
