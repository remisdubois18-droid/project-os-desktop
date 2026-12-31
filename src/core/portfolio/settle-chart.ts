/** Un graphique composé garde toujours un réglage possible : à l'écran après chaque choix, et pour un encart proposé par l'IA. */
import { axisOf, canKeepFilter, chartChoices, citedFields, fieldNamed, isBudgetMeasure, isFieldDim, isFieldMeasure, isMonthDim, isPersonDim, ranksByMonth, REPORT_SHARED_DIMS, type ProjectChart, type ReportDim, type ReportMeasure, type ReportSource } from '../contracts/report-widget';

/** Remet le cadre d'aplomb après un choix : ce qui ne va plus avec la sorte de lignes ou la présentation est remplacé, jamais refusé. */
export function settle<W extends ProjectChart>(next: W, before: ReportSource = next.source, project = false): W {
  // Le projet lui-même ne donne que des nombres : choisir des barres ramène aux éléments, choisir le projet ramène à un nombre.
  const swap = !chartChoices(next.source, project).kinds.includes(next.kind);
  const w = !swap ? next : next.source === before ? { ...next, source: 'items' as const } : { ...next, kind: 'number' as const };
  const { dims, measures: allowed } = chartChoices(w.source, project);
  // Un champ (D-1388) vaut pour la sorte de lignes où il a été choisi ; le projet lui-même ne se range pas.
  const named = (id: ReportDim | ReportMeasure) => w.source === before && w.source !== 'requests' && fieldNamed(id, w.fields) !== undefined;
  // L'année du budget ne range que des montants du budget (D-1537) : une autre mesure lui fait quitter l'encart.
  const yearly = w.measures.every(isBudgetMeasure);
  const allows = (d: ReportDim) => (d !== 'budget_year' || yearly) && (isFieldDim(d) ? named(d) && dims.length > 0 : (dims as readonly ReportDim[]).includes(d));
  let measures: ReportMeasure[] = w.measures.filter((m) => (isFieldMeasure(m) ? named(m) : allowed.includes(m)));
  if (measures.length === 0) measures = [allowed[0]!];
  const time = () => measures.includes('spent');
  let group = w.kind === 'number' ? null : w.group && allows(w.group) ? w.group : dims[0]!;
  if (w.kind === 'line' && !isMonthDim(group)) group = dims.includes('due_month') ? 'due_month' : 'created_month';
  if (w.kind === 'number') measures = measures.slice(0, 1);
  if (w.kind !== 'table') measures = measures.filter((m) => axisOf(m, w.fields) === axisOf(measures[0]!, w.fields));
  // Le temps passé ne se range pas par personne (D-553) : un rangement qui va prend la place.
  if (time() && isPersonDim(group)) group = dims.find((d) => !isPersonDim(d)) ?? null;
  const split = w.kind !== 'number' && w.split && allows(w.split) && w.split !== group && !(time() && isPersonDim(w.split)) ? w.split : null;
  if (split) measures = measures.slice(0, 1);
  const filters = w.filters.filter((f) => allows(f.dim) && canKeepFilter(f.dim) && (w.source === before || (REPORT_SHARED_DIMS as readonly ReportDim[]).includes(f.dim)));
  const { fields: _all, period, ...rest } = { ...w, measures: measures.slice(0, 4), group, split, filters };
  // Seuls les champs encore cités restent avec l'encart.
  const fields = citedFields({ ...rest, fields: w.fields }).filter((f) => f !== null);
  // La période choisie reste tant que l'encart range par mois.
  return { ...rest, ...(period !== undefined && ranksByMonth(rest) ? { period } : {}), ...(fields.length > 0 ? { fields } : {}) } as W;
}
