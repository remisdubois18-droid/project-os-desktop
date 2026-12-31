/**
 * « Jalons qui glissent » (D-1053, UC-16, UC-19) : la date prévue de chaque jalon et de la fin du planning, d'une référence enregistrée à l'autre, puis
 * aujourd'hui. Sans référence, ou pour un jalon qu'aucune ne connaît, les dates sont relues dans l'historique (D-1394). Lecture seule, par les méthodes
 * existantes des références et de l'historique.
 */
import { formatDateFr, toIsoDate } from '../../../../core/domain/dates';
import { TREND_END_KEY, trendRows, type TrendRow } from '../../../../core/whatif/trend';
import { dateTrails, trailColumns, trailItems, unknownToReferences, withTrails, type DateTrail } from '../../../../core/whatif/trend-history';
import { call } from '../../../api/client';
import { loadEvents } from '../../../api/history-events';
import { useQuery } from '../../../api/hooks';
import { Chart } from '../../../components/chart/Chart';
import type { ChartModel, ChartTone } from '../../../components/chart/model';
import { HowComputed } from '../../../components/MoreHelp';
import { plural } from '../../../components/text';
import { Button, Modal, Spinner } from '../../../components/ui';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';
import { loadPlanReferences, type PlanReference } from './use-plan-reference';

export const PLAN_TREND = 'Jalons qui glissent';
/** Au plus autant de références lues, les plus récentes. */
const REFERENCES_MAX = 12;
/** Une courbe de plus ne se lirait plus : les autres jalons restent dans le tableau. */
const LINES: { tone: ChartTone; dashed: boolean }[] = [
  { tone: 'actual', dashed: false },
  { tone: 'progress', dashed: false },
  { tone: 'late', dashed: false },
  { tone: 'blocked', dashed: true },
  { tone: 'committed', dashed: true },
];
const HOW =
  'Chaque colonne est une référence du planning, à la date où elle a été enregistrée ; la dernière est le planning d’aujourd’hui. Une courbe qui monte est un jalon qui recule, une courbe qui descend un jalon qui avance, une courbe plate un jalon tenu. ' +
  'Le glissement se compte en jours du calendrier depuis la première date connue du jalon. La fin du planning d’une référence reste celle qu’elle avait alors, même si des éléments ont été découpés, annulés ou supprimés depuis. Un jalon annulé ou supprimé n’est plus listé, et une étape dont la date n’a jamais changé n’est pas listée.';

const HOW_HISTORY =
  'La première date est la plus ancienne que l’historique connaisse : celle du jour où le jalon a reçu sa date. Dans un projet copié ou importé, l’historique d’un jalon commence à la copie ou à l’import. ' +
  'Un jour compte pour sa dernière date : un changement annulé le jour même ne compte pas. Un report est un jour où la date a reculé. Changer la version de la méthode n’est pas un report. Le glissement se compte en jours du calendrier.';

/** « + 12 j », « − 3 j », « tenu ». */
export const slipText = (days: number): string => (days === 0 ? 'tenu' : `${days > 0 ? '+' : '−'} ${Math.abs(days).toLocaleString('fr-FR')} j`);

export function trendModel(rows: readonly TrendRow[], columns: readonly string[], by: 'reference' | 'day' = 'reference'): ChartModel {
  return {
    title: 'Glissement des jalons, en jours',
    ...(by === 'day' ? { categoryHeader: 'Jour', categoryNoun: ['jour', 'jours'] } : { categoryHeader: 'Référence', /* « Aujourd’hui » est une colonne, pas une référence. */ categoryNoun: ['date', 'dates'] }),
    categories: [...columns],
    series: rows.slice(0, LINES.length).map((r, i) => ({ key: r.key, label: r.label, shape: 'line', values: r.slips, ...LINES[i]! })),
    unit: { kind: 'count', label: 'jours', one: 'jour' },
    whole: true,
    legendLines: 2,
  };
}

export function PlanTrendDialog({ ctx, onOpen, onClose }: { ctx: ProjectContext; onOpen: (id: string) => void; onClose: () => void }) {
  const projectId = ctx.project.id;
  const def = ctx.method.definition;
  const read = useQuery(
    async () => {
      const references = ((await loadPlanReferences(projectId)) ?? []).slice(0, REFERENCES_MAX).reverse();
      const comparisons = await Promise.all(references.map((r) => call('baselines.compare', { projectId, baselineId: r.id })));
      // L'historique n'est lu que pour les jalons dont aucune référence ne parle : tous, quand il n'y en a pas (D-1394).
      const unknown = new Set(references.length > 0 ? trendRows(def, comparisons, ctx.items).filter(unknownToReferences).map((r) => r.key) : []);
      const wanted = (key: string): boolean => references.length === 0 || unknown.has(key);
      const phases = def.phases.length === 0 || isCopy(ctx.project) ? [] : (await call('phases.overview', { projectId })).phases.filter((p) => p.plannedEnd && wanted(`phase:${p.key}`));
      const [itemEvents, projectEvents] = await Promise.all([
        loadEvents(projectId, 'item', trailItems(def, ctx.items).flatMap((i) => (wanted(i.id) ? [i.id] : []))),
        phases.length > 0 ? loadEvents(projectId, 'project', [projectId]) : [],
      ]);
      return { references, comparisons, trails: (items: ProjectContext['items']) => dateTrails(def, items.filter((i) => wanted(i.id)), itemEvents, phases, projectEvents) };
    },
    [projectId],
    (n) => n.some((x) => x.projectId === projectId),
  );
  return (
    <Modal wide title={PLAN_TREND} onClose={onClose} footer={<Button onClick={onClose}>Fermer</Button>}>
      {read.error ? (
        <p className="field-error">{read.error.message}</p>
      ) : !read.data ? (
        <Spinner />
      ) : read.data.references.length === 0 ? (
        <HistoryTrend trails={read.data.trails(ctx.items)} onOpen={onOpen} />
      ) : (
        <Trend rows={withTrails(trendRows(def, read.data.comparisons, ctx.items), read.data.trails(ctx.items))} references={read.data.references} onOpen={onOpen} />
      )}
    </Modal>
  );
}

const MarkName = ({ row, onOpen }: { row: Pick<TrendRow, 'itemId' | 'label'>; onOpen: (id: string) => void }) =>
  row.itemId ? (
    <button type="button" className="link-button" onClick={() => onOpen(row.itemId!)}>
      {row.label}
    </button>
  ) : (
    row.label
  );

/** Sans référence (D-1394) : la première date connue, le glissement et les reports, d'après l'historique. */
function HistoryTrend({ trails, onOpen }: { trails: readonly DateTrail[]; onOpen: (id: string) => void }) {
  const late = trails.filter((t) => (t.slip ?? 0) > 0).length;
  const moved = trails.filter((t) => t.changedOn !== null);
  const { days, rows } = trailColumns(moved, toIsoDate(new Date()));
  return (
    <>
      {trails.length === 0 ? (
        <p>Aucun jalon daté dans ce planning.</p>
      ) : (
        <p data-testid="trend-answer">
          {late === 0 ? 'Aucun jalon n’a reculé' : <strong>{plural(late, 'jalon a reculé', 'jalons ont reculé')}</strong>} depuis la première date connue.
          {rows.length > LINES.length ? ` La courbe montre les ${LINES.length} jalons qui ont le plus bougé.` : ''}
        </p>
      )}
      <p className="muted small" data-testid="trend-source">
        Aucune référence enregistrée : les dates viennent de l’historique du projet. Pour suivre aussi la fin du planning, enregistrez une référence à chaque point d’étape (bouton « … », « Enregistrer une référence »).
      </p>
      {moved.length > 0 && <Chart name="jalons-glissent" height={260} model={trendModel(rows, [...days.map((d) => formatDateFr(d)), 'Aujourd’hui'], 'day')} />}
      {trails.length > 0 && (
        <div className="table-wrap">
          <table className="table" data-testid="trend-table" aria-label="Date prévue de chaque jalon, d’après l’historique">
            <thead>
              <tr>
                <th scope="col">Jalon</th>
                <th scope="col">Première date</th>
                <th scope="col">Aujourd’hui</th>
                <th scope="col">Glissement</th>
                <th scope="col">Reports</th>
                <th scope="col">Premier changement</th>
              </tr>
            </thead>
            <tbody>
              {trails.map((t) => (
                <tr key={t.key}>
                  <th scope="row">
                    <MarkName row={t} onOpen={onOpen} />
                  </th>
                  <td title={`Connue depuis le ${formatDateFr(t.steps[0]!.day)}`}>{formatDateFr(t.steps[0]!.date)}</td>
                  <td>{t.now ? formatDateFr(t.now) : '—'}</td>
                  <td>{t.slip === null ? 'sans date' : slipText(t.slip)}</td>
                  <td>{t.reports.toLocaleString('fr-FR')}</td>
                  <td>{t.changedOn ? formatDateFr(t.changedOn) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {trails.length > 0 && <HowComputed>{HOW_HISTORY}</HowComputed>}
    </>
  );
}

function Trend({ rows, references, onOpen }: { rows: readonly (TrendRow & { trail?: DateTrail })[]; references: readonly PlanReference[]; onOpen: (id: string) => void }) {
  if (rows.length === 0) return <p>Aucun jalon daté dans ce planning.</p>;
  const columns = [...references.map((r) => `N° ${r.number}, ${formatDateFr(toIsoDate(new Date(r.capturedAt)))}`), 'Aujourd’hui'];
  const late = rows.filter((r) => r.key !== TREND_END_KEY && (r.slips.at(-1) ?? 0) > 0).length;
  const fromHistory = rows.filter((r) => r.trail).length;
  return (
    <>
      <p data-testid="trend-answer">
        {late === 0 ? 'Aucun jalon n’a reculé' : <strong>{plural(late, 'jalon a reculé', 'jalons ont reculé')}</strong>} depuis la première date connue.
        {rows.length > LINES.length ? ` La courbe montre la fin du planning et les ${LINES.length - 1} jalons qui ont le plus bougé.` : ''}
      </p>
      {fromHistory > 0 && (
        <p className="muted small" data-testid="trend-source">
          Les dates viennent des références. {plural(fromHistory, 'jalon n’est', 'jalons ne sont')} dans aucune : {fromHistory === 1 ? 'son' : 'leur'} glissement vient de l’historique du projet.
        </p>
      )}
      <Chart name="jalons-glissent" height={260} model={trendModel(rows, columns)} />
      <div className="table-wrap">
        <table className="table" data-testid="trend-table" aria-label="Date prévue de chaque jalon, par référence">
          <thead>
            <tr>
              <th scope="col">Jalon</th>
              {references.map((r) => (
                <th scope="col" key={r.id} title={r.label}>
                  N° {r.number} <span className="muted small">{r.label}</span>
                </th>
              ))}
              <th scope="col">Aujourd’hui</th>
              <th scope="col">Glissement</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <th scope="row">
                  <MarkName row={r} onOpen={onOpen} />
                </th>
                {r.dates.map((d, i) => (
                  <td key={i}>{d ? formatDateFr(d) : '—'}</td>
                ))}
                <td>
                  {r.slips.at(-1) === null ? 'sans date' : slipText(r.slips.at(-1)!)}
                  {r.trail && (
                    <span className="muted small">
                      {' '}
                      d’après l’historique : d’abord prévu le {formatDateFr(r.trail.steps[0]!.date)}, {plural(r.trail.reports, 'report', 'reports')}, premier changement le {formatDateFr(r.trail.changedOn)}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <HowComputed>{fromHistory > 0 ? `${HOW} ${HOW_HISTORY}` : HOW}</HowComputed>
    </>
  );
}
