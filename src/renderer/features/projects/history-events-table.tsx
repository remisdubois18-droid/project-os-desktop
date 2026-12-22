/** Table des événements d'historique d'un projet (colonnes et mise en texte communes). */
import type { HistoryEvent, Item, MethodVersionRecord } from '../../../core/contracts/entities';
import { formatDateTime } from '../../components/ui';
import { actionLabel, describeProjectEvent, isDerogation, linkEventDetail } from './history-text';

/** `openItem` absent : les sujets restent du texte, jamais de navigation forcée. */
export function HistoryEventsTable({
  events,
  method,
  byId,
  projectName,
  projectId,
  openItem,
}: {
  events: HistoryEvent[];
  method: MethodVersionRecord;
  byId: ReadonlyMap<string, Item>;
  projectName: ReadonlyMap<string, string>;
  projectId: string;
  openItem?: ((id: string) => void) | undefined;
}) {
  const isIncoming = (ev: HistoryEvent) => ev.entityKind === 'link' && ev.projectId !== projectId;
  return (
    <table aria-label="Historique" className="table">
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
          if (ev.entityKind === 'link') {
            // Lien du projet ou dépendance entrante : extrémités résolues (charge servie comprise), jamais le projet cible.
            const d = linkEventDetail(ev, byId, projectName, projectId);
            return (
              <tr key={ev.id} className={isIncoming(ev) ? 'row-incoming-link' : undefined}>
                <td className="nowrap">{formatDateTime(ev.at)}</td>
                <td>{ev.actorName ?? '—'}</td>
                <td>
                  {d.targetId && openItem ? (
                    <button type="button" className="link-button" onClick={() => openItem(d.targetId!)}>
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
          const d = describeProjectEvent(ev, method, byId);
          return (
            <tr key={ev.id} className={isDerogation(ev) ? 'row-derogation' : undefined}>
              <td className="nowrap">{formatDateTime(ev.at)}</td>
              <td>{ev.actorName ?? '—'}</td>
              <td>
                {byId.has(ev.entityId) && openItem ? (
                  <button type="button" className="link-button" onClick={() => openItem(ev.entityId)}>
                    {d.subject}
                  </button>
                ) : (
                  d.subject
                )}
              </td>
              <td>{isDerogation(ev) ? 'exception justifiée' : actionLabel(ev)}</td>
              <td>{d.detail}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

