/** Suites de toutes les réunions du projet (D-566) : ce qui a été décidé ou confié en réunion, et où cela en est. */
import { useState } from 'react';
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

export function FollowUps({ ctx, today, onOpenMeeting }: { ctx: ProjectContext; today: string; onOpenMeeting: (id: string) => void }) {
  const q = useQuery(() => call('meetings.followUps', { projectId: ctx.project.id }), [ctx.project.id], concernsProject(ctx.project.id));
  const [all, setAll] = useState(false);
  if (q.failed) return <ErrorBanner error={q.error} />;
  if (!q.data) return <Spinner />;
  if (q.data.length === 0) {
    return (
      <EmptyState title="Aucune suite pour l’instant">Les actions, les décisions et les éléments nés en réunion se retrouvent ici, avec leur responsable et leur échéance.</EmptyState>
    );
  }
  const open = q.data.filter(isOpenFollowUp).length;
  const shown = sortFollowUps(q.data).filter((f) => all || isOpenFollowUp(f));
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
              <th scope="col">Suite</th>
              <th scope="col">Responsable</th>
              <th scope="col">Échéance</th>
              <th scope="col">Statut</th>
              <th scope="col">Réunion</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((f) => (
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
