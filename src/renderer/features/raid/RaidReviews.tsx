/**
 * Section « Revues des risques » de l'onglet RAID (BAO-11, étape 2) : revues en retard, à faire et à planifier, criticité
 * résiduelle (règle du registre), calendrier des rappels avec sa mention. « Marquer revu » n'existe que sur un
 * projet modifiable : une seule écriture `items.update`.
 */
import type { SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { useState } from 'react';
import type { Item } from '../../../core/contracts/entities';
import { formatDateFr } from '../../../core/domain/dates';
import { markReviewedFields, residualText, suggestNextReview, type RiskReviewRow, type RiskReviews } from '../../../core/raid';
import type { LateUnit } from '../../../core/domain/late-days';
import { useLateUnit } from '../../components/late-days';
import { MoreRow, useSliced } from '../../components/slice-row';
import { plural } from '../../components/text';
import { Button, ErrorBanner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { markReviewed } from './raid-data';

/** `unit` : comment la personne compte ses retards (D-620). */
export function reviewStatusText(r: RiskReviewRow, unit: LateUnit): string {
  if (r.status === 'unplanned') return 'À planifier';
  const n = r.work ? plural(r.work.count, 'jour de travail', 'jours de travail') : plural(Math.abs(r.days ?? 0), 'jour', 'jours');
  if (r.status === 'late' && unit === 'calendar') return `En retard (${plural(Math.abs(r.days ?? 0), 'jour', 'jours')})`;
  if (r.status === 'late') return r.work && r.work.count === 0 ? 'En retard' : `En retard (${n})`;
  if (r.status === 'due') return r.days === 0 ? 'À faire aujourd’hui' : `À faire (${r.work ? `dans ${plural(r.work.after, 'jour de travail', 'jours de travail')}` : `dans ${n}`})`;
  return 'Prévue';
}

function calendarText(r: RiskReviewRow, unit: LateUnit): string | null {
  if (!r.calendar || (r.status === 'late' && unit === 'calendar')) return null;
  return r.calendar === 'person' && r.assignee ? `jours de travail de ${r.assignee}` : 'jours de travail de l’équipe';
}

export function ReviewForm({ row, item, today, onDone }: { row: RiskReviewRow; item: Item; today: string; onDone: () => void }) {
  const [next, setNext] = useState(suggestNextReview(today, row.config) ?? '');
  const [error, setError] = useState<{ message: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const r = markReviewedFields(row.config, today, next);
    if (!r.ok) return setError({ message: r.message });
    setBusy(true);
    try {
      await markReviewed(item, r.fields);
      onDone();
    } catch (e) {
      setError(e as { message: string });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="raid-review-form" data-raid="revue-form">
      <label htmlFor={`raid-next-${row.id}`}>Prochaine revue de {row.ref}</label>{' '}
      <input id={`raid-next-${row.id}`} type="date" value={next} min={today} onChange={(e) => setNext(e.target.value)} />{' '}
      <Button variant="primary" disabled={busy} onClick={() => void submit()}>
        Confirmer la revue
      </Button>{' '}
      <Button onClick={onDone}>Annuler</Button>
      {row.config.lastReviewField && <p className="small muted">La dernière revue sera datée d’aujourd’hui ({formatDateFr(today)}).</p>}
      <ErrorBanner error={error} title="Revue non enregistrée." />
    </div>
  );
}

/** Ce que compare chaque titre (D-1544). Revue : en retard, à faire, prévue, puis à planifier. */
const STATUS_ORDER: readonly RiskReviewRow['status'][] = ['late', 'due', 'later', 'unplanned'];
const SORTS: SortColumns<RiskReviewRow> = {
  ref: { value: (r) => r.ref },
  title: { value: (r) => r.title },
  owner: { value: (r) => r.assignee },
  last: { value: (r) => r.last },
  next: { value: (r) => r.next },
  status: { value: (r) => [STATUS_ORDER.indexOf(r.status), r.days ?? 0] },
  residual: { value: (r) => (r.residual.status === 'rated' ? r.residual.score : null), first: -1 },
};

export function RaidReviews({ ctx, reviews, today, writable }: { ctx: ProjectContext; reviews: RiskReviews; today: string; writable: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const unit = useLateUnit();
  const sort = useTableSort(`risk-reviews ${ctx.project.id}`, reviews.rows, SORTS);
  const rows = useSliced()(sort.rows);
  const residual = reviews.rows.some((r) => r.residual.status !== 'not-configured');
  return (
    <div className="raid-reviews" data-raid="revues">
      <h3>Revues des risques</h3>
      <p className="small" data-raid="revues-nombres">
        En retard : {reviews.counts.late} · À faire : {reviews.counts.due} · À planifier : {reviews.counts.unplanned}
      </p>
      {reviews.calendarNote && <p className="small muted">{reviews.calendarNote}</p>}
      {reviews.rows.length === 0 ? (
        <p className="muted small">Aucun risque ouvert dont la revue est réglée.</p>
      ) : (
        <div className="table-wrap">
          <table aria-label="Revues des risques" className="table raid-table">
            <thead>
              <tr>
                <SortTh by={sort} id="ref">Réf.</SortTh>
                <SortTh by={sort} id="title">Titre</SortTh>
                <SortTh by={sort} id="owner">Responsable</SortTh>
                <SortTh by={sort} id="last">Dernière revue</SortTh>
                <SortTh by={sort} id="next">Prochaine revue</SortTh>
                <SortTh by={sort} id="status">Revue</SortTh>
                {residual && <SortTh by={sort} id="residual">Après traitement</SortTh>}
                {writable && <th scope="col">Action</th>}
              </tr>
            </thead>
            <tbody>
              {rows.shown.map((r) => {
                const item = open === r.id ? ctx.items.find((i) => i.id === r.id) : undefined;
                const cal = calendarText(r, unit);
                return (
                  <tr key={r.id} data-review-ref={r.ref} data-review-status={r.status}>
                    <td className="ref">
                      <button type="button" className="link-button" onClick={() => ctx.openItem(r.id)}>
                        {r.ref}
                      </button>
                    </td>
                    <td>{r.title}</td>
                    <td>{r.assignee ?? <span className="muted">—</span>}</td>
                    <td>{r.last ? formatDateFr(r.last) : <span className="muted">—</span>}</td>
                    <td>{r.next ? formatDateFr(r.next) : <span className="muted">—</span>}</td>
                    <td>
                      <span className={r.status === 'late' ? 'badge badge-late' : r.status === 'due' ? 'raid-soon' : undefined}>{reviewStatusText(r, unit)}</span>
                      {cal && <span className="small muted"> ({cal})</span>}
                    </td>
                    {residual && <td>{residualText(r.residual) || <span className="muted">—</span>}</td>}
                    {writable && (
                      <td>
                        {open === r.id && item ? (
                          <ReviewForm row={r} item={item} today={today} onDone={() => setOpen(null)} />
                        ) : (
                          <Button size="sm" onClick={() => setOpen(r.id)}>
                            Marquer revu
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
              <MoreRow slice={rows} what="risques" span={6 + (residual ? 1 : 0) + (writable ? 1 : 0)} />
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
