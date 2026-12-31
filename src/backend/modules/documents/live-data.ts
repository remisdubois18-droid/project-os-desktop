/**
 * Listes et graphiques du projet placés dans une page (D-717, D-718) : leurs données du moment, lues par le dispatcher, donc avec les droits
 * de la personne qui regarde ou enregistre. Des données qui ne se lisent pas ne bloquent rien : le motif est rendu à leur place.
 */
import type { ApiParams, ApiResult } from '../../../core/contracts/api';
import type { LiveData, LiveResult, LiveSource } from '../../../core/contracts/api/documents-live';
import { LIVE_LIMITS } from '../../../core/contracts/api/documents-live';
import { dimLabel, placeLabel, type ProjectChart, type ProjectChartsRun } from '../../../core/contracts/api/portfolio-reports';
import { PosError } from '../../../core/contracts/errors';
import type { MethodDefinition } from '../../../core/contracts/method';
import { toIsoDate } from '../../../core/domain/dates';
import { plural } from '../../../core/domain/text';
import { widgetTables } from '../../../core/documents/report-print';
import type { LiveWrite } from '../../../core/documents/wordml-native';
import { liveColumns, shownLiveColumns } from '../../../core/documents/live-list';
import { cleanLive } from '../../../core/documents/wordml-live';
import { groupTones, isAcross, isStacked, seriesText, seriesTones, unitOfSeries } from '../../../core/portfolio/chart-look';
import { filterLabel, widgetNotes } from '../../../core/portfolio/reporting';
import type { ModuleContext } from '../types';
import { projectDefinition, readViewTable, viewOf } from './view-data';

type Read = Omit<LiveData, 'asOf'>;
type ListSource = Extract<LiveSource, { kind: 'list' }>;

/** Heure locale, à la minute. */
const minuteOf = (d: Date): string => `${toIsoDate(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

async function readList(ctx: ModuleContext, projectId: string, def: MethodDefinition, s: ListSource): Promise<Read> {
  const view = viewOf(def, s.view);
  const table = await readViewTable(ctx, projectId, def, view, { query: s.query, hideClosed: s.open, sort: liveColumns(def, view).includes(s.sort.key) ? s.sort : { key: 'ref', dir: 1 }, columns: shownLiveColumns(def, view, s.columns) }, { exact: false });
  const rows = table.rows.slice(0, s.lines).map((r) => r.cells.slice(0, LIVE_LIMITS.columns));
  const left = table.rows.length - rows.length;
  const notes = [
    ...(s.query ? [`Seulement les lignes qui contiennent « ${s.query} ».`] : []),
    ...(s.open ? ['Sans les éléments terminés ou annulés.'] : []),
    ...(left > 0 ? [`${plural(left, 'autre ligne', 'autres lignes')} dans Project OS.`] : []),
  ];
  return { title: s.title || view.label, notes, body: rows.length ? { kind: 'table', columns: table.columns.slice(0, LIVE_LIMITS.columns).map((c) => c.label), rows } : { kind: 'empty', text: 'Aucune ligne pour l’instant.' } };
}

function readChart(w: ProjectChart, run: ProjectChartsRun, at: number): Read {
  const r = run.widgets[at]!;
  const { unit, text } = unitOfSeries(r.series[0]!, run.currency);
  const notes = [...w.filters.map((f) => `${dimLabel(f.dim, r.fields)} : ${f.keys.map((k) => filterLabel(run, f.dim, k)).join(', ')}.`), ...widgetNotes(r)];
  const head = { title: r.title, notes };
  if (w.kind === 'number') return { ...head, body: { kind: 'number', text: seriesText(r.totals[0], r.series[0]!, run.currency) } };
  if (r.groups.length === 0) return { ...head, body: { kind: 'empty', text: 'Rien à montrer pour l’instant.' } };
  if (w.kind === 'table') {
    const { columns, rows } = widgetTables(w, r, run.currency)[0]!;
    return { ...head, body: { kind: 'table', columns, rows } };
  }
  const tones = seriesTones(r);
  const byGroup = groupTones(w, r);
  return {
    ...head,
    body: {
      kind: 'chart',
      chart: {
        form: w.kind === 'line' ? 'line' : 'bar',
        across: isAcross(w),
        stacked: isStacked(w),
        // Nom gardé avec le graphique : celui que la relecture de la page retrouve.
        header: placeLabel(w.group!, w),
        names: r.groups.map((g) => g.label),
        series: r.series.map((s, i) => ({ label: s.label, tone: tones[i]!, values: r.groups.map((g) => g.values[i] ?? null) })),
        ...(byGroup ? { tones: byGroup } : {}),
        unit,
        currency: text,
      },
    },
  };
}

const problemOf = (e: unknown): { problem: string } => ({ problem: PosError.is(e) ? e.message : 'Ces données du projet n’ont pas pu être lues.' });

/** Une réponse par demande, dans leur ordre. */
export async function readLive(ctx: ModuleContext, projectId: string, sources: readonly LiveSource[]): Promise<LiveResult[]> {
  if (sources.length === 0) return [];
  const now = new Date();
  const asOf = minuteOf(now);
  const done = (r: Read): LiveResult => ({ data: cleanLive({ ...r, asOf }) });
  const charts = sources.flatMap((s) => (s.kind === 'chart' ? [s.chart] : []));
  /** Une fiche illisible fausserait les nombres sans que rien le montre : comme la liste, le graphique est alors refusé. */
  const readCharts = async () => {
    ctx.requireSession().items.requireWhole(projectId);
    return ctx.app.call('portfolio.projectCharts', { projectId, today: toIsoDate(now), charts });
  };
  const [def, run] = await Promise.all([
    sources.some((s) => s.kind === 'list') ? (async () => projectDefinition(await ctx.app.call('projects.get', { id: projectId })))().catch(problemOf) : null,
    charts.length ? readCharts().catch(problemOf) : null,
  ]);
  const out: LiveResult[] = [];
  for (const s of sources) {
    try {
      if (s.kind === 'chart') out.push('problem' in run! ? run : done(readChart(s.chart, run!, charts.indexOf(s.chart))));
      else out.push('problem' in def! ? def : done(await readList(ctx, projectId, def!, s)));
    } catch (e) {
      out.push(problemOf(e));
    }
  }
  return out;
}

export const liveData = (ctx: ModuleContext, p: ApiParams<'documents.liveData'>): Promise<ApiResult<'documents.liveData'>> => readLive(ctx, p.projectId, p.sources);

/** Données lues d'avance pour écrire une page : l'écriture elle-même se fait d'un trait, sans attente. */
export async function liveWrite(ctx: ModuleContext, projectId: string, sources: readonly LiveSource[]): Promise<LiveWrite> {
  const unique = new Map(sources.map((s) => [JSON.stringify(s), s]));
  if (unique.size > LIVE_LIMITS.blocks) throw new PosError('VALIDATION', `Une page tient à jour au plus ${LIVE_LIMITS.blocks} listes et graphiques. Retirez-en ; rien n’a été enregistré.`);
  const read = await readLive(ctx, projectId, [...unique.values()]);
  const byKey = new Map([...unique.keys()].map((key, i) => [key, read[i]!]));
  return { projectId, newId: () => globalThis.crypto.randomUUID().slice(0, 8), data: (s) => byKey.get(JSON.stringify(s)) ?? { problem: 'Ces données du projet n’ont pas été lues.' } };
}
