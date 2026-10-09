/**
 * Historique d'une copie partielle récupéré auprès du point de synchronisation (lot L5 ; arbitrage
 * REP-20261009-2200-K-U-VUE-PARTIELLE, historique du point) : `sync.remoteHistory` n'est pas encore une
 * méthode déclarée du contrat — l'appel passe par le pont sans typage et toute réponse est relue
 * défensivement. Contrat prévu : `{ source: 'point', fetchedAt, events }` ou `{ source: 'unavailable',
 * reason }` ; méthode inconnue ou refusée → « Historique non disponible : <raison lisible> ». Le résultat
 * est affiché sans être stocké (rien n'est persisté sur ce poste).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { HistoryEvent, Item, MethodVersionRecord } from '../../../core/contracts/entities';
import { ApiError, bridge, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, Spinner, formatDateTime } from '../../components/ui';
import { callIfAllowed } from '../../components/permissions';
import { neutralDateTime } from './copy-text';
import { actionLabel, describeProjectEvent, isDerogation, linkEventDetail } from './history-text';

/** Réponse relue de `sync.remoteHistory` (contrat prévu, encore facultatif côté module sync). */
export type RemoteHistoryReply = { source: 'point'; fetchedAt: string; events: HistoryEvent[] } | { source: 'unavailable'; reason: string };

/** État du panneau « Récupérer auprès du point ». */
export type RemoteHistoryState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; result: RemoteHistoryReply }
  | { status: 'failed'; reason: string };

/** Relit une réponse inconnue du pont : jamais un événement inventé, jamais d'exception sur une forme inattendue. */
export function parseRemoteHistoryReply(data: unknown): RemoteHistoryReply {
  const d = data as { source?: unknown; fetchedAt?: unknown; events?: unknown; reason?: unknown } | null | undefined;
  if (d && d.source === 'point' && Array.isArray(d.events)) {
    return { source: 'point', fetchedAt: typeof d.fetchedAt === 'string' ? d.fetchedAt : '', events: d.events as HistoryEvent[] };
  }
  if (d && d.source === 'unavailable') {
    const reason = typeof d.reason === 'string' && d.reason.trim() ? d.reason.trim() : 'le point n’a pas rendu d’historique';
    return { source: 'unavailable', reason };
  }
  return { source: 'unavailable', reason: 'réponse inattendue du point' };
}

/** Raison lisible d'un échec d'appel : méthode inconnue dite simplement, sinon le message du noyau. */
export function remoteHistoryReason(err: unknown): string {
  const e = toApiError(err);
  if (e.code === 'UNSUPPORTED') return 'cette version de l’application ne la propose pas encore';
  return e.message;
}

/** Texte de succès : « Historique complet autorisé, récupéré du point le <date> » (date omise si absente). */
export function remoteHistorySuccessText(fetchedAt: string): string {
  const when = neutralDateTime(fetchedAt);
  return when ? `Historique complet autorisé, récupéré du point le ${when}.` : 'Historique complet autorisé, récupéré du point.';
}

/**
 * Appel non typé `sync.remoteHistory({ projectId, entityId? })` : la méthode peut ne pas exister dans le
 * contrat (autre chantier) ; le pont répond alors `UNSUPPORTED`, remonté en `ApiError`.
 */
export async function fetchRemoteHistory(params: { projectId: string; entityId?: string }): Promise<RemoteHistoryReply> {
  const args = params.entityId ? { projectId: params.projectId, entityId: params.entityId } : { projectId: params.projectId };
  const r = await bridge().invoke('sync.remoteHistory', args);
  if (!r.ok) throw new ApiError(r.error.code, r.error.message, r.error.details);
  return parseRemoteHistoryReply(r.data);
}

/**
 * Table des événements d'historique (locale au projet ou réponse du point) : mêmes colonnes et même mise en
 * texte dans les deux cas. `openItem` absent : les sujets restent du texte, jamais de navigation forcée.
 */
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
              <td>{isDerogation(ev) ? 'dérogation' : actionLabel(ev)}</td>
              <td>{d.detail}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Rendu de l'état du panneau (pur, testable) : bouton, attente, échec lisible, ou liste rendue du point. */
export function RemoteHistoryStatus({
  state,
  onFetch,
  method,
  byId,
  projectName,
  projectId,
  openItem,
}: {
  state: RemoteHistoryState;
  onFetch: () => void;
  method: MethodVersionRecord;
  byId: ReadonlyMap<string, Item>;
  projectName: ReadonlyMap<string, string>;
  projectId: string;
  openItem?: ((id: string) => void) | undefined;
}) {
  const succeeded = state.status === 'done' && state.result.source === 'point';
  return (
    <section className="remote-history" aria-label="Historique complet auprès du point" data-testid="remote-history">
      {state.status === 'loading' && <Spinner label="Récupération auprès du point…" />}
      {state.status !== 'loading' && !succeeded && (
        <Button size="sm" variant="secondary" onClick={onFetch}>
          Récupérer auprès du point
        </Button>
      )}
      {state.status === 'failed' && (
        <p className="banner banner-warning" role="status" data-testid="remote-history-failed">
          Historique non disponible : {state.reason}
        </p>
      )}
      {state.status === 'done' && state.result.source === 'unavailable' && (
        <p className="banner banner-warning" role="status" data-testid="remote-history-unavailable">
          Historique non disponible : {state.result.reason}
        </p>
      )}
      {state.status === 'done' && state.result.source === 'point' && (
        <>
          <p className="banner banner-info" role="status" data-testid="remote-history-point">
            {remoteHistorySuccessText(state.result.fetchedAt)}
          </p>
          {state.result.events.length === 0 ? (
            <p className="muted small">Aucun événement rendu par le point.</p>
          ) : (
            <HistoryEventsTable events={state.result.events} method={method} byId={byId} projectName={projectName} projectId={projectId} openItem={openItem} />
          )}
        </>
      )}
    </section>
  );
}

/**
 * Panneau « Récupérer auprès du point » de l'historique d'une copie (projet ou élément) : appel automatique
 * à l'ouverture si un point est configuré (`sync.status`, lu seulement si le droit est acquis — lecture sans
 * trace), sinon le bouton seul. `entityId` : historique d'un élément précis.
 */
export function RemoteHistory({
  projectId,
  entityId,
  method,
  byId,
  projectName,
  openItem,
}: {
  projectId: string;
  entityId?: string | undefined;
  method: MethodVersionRecord;
  byId: ReadonlyMap<string, Item>;
  projectName?: ReadonlyMap<string, string> | undefined;
  openItem?: ((id: string) => void) | undefined;
}) {
  // `sync.status` a une portée espace (`anyScope`) : lecture du droit sans trace, sans paramètre de projet.
  const syncStatus = useQuery(() => callIfAllowed('sync.status', undefined), [projectId]);
  const [state, setState] = useState<RemoteHistoryState>({ status: 'idle' });
  const asked = useRef(false);
  const fetchRemote = useCallback(() => {
    setState({ status: 'loading' });
    fetchRemoteHistory(entityId ? { projectId, entityId } : { projectId }).then(
      (result) => setState({ status: 'done', result }),
      (e) => setState({ status: 'failed', reason: remoteHistoryReason(e) }),
    );
  }, [projectId, entityId]);
  // Appel automatique à l'ouverture, une seule fois, quand un point est configuré ; sinon le bouton seul reste.
  useEffect(() => {
    if (asked.current || !syncStatus.data?.point) return;
    asked.current = true;
    fetchRemote();
  }, [syncStatus.data, fetchRemote]);

  return <RemoteHistoryStatus state={state} onFetch={fetchRemote} method={method} byId={byId} projectName={projectName ?? new Map()} projectId={projectId} openItem={openItem} />;
}
