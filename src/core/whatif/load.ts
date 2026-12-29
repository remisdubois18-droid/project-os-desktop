/**
 * Charge du projet quand des dates changent (D-1052, UC-18) : la charge lue, avec les éléments déplacés répartis de nouveau par la règle de l'onglet
 * « Charge » (`distributeLoadDetailed`, jours de chaque personne). Les autres ne sont pas recomptés. Noyau pur.
 */
import type { WorkloadCell, WorkloadSummary } from '../contracts/api/finance';
import { roundAmount } from '../finance/format';
import { distributeLoadDetailed, isOverload, periodOf, type ResourceDays } from '../finance/workload';

export interface LoadCell {
  period: string;
  start: string;
  end: string;
  label: string;
  load: number;
  capacity: number | null;
  overload: boolean;
}
export interface LoadRow {
  resource: string | null;
  label: string;
  cells: LoadCell[];
}

export function loadRows(w: WorkloadSummary, moved: ReadonlyMap<string, { start: string | null; end: string | null }>, days: ((name: string | null) => Pick<ResourceDays, 'calendar' | 'capacity'>) | null): LoadRow[] {
  const kind = w.period;
  if (!w.configured || kind === null) return [];
  const startOf = (key: string): string => (kind === 'week' ? key : `${key}-01`);
  return w.resources.flatMap((r): LoadRow[] => {
    const load = new Map<string, number>();
    const again = new Map<string, number>();
    const cells = new Map<string, WorkloadCell>(r.cells.map((c) => [c.period, c]));
    for (const c of r.cells) {
      let kept = c.load;
      for (const x of c.contributions) {
        if (!moved.has(x.itemId) || days === null) continue;
        kept -= x.load;
        again.set(x.itemId, (again.get(x.itemId) ?? 0) + x.load);
      }
      load.set(c.period, kept);
    }
    for (const [id, total] of again) {
      const to = moved.get(id)!;
      for (const [period, share] of distributeLoadDetailed(kind, roundAmount(total), to.start, to.end, days!(r.resource).calendar).shares) load.set(period, (load.get(period) ?? 0) + share);
    }
    const out = [...load].flatMap(([period, value]): LoadCell[] => {
      const rounded = roundAmount(value);
      if (rounded <= 0) return [];
      const p = periodOf(kind, startOf(period));
      const known = cells.get(period);
      const capacity = r.capacity === null || r.resource === null ? null : (known ? known.capacity : days?.(r.resource).capacity(r.capacity, kind, p)) ?? r.capacity;
      return [{ period, start: p.start, end: p.end, label: p.label, load: rounded, capacity, overload: isOverload(rounded, capacity) }];
    });
    return out.length > 0 ? [{ resource: r.resource, label: r.label, cells: out.sort((a, b) => a.start.localeCompare(b.start)) }] : [];
  });
}
