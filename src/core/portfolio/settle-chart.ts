/** Un graphique composé garde toujours un réglage possible : à l'écran après chaque choix, et pour un encart proposé par l'IA. */
import { chartChoices, REPORT_MEASURE_DEFS, REPORT_SHARED_DIMS, type ProjectChart, type ReportDim, type ReportSource } from '../contracts/report-widget';
import { isMonthDim } from './reporting';

/** Remet le cadre d'aplomb après un choix : ce qui ne va plus avec la sorte de lignes ou la présentation est remplacé, jamais refusé. */
export function settle<W extends ProjectChart>(next: W, before: ReportSource = next.source, project = false): W {
  // Le projet lui-même ne donne que des nombres : choisir des barres ramène aux éléments, choisir le projet ramène à un nombre.
  const swap = !chartChoices(next.source, project).kinds.includes(next.kind);
  const w = !swap ? next : next.source === before ? { ...next, source: 'items' as const } : { ...next, kind: 'number' as const };
  const { dims, measures: allowed } = chartChoices(w.source, project);
  let measures = w.measures.filter((m) => allowed.includes(m));
  if (measures.length === 0) measures = [allowed[0]!];
  let group = w.kind === 'number' ? null : w.group && dims.includes(w.group) ? w.group : dims[0]!;
  if (w.kind === 'line' && !isMonthDim(group)) group = dims.includes('due_month') ? 'due_month' : 'created_month';
  if (w.kind === 'number') measures = measures.slice(0, 1);
  if (w.kind !== 'table') measures = measures.filter((m) => REPORT_MEASURE_DEFS[m].unit === REPORT_MEASURE_DEFS[measures[0]!].unit);
  const split = w.kind !== 'number' && w.split && dims.includes(w.split) && w.split !== group ? w.split : null;
  if (split) measures = measures.slice(0, 1);
  return { ...w, measures: measures.slice(0, 4), group, split, filters: w.filters.filter((f) => dims.includes(f.dim) && (w.source === before || (REPORT_SHARED_DIMS as readonly ReportDim[]).includes(f.dim))) };
}
