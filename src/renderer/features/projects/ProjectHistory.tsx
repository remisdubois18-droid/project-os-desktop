/**
 * Historique du projet : qui a changé quoi, quand (socle UC-37). Dépendances entrantes (EC-14) : un lien créé ou
 * supprimé dans un autre projet vers un élément de celui-ci apparaît aussi ici, en lecture seule, lu depuis
 * l'événement unique du projet aval (`includeIncomingLinks`).
 */
import { useState } from 'react';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, EmptyState, ErrorBanner, formatDateTime } from '../../components/ui';
import type { HistoryEvent } from '../../../core/contracts/entities';
import type { ProjectContext } from '../types';
import { actionLabel, describeProjectEvent, isDerogation } from './history-text';

export function ProjectHistory({ ctx }: { ctx: ProjectContext }) {
  const history = useQuery(() => call('history.list', { projectId: ctx.project.id, limit: 300, includeIncomingLinks: true }), [ctx.project.id]);
  const projects = useQuery(() => call('projects.list', {}), []);
  const projectName = new Map((projects.data ?? []).map((p) => [p.id, p.name]));
  const isIncoming = (ev: HistoryEvent) => ev.entityKind === 'link' && ev.projectId !== ctx.project.id;
  /** Ligne d'une dépendance entrante : élément de ce projet dont dépend un élément d'un autre projet. */
  const incoming = (ev: HistoryEvent) => {
    const data = (ev.data ?? {}) as { toId?: string };
    const target = data.toId ? byId.get(data.toId) : undefined;
    const from = ev.projectId ? projectName.get(ev.projectId) : undefined;
    const what = target ? `${target.ref} « ${target.title} »` : 'un élément de ce projet';
    const where = from ? `du projet « ${from} »` : 'd’un autre projet';
    return {
      targetId: target?.id ?? null,
      subject: 'Dépendance entrante',
      detail: ev.action === 'deleted' ? `Un élément ${where} ne dépend plus de ${what}` : `Un élément ${where} dépend désormais de ${what}`,
    };
  };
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
            if (isIncoming(ev)) {
              const d = incoming(ev);
              return (
                <tr key={ev.id} className="row-incoming-link">
                  <td className="nowrap">{formatDateTime(ev.at)}</td>
                  <td>{ev.actorName}</td>
                  <td>
                    {d.targetId ? (
                      <button type="button" className="link-button" onClick={() => ctx.openItem(d.targetId!)}>
                        {d.subject}
                      </button>
                    ) : (
                      d.subject
                    )}
                  </td>
                  <td>{actionLabel(ev)}</td>
                  <td>{d.detail}</td>
                </tr>
              );
            }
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
                <td>{isDerogation(ev) ? 'dérogation' : actionLabel(ev)}</td>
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
