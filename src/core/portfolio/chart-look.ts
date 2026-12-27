/** Aspect d'un graphique de rapport : une seule règle pour l'écran et pour une page Word (D-577, D-718). Fonctions pures. */
import { REPORT_MEASURE_DEFS, type ProjectChart, type ReportWidgetResult } from '../contracts/api/portfolio-reports';
import type { ReportUnit } from '../contracts/report-widget';
import type { ChartTone } from '../documents/chart-svg';
import { formatAmount, formatMoney } from '../finance/format';
import { isMonthDim } from './reporting';

const SERIES_TONES: readonly ChartTone[] = ['planned', 'committed', 'actual', 'envelope', 'progress'];
/** Un blocage est rouge et un retard jaune partout ; les autres séries prennent les couleurs à la suite. */
const MEANING: Readonly<Record<string, ChartTone>> = { blocked: 'blocked', late: 'late', planned: 'planned', committed: 'committed', actual: 'actual' };

export function seriesTones(r: Pick<ReportWidgetResult, 'series'>): ChartTone[] {
  const taken = new Set(r.series.flatMap((s) => MEANING[s.key] ?? []));
  const free = SERIES_TONES.filter((t) => !taken.has(t));
  return r.series.map((s, i) => MEANING[s.key] ?? free.shift() ?? SERIES_TONES[i % SERIES_TONES.length]!);
}

/** Un seul rangement par situation : chaque barre garde sa couleur, rouge pour bloqué et jaune pour en retard. */
export const groupTones = (w: Pick<ProjectChart, 'group'>, r: Pick<ReportWidgetResult, 'series' | 'groups'>): ChartTone[] | undefined =>
  r.series.length === 1 && w.group === 'situation' ? r.groups.map((g) => MEANING[g.key] ?? 'planned') : undefined;

/** Un détail additionne des parts : elles se mettent bout à bout, sauf une part en pour cent. */
export const isStacked = (w: ProjectChart): boolean => w.kind === 'bar' && w.split !== null && REPORT_MEASURE_DEFS[w.measures[0]!].unit !== 'percent';
/** Barres couchées, sauf le long des mois. */
export const isAcross = (w: ProjectChart): boolean => w.kind === 'bar' && !isMonthDim(w.group);

export function unitText(value: number | null | undefined, unit: ReportUnit, currency: string): string {
  if (value === null || value === undefined) return '—';
  if (unit === 'amount') return `${formatMoney(value)} ${currency}`;
  if (unit === 'percent') return `${Math.round(value)} %`;
  return unit === 'days' ? `${formatAmount(value)} j` : formatAmount(value);
}
