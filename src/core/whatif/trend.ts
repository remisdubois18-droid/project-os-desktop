/**
 * Jalons qui glissent (D-1053, UC-16, UC-19) : la date prévue de chaque jalon, et la fin du planning, à chaque référence enregistrée puis aujourd'hui. Les dates
 * d'une référence viennent de la comparaison existante (`baselines.compare`, `referenceSpans`). Noyau pur.
 */
import type { BaselineComparison, Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { dayNumber } from '../domain/dates';
import { isMilestoneType } from '../domain/link-timing';
import { stateCategory } from '../domain/method-model';
import { referenceSpans } from '../domain/reference-spans';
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

export function trendRows(def: MethodDefinition, comparisons: readonly Pick<BaselineComparison, 'added' | 'changed' | 'milestones' | 'milestonesCaptured'>[], items: readonly Item[]): TrendRow[] {
  const counted = items.filter((i) => !i.deletedAt && stateCategory(def, i.typeKey, i.state) !== 'cancelled');
  const columns: ((id: string) => string | null)[] = comparisons.map((cmp) => {
    const spans = referenceSpans(def, cmp, items);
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
  // Comme `planEnd` : un parent suit ses sous-éléments, sa propre date ne compte pas.
  const parents = new Set(items.flatMap((i) => (i.parentId ? [i.parentId] : [])));
  const leaves = counted.filter((i) => !parents.has(i.id));
  const ends = columns.map((at) => leaves.reduce<string | null>((m, i) => ((at(i.id) ?? '') > (m ?? '') ? at(i.id) : m), null));
  const phases = new Map<string, { label: string; current: string | null }>();
  for (const cmp of comparisons) for (const m of cmp.milestones) phases.set(m.phaseKey, { label: m.label, current: m.current });
  const last = (r: TrendRow): number => Math.abs(r.slips.findLast((s) => s !== null) ?? 0);
  const marks = [
    ...counted.filter((i) => isMilestoneType(def, i.typeKey)).flatMap((i) => row(i.id, `${i.ref} ${i.title}`, columns.map((at) => at(i.id)), i.id)),
    ...[...phases].flatMap(([key, p]) => {
      const was = comparisons.map((cmp) => {
        const m = cmp.milestones.find((x) => x.phaseKey === key);
        return m ? m.baseline : cmp.milestonesCaptured ? p.current : null;
      });
      return row(`phase:${key}`, p.label, [...was, p.current]);
    }),
  ].sort((a, b) => last(b) - last(a) || a.label.localeCompare(b.label, 'fr', { numeric: true }));
  return [...row('end', TREND_END, ends), ...marks];
}
