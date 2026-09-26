/** Historique du projet : qui a changé quoi, quand (socle UC-37). */
import { useState } from 'react';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, EmptyState, ErrorBanner, formatDateTime } from '../../components/ui';
import type { ProjectContext } from '../types';
import { ACTION_LABELS, describeProjectEvent, isDerogation } from './history-text';

export function ProjectHistory({ ctx }: { ctx: ProjectContext }) {
  const history = useQuery(() => call('history.list', { projectId: ctx.project.id, limit: 300 }), [ctx.project.id]);
  const byId = new Map(ctx.items.map((i) => [i.id, i]));
  const [onlyDerogations, setOnlyDerogations] = useState(false);
  const events = (history.data ?? []).filter((ev) => !onlyDerogations || isDerogation(ev));

  return (
    <div className="project-history">
      <ErrorBanner error={history.error} />
      <div className="view-toolbar">
        <label className="checkbox">
          <input type="checkbox" checked={onlyDerogations} onChange={(e) => setOnlyDerogations(e.target.checked)} />
          Dérogations uniquement
        </label>
      </div>
      {history.data && history.data.length === 0 && <EmptyState title="Aucun événement" />}
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Auteur</th>
            <th scope="col">Élément</th>
            <th scope="col">Action</th>
            <th scope="col">Détail</th>
          </tr>
        </thead>
        <tbody>
          {events.map((ev) => {
            const d = describeProjectEvent(ev, ctx.method, byId);
            return (
              <tr key={ev.id} className={isDerogation(ev) ? 'row-derogation' : undefined}>
                <td className="nowrap">{formatDateTime(ev.at)}</td>
                <td>{ev.actorName}</td>
                <td>
                  {byId.has(ev.entityId) ? (
                    <button type="button" className="link-button" onClick={() => ctx.openItem(ev.entityId)}>
                      {d.subject}
                    </button>
                  ) : (
                    d.subject
                  )}
                </td>
                <td>{isDerogation(ev) ? 'dérogation' : ACTION_LABELS[ev.action] ?? ev.action}</td>
                <td>{d.detail}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {history.data && history.data.length >= 300 && (
        <Button size="sm" onClick={history.reload}>
          Actualiser
        </Button>
      )}
    </div>
  );
}
