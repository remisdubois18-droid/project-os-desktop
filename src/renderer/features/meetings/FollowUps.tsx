/** Suites de toutes les réunions du projet (D-566) : ce qui a été décidé ou confié en réunion, et où cela en est. */
import type { SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { useMemo, useState } from 'react';
import type { MeetingFollowUp } from '../../../core/contracts/api/meetings';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { formatDate } from '../../components/dates';
import { OverdueTag } from '../../components/overdue';
import { plural } from '../../components/text';
import { EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { concernsProject } from './common';
import './agenda.css';

export const isOpenFollowUp = (f: Pick<MeetingFollowUp, 'category'>): boolean => f.category !== 'done' && f.category !== 'cancelled';

/** À faire d'abord : échéance la plus proche en tête, puis sans échéance ; les terminées à la fin. */
export function sortFollowUps(list: readonly MeetingFollowUp[]): MeetingFollowUp[] {
  return [...list].sort((a, b) => Number(isOpenFollowUp(b)) - Number(isOpenFollowUp(a)) || (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.ref.localeCompare(b.ref, 'fr', { numeric: true }));
}

const NO_ROWS: readonly MeetingFollowUp[] = [];
const CATEGORY_ORDER = ['active', 'todo', 'done', 'cancelled'];
/** Ce que compare chaque titre (D-1544). Statut : les suites en cours d'abord, car les types n'ont pas le même déroulé. */
const SORTS: SortColumns<MeetingFollowUp> = {
  ref: { value: (f) => f.ref },
  owner: { value: (f) => f.assignee },
  due: { value: (f) => f.due },
  state: { value: (f) => (f.category === null ? null : [CATEGORY_ORDER.indexOf(f.category), f.stateLabel ?? f.typeLabel]) },
  meeting: { value: (f) => [f.meeting.date ?? '9999-12-31', f.meeting.ref] },
};

export function FollowUps({ ctx, today, onOpenMeeting }: { ctx: ProjectContext; today: string; onOpenMeeting: (id: string) => void }) {
  const q = useQuery(() => call('meetings.followUps', { projectId: ctx.project.id }), [ctx.project.id], concernsProject(ctx.project.id));
  const [all, setAll] = useState(false);
  const shown = useMemo(() => sortFollowUps(q.data ?? NO_ROWS).filter((f) => all || isOpenFollowUp(f)), [q.data, all]);
  const sort = useTableSort(`meeting-follow-ups ${ctx.project.id}`, shown, SORTS);
  if (q.failed) return <ErrorBanner error={q.error} />;
  if (!q.data) return <Spinner />;
  if (q.data.length === 0) {
    return (
      <EmptyState title="Aucune suite pour l’instant">Les actions, les décisions et les éléments nés en réunion se retrouvent ici, avec leur responsable et leur échéance.</EmptyState>
    );
  }
  const open = q.data.filter(isOpenFollowUp).length;
  return (
    <section aria-labelledby="meetings-followups-h" data-testid="meeting-follow-ups">
      <div className="followups-head">
        <h3 id="meetings-followups-h">{plural(open, 'suite en cours', 'suites en cours', 'Toutes les suites sont terminées')}</h3>
        <label className="checkbox">
          <input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} />
          Montrer aussi les suites terminées
        </label>
      </div>
      {shown.length > 0 && (
        <table className="table followups" aria-labelledby="meetings-followups-h">
          <thead>
            <tr>
              <SortTh by={sort} id="ref">Suite</SortTh>
              <SortTh by={sort} id="owner">Responsable</SortTh>
              <SortTh by={sort} id="due">Échéance</SortTh>
              <SortTh by={sort} id="state">Statut</SortTh>
              <SortTh by={sort} id="meeting">Réunion</SortTh>
            </tr>
          </thead>
          <tbody>
            {sort.rows.map((f) => (
              <tr key={f.itemId} data-item-ref={f.ref}>
                <td>
                  <button type="button" className="link-button" onClick={() => ctx.openItem(f.itemId)}>
                    <span className="ref">{f.ref}</span> {f.title}
                  </button>
                </td>
                <td>{f.assignee ?? <span className="muted">À désigner</span>}</td>
                <td>
                  {f.due ? formatDate(f.due) : <span className="muted">Sans échéance</span>} {f.due && f.due < today && isOpenFollowUp(f) && <OverdueTag due={f.due} who={f.assignee} />}
                </td>
                <td>{f.stateLabel ?? f.typeLabel}</td>
                <td>
                  <button type="button" className="link-button" onClick={() => onOpenMeeting(f.meeting.id)} aria-label={`Ouvrir la réunion ${f.meeting.ref}, ${f.meeting.title}`}>
                    {f.meeting.ref}
                    {f.meeting.date ? ` du ${formatDate(f.meeting.date)}` : ''}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
