/**
 * Jalons qui glissent (D-1053, UC-16, UC-19) : la date prévue de chaque jalon, et la fin du planning, à chaque référence enregistrée puis aujourd'hui. Les dates
 * d'une référence viennent de la comparaison existante (`baselines.compare`, `referenceSpans`). Sans référence : `trend-history.ts` (D-1394). Noyau pur.
 */
import type { BaselineComparison, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { dayNumber } from '../domain/dates';
import { isMilestoneType } from '../domain/link-timing';
import { stateCategory } from '../domain/method-model';
import { referenceSpans } from '../domain/reference-spans';
import { plannedFinish } from '../domain/wbs-rollup';
import { planningSpan } from '../domain/workday-spans';

export interface TrendRow {
  key: string;
  /** Élément à ouvrir ; absent : fin du planning, ou jalon d'étape. */
  itemId?: string;
  label: string;
  /** Une date par colonne : les références de la plus ancienne à la plus récente, puis aujourd'hui. */
  dates: (string | null)[];
  /** Jours de glissement depuis la première date connue, par colonne ; négatif : avancé. */
  slips: (number | null)[];
}

export const TREND_END = 'Fin du planning';
export const TREND_END_KEY = 'end';

const lastSlip = (r: TrendRow): number => Math.abs(r.slips.findLast((s) => s !== null) ?? 0);
/** Ceux qui ont le plus bougé d'abord. */
export const byTrend = (a: TrendRow, b: TrendRow): number => lastSlip(b) - lastSlip(a) || a.label.localeCompare(b.label, 'fr', { numeric: true });

export function trendRows(def: MethodDefinition, comparisons: readonly Pick<BaselineComparison, 'added' | 'plan' | 'milestones' | 'milestonesCaptured'>[], items: readonly Item[]): TrendRow[] {
  const counted = items.filter((i) => !i.deletedAt && stateCategory(def, i.typeKey, i.state) !== 'cancelled');
  const columns: ((id: string) => string | null)[] = comparisons.map((cmp) => {
    const spans = referenceSpans(cmp, items);
    return (id) => {
      const s = spans.get(id);
      return s && s !== 'absent' ? s.end : null;
    };
  });
  const now = new Map(counted.map((i) => [i.id, planningSpan(def, i)?.end ?? null]));
  columns.push((id) => now.get(id) ?? null);
  const row = (key: string, label: string, dates: (string | null)[], itemId?: string): TrendRow[] => {
    const first = dates.find((d) => d !== null);
    if (!first) return [];
    return [{ key, label, dates, slips: dates.map((d) => (d === null ? null : dayNumber(d) - dayNumber(first))), ...(itemId ? { itemId } : {}) }];
  };
  // La fin de chaque référence vient d'elle seule (D-1235) : découper, annuler ou supprimer aujourd'hui ne la change pas.
  const ends = [...comparisons.map((cmp) => cmp.plan.finish), plannedFinish(def, items)];
  const phases = new Map<string, { label: string; current: string | null }>();
  for (const cmp of comparisons) for (const m of cmp.milestones) phases.set(m.phaseKey, { label: m.label, current: m.current });
  const marks = [
    ...counted.filter((i) => isMilestoneType(def, i.typeKey)).flatMap((i) => row(i.id, `${i.ref} ${i.title}`, columns.map((at) => at(i.id)), i.id)),
    ...[...phases].flatMap(([key, p]) => {
      const was = comparisons.map((cmp) => {
        const m = cmp.milestones.find((x) => x.phaseKey === key);
        return m ? m.baseline : cmp.milestonesCaptured ? p.current : null;
      });
      return row(`phase:${key}`, p.label, [...was, p.current]);
    }),
  ].sort(byTrend);
  return [...row(TREND_END_KEY, TREND_END, ends), ...marks];
}
