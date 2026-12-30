/**
 * « Jalons qui glissent » (D-1053, UC-16, UC-19) : la date prévue de chaque jalon et de la fin du planning, d'une référence enregistrée à l'autre, puis
 * aujourd'hui. Lecture seule, par les méthodes existantes des références.
 */
import { formatDateFr, toIsoDate } from '../../../../core/domain/dates';
import { trendRows, type TrendRow } from '../../../../core/whatif/trend';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { Chart } from '../../../components/chart/Chart';
import type { ChartModel, ChartTone } from '../../../components/chart/model';
import { HowComputed } from '../../../components/MoreHelp';
import { plural } from '../../../components/text';
import { Button, Modal, Spinner } from '../../../components/ui';
import type { ProjectContext } from '../../types';
import { loadPlanReferences, type PlanReference } from './use-plan-reference';

export const PLAN_TREND = 'Jalons qui glissent';
export const PLAN_TREND_OPEN = 'Jalons qui glissent…';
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

/** « + 12 j », « − 3 j », « tenu ». */
export const slipText = (days: number): string => (days === 0 ? 'tenu' : `${days > 0 ? '+' : '−'} ${Math.abs(days).toLocaleString('fr-FR')} j`);

export function trendModel(rows: readonly TrendRow[], columns: readonly string[]): ChartModel {
  return {
    title: 'Glissement des jalons, en jours',
    categoryHeader: 'Référence',
    categoryNoun: ['référence', 'références'],
    categories: [...columns],
    series: rows.slice(0, LINES.length).map((r, i) => ({ key: r.key, label: r.label, shape: 'line', values: r.slips, ...LINES[i]! })),
    unit: { kind: 'count', label: 'jours', one: 'jour' },
    legendLines: 2,
  };
}

export function PlanTrendDialog({ ctx, onOpen, onClose }: { ctx: ProjectContext; onOpen: (id: string) => void; onClose: () => void }) {
  const projectId = ctx.project.id;
  const read = useQuery(
    async () => {
      const references = ((await loadPlanReferences(projectId)) ?? []).slice(0, REFERENCES_MAX).reverse();
      const comparisons = await Promise.all(references.map((r) => call('baselines.compare', { projectId, baselineId: r.id })));
      return { references, comparisons };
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
        <p>Aucune référence enregistrée. Enregistrez une référence du planning à chaque point d’étape (bouton « … », « Enregistrer une référence ») : la courbe se dessine de l’une à l’autre.</p>
      ) : (
        <Trend rows={trendRows(ctx.method.definition, read.data.comparisons, ctx.items)} references={read.data.references} onOpen={onOpen} />
      )}
    </Modal>
  );
}

function Trend({ rows, references, onOpen }: { rows: readonly TrendRow[]; references: readonly PlanReference[]; onOpen: (id: string) => void }) {
  if (rows.length === 0) return <p>Aucun jalon daté dans ce planning.</p>;
  const columns = [...references.map((r) => `N° ${r.number}, ${formatDateFr(toIsoDate(new Date(r.capturedAt)))}`), 'Aujourd’hui'];
  const late = rows.filter((r) => r.key !== 'end' && (r.slips.at(-1) ?? 0) > 0).length;
  return (
    <>
      <p data-testid="trend-answer">
        {late === 0 ? 'Aucun jalon n’a reculé' : <strong>{plural(late, 'jalon a reculé', 'jalons ont reculé')}</strong>} depuis la première date connue.
        {rows.length > LINES.length ? ` La courbe montre la fin du planning et les ${LINES.length - 1} jalons qui ont le plus bougé.` : ''}
      </p>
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
                  {r.itemId ? (
                    <button type="button" className="link-button" onClick={() => onOpen(r.itemId!)}>
                      {r.label}
                    </button>
                  ) : (
                    r.label
                  )}
                </th>
                {r.dates.map((d, i) => (
                  <td key={i}>{d ? formatDateFr(d) : '—'}</td>
                ))}
                <td>{r.slips.at(-1) === null ? 'sans date' : slipText(r.slips.at(-1)!)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <HowComputed>{HOW}</HowComputed>
    </>
  );
}
