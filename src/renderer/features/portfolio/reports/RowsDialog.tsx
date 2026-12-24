/** D'où vient une valeur (D-577) : ses lignes, ce qui bloque d'abord ; un clic ouvre la tâche, le projet ou la demande. */
import type { ReportDefinition, ReportReading, ReportRow } from '../../../../core/contracts/api/portfolio-reports';
import { REPORT_MEASURE_DEFS } from '../../../../core/contracts/api/portfolio-reports';
import { formatDateFr } from '../../../../core/domain/dates';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { Sign } from '../../../components/icons';
import { plural } from '../../../components/text';
import { ErrorBanner, Modal, Spinner } from '../../../components/ui';
import { useNavigation } from '../../../shell/navigation';
import { valueLabel } from './report-view';

export interface RowsTarget {
  widgetId: string;
  group?: string | undefined;
  split?: string | undefined;
}

export function RowsDialog({ target, definition, reading, today, onClose }: { target: RowsTarget; definition: ReportDefinition; reading: ReportReading[]; today: string; onClose: () => void }) {
  const nav = useNavigation();
  const q = useQuery(() => call('portfolio.reportRows', { today, definition, reading, ...target }), [today, JSON.stringify([definition, reading, target])]);
  const open = (r: ReportRow) => {
    onClose();
    if (r.source === 'requests') nav.navigate({ kind: 'section', key: 'requests', anchor: r.id });
    else nav.navigate({ kind: 'project', projectId: r.projectId!, ...(r.source === 'items' ? { itemId: r.id } : { tab: 'cockpit' }) });
  };
  const d = q.data;
  const extra = d ? d.measures.map((m, i) => ({ m, i })).filter(({ m }) => m !== 'count' && (d.rows[0]?.source !== 'items' || !['late', 'blocked', 'done_share'].includes(m))) : [];
  const has = (f: (r: ReportRow) => unknown) => d?.rows.some((r) => f(r) !== null) ?? false;
  const cols = { project: has((r) => (r.source === 'items' ? r.project : null)), state: has((r) => r.state), person: has((r) => r.person), due: has((r) => r.due) };
  return (
    <Modal title={d?.title ?? 'Lignes'} onClose={onClose} wide>
      <ErrorBanner error={q.error} />
      {!d ? (
        !q.error && <Spinner />
      ) : d.rows.length === 0 ? (
        <p className="muted">Aucune ligne.</p>
      ) : (
        <>
          <p className="muted small">
            {plural(d.total, 'ligne', 'lignes')}
            {d.total > d.rows.length && `, les ${d.rows.length} premières sont montrées`}
          </p>
          <div className="table-wrap">
            <table className="table report-rows" aria-label={d.title}>
              <thead>
                <tr>
                  <th scope="col">Nom</th>
                  {cols.project && <th scope="col">Projet</th>}
                  {cols.state && <th scope="col">Statut</th>}
                  {cols.person && <th scope="col">Responsable</th>}
                  {cols.due && <th scope="col">Échéance</th>}
                  {extra.map(({ m }) => (
                    <th key={m} scope="col" className="report-num">
                      {REPORT_MEASURE_DEFS[m].label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {d.rows.map((r) => (
                  <tr key={`${r.source}:${r.id}`}>
                    <th scope="row">
                      <button type="button" className="link-button" onClick={() => open(r)}>
                        {r.title}
                      </button>
                      {r.ref && <span className="demand-from">{r.ref}</span>}
                    </th>
                    {cols.project && <td>{r.project}</td>}
                    {cols.state && (
                      <td>
                        {r.blocked ? (
                          <span className="report-blocked">
                            <Sign kind="blocked" /> {r.state ?? 'Bloqué'}
                          </span>
                        ) : (
                          (r.state ?? '—')
                        )}
                      </td>
                    )}
                    {cols.person && <td>{r.person ?? '—'}</td>}
                    {cols.due && <td>{r.due ? <span className={r.late ? 'report-late' : undefined}>{`${formatDateFr(r.due)}${r.late ? ', en retard' : ''}`}</span> : '—'}</td>}
                    {extra.map(({ m, i }) => (
                      <td key={m} className="report-num" data-alerte={(m === 'blocked' || m === 'late') && r.values[i] ? m : undefined}>
                        {valueLabel(r.values[i], m, definition.currency)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Modal>
  );
}
