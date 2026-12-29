/** Charge sous le Gantt (D-1052, UC-18) : la charge de l'onglet « Charge », une ligne par personne, sans les périodes vides. Noyau pur. */
import type { WorkloadSummary } from '../contracts/api/finance';
import { periodOf } from '../finance/workload';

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

export function loadRows(w: WorkloadSummary): LoadRow[] {
  const kind = w.period;
  if (!w.configured || kind === null) return [];
  return w.resources.flatMap((r): LoadRow[] => {
    const cells = r.cells.flatMap((c): LoadCell[] => {
      if (c.load <= 0) return [];
      const p = periodOf(kind, kind === 'week' ? c.period : `${c.period}-01`);
      return [{ period: c.period, start: p.start, end: p.end, label: p.label, load: c.load, capacity: r.resource === null ? null : (c.capacity ?? r.capacity), overload: c.overload }];
    });
    return cells.length > 0 ? [{ resource: r.resource, label: r.label, cells: cells.sort((a, b) => a.start.localeCompare(b.start)) }] : [];
  });
}
