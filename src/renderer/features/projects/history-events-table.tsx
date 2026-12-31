/** Table des événements d'historique d'un projet (colonnes et mise en texte communes). */
import type { HistoryEvent, Item, MethodVersionRecord } from '../../../core/contracts/entities';
import { findType } from '../../../core/domain/method-model';
import { formatDateTime } from '../../components/ui';
import { historySeries } from './history-groups';
import { SeriesDetail, seriesDate, seriesText } from './item-history-list';
import { PastTextButtons } from './PastTextButtons';
import { actionLabel, describeProjectEvent, isDerogation, linkEventDetail, withFlowNames } from './history-text';

/** Détail qui ne répète pas l'action : « créé » deux fois sur la même ligne n'apprend rien (D-1294). */
const beyond = (action: string, detail: string): string => (detail.trim().toLocaleLowerCase('fr') === action.trim().toLocaleLowerCase('fr') ? '' : detail);

/** `openItem` absent : les sujets restent du texte, jamais de navigation forcée. */
export function HistoryEventsTable({
  events,
  method,
  byId,
  projectName,
  projectId,
  openItem,
  canTake,
}: {
  events: HistoryEvent[];
  method: MethodVersionRecord;
  byId: ReadonlyMap<string, Item>;
  projectName: ReadonlyMap<string, string>;
  projectId: string;
  openItem?: ((id: string) => void) | undefined;
  /** Un texte de cet élément peut-il être repris (D-1362) ? Absent : jamais. */
  canTake?: ((item: Item) => boolean) | undefined;
}) {
  const detailOf = withFlowNames(events, (e) => describeProjectEvent(e, method, byId).detail);
  const takeBack = (ev: HistoryEvent) => {
    const item = byId.get(ev.entityId);
    return item && canTake?.(item) ? <PastTextButtons ev={ev} type={findType(method.definition, item.typeKey)} /> : null;
  };
  const isIncoming = (ev: HistoryEvent) => ev.entityKind === 'link' && ev.projectId !== projectId;
  return (
    <div className="table-wrap">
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
        {historySeries(events).map((series) => {
          const ev = series.shown;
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
                <td>{beyond(actionLabel(ev), d.detail)}</td>
              </tr>
            );
          }
          const d = describeProjectEvent(ev, method, byId);
          return (
            <tr key={series.events.at(-1)!.id} className={isDerogation(ev) ? 'row-derogation' : undefined}>
              <td className="nowrap">{seriesDate(series)}</td>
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
              <td>
                {beyond(actionLabel(ev), seriesText(series, detailOf))}
                {takeBack(ev)}
                <SeriesDetail series={series} describe={detailOf} actions={takeBack} />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
    </div>
  );
}

