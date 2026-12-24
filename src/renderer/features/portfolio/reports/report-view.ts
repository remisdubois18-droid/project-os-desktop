/** Passage d'un résultat de rapport au modèle neutre des graphiques, et mise en forme des valeurs (D-577). Fonctions pures. */
import { REPORT_DIM_LABELS, REPORT_MEASURE_DEFS, type ReportMeasure, type ReportWidget, type ReportWidgetResult } from '../../../../core/contracts/api/portfolio-reports';
import { formatAmount, formatMoney } from '../../../../core/finance/format';
import type { ChartModel, ChartTone } from '../../../components/chart/model';

export function valueLabel(value: number | null | undefined, measure: ReportMeasure, currency: string): string {
  if (value === null || value === undefined) return '—';
  switch (REPORT_MEASURE_DEFS[measure].unit) {
    case 'amount':
      return `${formatMoney(value)} ${currency}`;
    case 'percent':
      return `${Math.round(value)} %`;
    case 'days':
      return `${formatAmount(value)} j`;
    case 'count':
      return formatAmount(value);
  }
}

const SERIES_TONES: readonly ChartTone[] = ['planned', 'committed', 'actual', 'envelope', 'progress'];
/** Un blocage est rouge et un retard jaune partout ; les autres séries prennent les couleurs à la suite. */
const MEANING: Readonly<Record<string, ChartTone>> = { blocked: 'blocked', late: 'late', planned: 'planned', committed: 'committed', actual: 'actual' };

export function chartModel(w: ReportWidget, r: ReportWidgetResult, currency: string, narrow = !w.wide): ChartModel {
  const unit = REPORT_MEASURE_DEFS[w.measures[0]!].unit;
  const taken = new Set(r.series.flatMap((s) => MEANING[s.key] ?? []));
  const free = SERIES_TONES.filter((t) => !taken.has(t));
  const label = REPORT_DIM_LABELS[w.group!];
  return {
    title: r.title,
    categoryHeader: label,
    categoryNoun: ['valeur', 'valeurs'],
    categories: r.groups.map((g) => g.label),
    series: r.series.map((s, i) => ({ key: s.key, label: s.label, tone: MEANING[s.key] ?? free.shift() ?? SERIES_TONES[i % SERIES_TONES.length]!, values: r.groups.map((g) => g.values[i] ?? null), shape: w.kind === 'line' ? 'line' : 'bar' })),
    unit: unit === 'amount' ? { kind: 'amount', currency } : unit === 'percent' ? { kind: 'percent' } : { kind: 'count', label: unit === 'days' ? 'j' : '' },
    ...(w.kind === 'bar' && w.group !== 'due_month' && w.group !== 'created_month' ? { horizontal: true } : {}),
    ...(stacked(w) ? { stacked: true } : {}),
    legendLines: legendLines(r, narrow),
    // Un seul rangement par situation : chaque barre garde sa couleur, rouge pour bloqué et jaune pour en retard.
    ...(r.series.length === 1 && w.group === 'situation' ? { categoryTones: r.groups.map((g) => MEANING[g.key] ?? 'planned') } : {}),
  };
}

/** Un détail additionne des parts : elles se mettent bout à bout, sauf une part en pour cent. */
const stacked = (w: ReportWidget): boolean => w.kind === 'bar' && w.split !== null && REPORT_MEASURE_DEFS[w.measures[0]!].unit !== 'percent';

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

export function chartHeight(w: ReportWidget, r: ReportWidgetResult, narrow = !w.wide): number {
  const more = (legendLines(r, narrow) - 1) * 24;
  if (w.kind === 'line' || w.group === 'due_month' || w.group === 'created_month') return 240 + more;
  return Math.max(160, Math.min(460, 60 + r.groups.length * (stacked(w) ? 34 : 14 + 14 * r.series.length))) + more;
}
