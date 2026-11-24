/**
 * Valeurs d'un rapport pour les communications (BAO-7, UC-15, UC-29 en partie) : météo dite en mots, « fait depuis le dernier
 * point » et écarts. Noyau pur : les écarts reprennent des valeurs **déjà calculées** par le produit (comparaison à la
 * référence `baselines.compare`, totaux du budget `finance.budget` lus au jour du point) : aucun calcul nouveau, seulement la
 * mise en phrases. Les éléments que le lecteur ne lit pas sont retirés avant (`readable`).
 */
import type { ProgressReportSummary, ReportBudgetTotals, ReportContextValues, ReportSnapshotItem } from '../contracts/api/reports';
import type { BaselineComparison } from '../contracts/entities';
import { formatDateFr } from '../domain/dates';
import { formatAmount } from '../finance/format';
import { sinceLastReport, type ReportScope } from './since';
import { weatherText } from './weather';

export const NO_GAP = 'Aucun écart relevé.';

const days = (n: number | undefined) => (n === undefined ? '' : ` (${n > 0 ? '+' : ''}${n} jour${Math.abs(n) > 1 ? 's' : ''})`);
const day = (v: unknown) => (typeof v === 'string' && v ? formatDateFr(v) || v : null);
/** « du 01/12/2026 au 11/12/2026 », « posée au 20/12/2026 » (aucune date à la référence), « retirée (le 01/12/2026 à la référence) ». */
const span = (before: unknown, after: unknown): string => {
  const b = day(before);
  const a = day(after);
  if (b && a) return `du ${b} au ${a}`;
  if (a) return `posée au ${a} (aucune date à la référence)`;
  if (b) return `retirée (le ${b} à la référence)`;
  return 'sans date';
};

/** Écarts de dates à la référence, pour les seuls éléments lus ; jalons de phase compris. */
export function baselineGapLines(c: Pick<BaselineComparison, 'baseline' | 'changed' | 'milestones'>, readable: ReadonlySet<string>): string[] {
  const ref = `référence n° ${c.baseline.number}`;
  const lines: string[] = [];
  for (const m of c.milestones) lines.push(`Jalon « ${m.label} » : ${span(m.baseline, m.current)}${days(m.days)}, ${ref}`);
  for (const ch of c.changed) {
    if (!readable.has(ch.id)) continue;
    for (const x of ch.changes) {
      if (x.field !== 'due' && x.field !== 'start') continue;
      lines.push(`${x.label} : ${ch.ref} — ${ch.title.replace(/\s+/g, ' ').trim()}, ${span(x.baseline, x.current)}${days(x.days)}, ${ref}`);
    }
  }
  return lines;
}

/**
 * Totaux du budget lus au jour du point (aucun calcul nouveau). `authorPartial` (COORD-FUITES-D268, relance 4, m6) : l'auteur du
 * point ne lisait pas tout le projet — ses totaux sont ceux des lignes qu'il lisait, et la ligne le dit (sans rien nommer).
 */
export function budgetGapLine(b: ReportBudgetTotals, reportDate: string, authorPartial = false): string {
  const cur = b.currency ? ` ${b.currency}` : '';
  return `Budget au ${formatDateFr(reportDate)}${authorPartial ? ' (lignes que lisait l’auteur du point)' : ''} : prévu ${formatAmount(b.planned)}${cur}, engagé ${formatAmount(b.committed)}${cur}, réalisé ${formatAmount(b.actual)}${cur}`;
}

export interface ReportValuesInput {
  report: ProgressReportSummary;
  /** Cliché du point, déjà réduit aux éléments que le lecteur lit. */
  snapshot: readonly ReportSnapshotItem[];
  /** Portée lue par le créateur du point (`null` : tout le projet). */
  scope?: ReportScope;
  /** Point précédent (cliché réduit de même, portée de son créateur), ou `null` pour le premier point. */
  previous: { reportDate: string; snapshot: readonly ReportSnapshotItem[]; scope?: ReportScope } | null;
  /** Portée que le lecteur lit maintenant (`null` : tout le projet). */
  readerScope?: ReportScope;
  /** Lignes d'écarts déjà mises en phrases ; `null` : aucune section d'écarts lue (variable absente). */
  gaps: string[] | null;
}

export function reportContextValues(input: ReportValuesInput): ReportContextValues {
  const since = sinceLastReport(input.previous, input.snapshot, { current: input.scope ?? null, reader: input.readerScope ?? null });
  const note = input.report.weatherNote.trim();
  return {
    weather: `${weatherText(input.report.weather)} (point du ${formatDateFr(input.report.reportDate)})`,
    weatherNote: note === '' ? null : note,
    since: since.lines,
    sinceEmpty: since.empty,
    gaps: input.gaps,
  };
}
