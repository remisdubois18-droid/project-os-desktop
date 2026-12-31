/** Aspect d'un graphique de rapport : une seule règle pour l'écran et pour une page Word (D-577, D-718). Fonctions pures. */
import { fieldOfMeasure, isMonthDim, REPORT_MEASURE_DEFS, type FixedMeasure, type OwnUnit, type ProjectChart, type ReportSeries, type ReportUnit, type ReportWidgetResult } from '../contracts/api/portfolio-reports';
import type { ChartTone, ChartUnit } from '../documents/chart-svg';
import { formatAmount, formatMoney } from '../finance/format';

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

/** Un détail additionne des parts : elles se mettent bout à bout, sauf une part en pour cent ou une moyenne. */
export const isStacked = (w: ProjectChart): boolean => w.kind === 'bar' && w.split !== null && w.measures[0] !== 'done_share' && fieldOfMeasure(w.measures[0]!)?.total !== 'avg';
/** Barres couchées, sauf le long des mois et des années. */
export const isAcross = (w: ProjectChart): boolean => w.kind === 'bar' && !isMonthDim(w.group) && w.group !== 'budget_year';

/** `currency` : la devise d'un montant, ou l'unité d'un nombre de la méthode. */
export function unitText(value: number | null | undefined, unit: ReportUnit, currency: string): string {
  if (value === null || value === undefined) return '—';
  if (unit === 'amount') return `${formatMoney(value)} ${currency}`;
  if (unit === 'percent') return `${Math.round(value)} %`;
  if (unit === 'other') return `${formatAmount(value)} ${currency}`.trim();
  return unit === 'days' ? `${formatAmount(value)} j` : formatAmount(value);
}

/** Unité d'une série et son texte : ceux de la méthode (D-1388), sinon ceux de la mesure et la devise du rapport. */
export const unitOfSeries = (s: Pick<ReportSeries, 'measure' | 'own'>, currency: string): OwnUnit => s.own ?? { unit: REPORT_MEASURE_DEFS[s.measure as FixedMeasure].unit, text: currency };
export const seriesText = (value: number | null | undefined, s: Pick<ReportSeries, 'measure' | 'own'>, currency: string): string => ((u) => unitText(value, u.unit, u.text))(unitOfSeries(s, currency));
/** Unité d'un graphique neutre, à l'écran comme dans une page Word. */
export const chartUnitOf = ({ unit, text }: OwnUnit): ChartUnit => (unit === 'amount' ? { kind: 'amount', currency: text } : unit === 'percent' ? { kind: 'percent' } : { kind: 'count', label: unit === 'days' ? 'j' : unit === 'other' ? text : '' });
