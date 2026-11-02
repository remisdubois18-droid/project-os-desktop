/**
 * Historique du projet : qui a changé quoi, quand (socle UC-37). Dépendances entrantes (EC-14) : un lien créé ou
 * supprimé dans un autre projet vers un élément de celui-ci apparaît aussi ici, en lecture seule, lu depuis
 * l'événement unique du projet aval (`includeIncomingLinks`). Extrémité de remplacement (L5-4) : quand la cible
 * d'un lien est hors de la copie détenue, l'événement porte sa charge résolue à la lecture (`data.toEnd` —
 * référence, titre, état, jamais de projet cible), affichée sans navigation vers l'objet.
 *
 * TL2 (lecture seulement, aucun événement écrit) : la case « Commentaires uniquement » et le bouton « Afficher plus ». Un compte qui
 * lit tout le projet filtre dans la requête (`kinds`, avant la borne) et lit plus loin dans le passé (`beforeSeq`) ; tout autre
 * compte (lecture partielle) filtre localement ce qui est déjà chargé, sans relecture plus ancienne, et l'écran ne dit jamais
 * « aucun événement plus ancien ». Copie : ni la case ni le bouton (la liste du point a sa propre pagination).
 *
 * Copie partielle (`project.copy`, L5-3b) : sources distinguées — « Historique disponible sur ce poste » pour
 * `history.list` local, note permanente sur le périmètre, puis « Récupérer auprès du point » (`remote-history`).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { call, callFor, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { decisionFor } from '../../components/permissions';
import { Button, EmptyState, ErrorBanner } from '../../components/ui';
import type { HistoryEvent } from '../../../core/contracts/entities';
import { HISTORY_PAGE, endState, historyMode, mergeOlder, oldestSeq } from '../../../core/domain/history-page';
import type { ProjectContext } from '../types';
import { COPY_HISTORY_NOTE, isCopy } from './copy-text';
import { isDerogation } from './history-text';
import { HistoryEventsTable, RemoteHistory } from './remote-history';
import { createDeletedItemsLoader, withDeleted } from './deleted-items';
import {
  HISTORY_COMMENTS_ONLY,
  HISTORY_END,
  HISTORY_LOCAL_NOTE,
  HISTORY_MORE,
  HISTORY_NO_COMMENT,
  HISTORY_NO_COMMENT_LOCAL,
  HISTORY_UNREADABLE,
  eventsAdded,
  eventsShown,
} from './views/kanban-menu-messages';

// Déplacé dans `history-text` (partagé avec la table des événements du point) ; ré-exporté pour les appelants.
export { linkEventDetail } from './history-text';

export function ProjectHistory({ ctx }: { ctx: ProjectContext }) {
  const copy = isCopy(ctx.project);
  const projectId = ctx.project.id;
  const [onlyDerogations, setOnlyDerogations] = useState(false);
  const [commentsOnly, setCommentsOnly] = useState(false);
  // Droit lu sans trace (jamais un appel pour voir) : seul un compte qui lit tout le projet filtre côté service et lit plus loin ;
  // un compte à qui la lecture est refusée n'appelle rien (aucun refus inscrit au Journal).
  const readReach = async () => {
    if (copy) return null;
    const [history, items] = await Promise.all([decisionFor('history.list', projectId), decisionFor('items.get', projectId)]);
    const reach = history.permission === 'yes' && items.permission === 'yes' ? ('yes' as const) : history.permission === 'no' ? ('no' as const) : ('partial' as const);
    return { reach, account: history.account };
  };
  const reach = useQuery(async () => (await readReach())?.reach ?? null, [projectId, copy], (notices) => notices.some((n) => n.entityKind.startsWith('access')));
  const mode = historyMode({ copy, permission: reach.data ?? null });
  const serverFilter = commentsOnly && mode === 'server';
  const history = useQuery(
    async () => {
      const decided = await readReach();
      if (decided?.reach === 'no') return [];
      return callFor(decided?.account, 'history.list', { projectId, limit: HISTORY_PAGE, includeIncomingLinks: true, ...(serverFilter ? { kinds: ['comment'] } : {}) });
    },
    [projectId, serverFilter],
  );
  // Pages plus anciennes : ajoutées à la première, remises à zéro quand la première est relue ou que le filtre change.
  const [older, setOlder] = useState<{ events: HistoryEvent[]; lastCount: number } | null>(null);
  useEffect(() => setOlder(null), [history.data]);
  const [busy, setBusy] = useState(false);
  const [moreError, setMoreError] = useState<ApiError | null>(null);
  const [live, setLive] = useState('');
  const announceShown = useRef(false);
  const focusRow = useRef<number | null>(null);
  const root = useRef<HTMLDivElement>(null);

  const projects = useQuery(() => call('projects.list', {}), []);
  const projectName = new Map((projects.data ?? []).map((p) => [p.id, p.name]));
  // Éléments supprimés (A5B) : lus à part de l'historique (une panne ici ne touche pas l'historique), une fois par projet, relus
  // quand la liste des éléments change ; seulement pour qui lit tout le projet (jamais une copie, aucun refus inscrit).
  const loader = useMemo(createDeletedItemsLoader, []);
  useEffect(() => () => loader.cancel(), [loader]);
  const deleted = useQuery(() => loader.load(ctx.project), [ctx.project.id, ctx.items], () => false);
  const byId = new Map(withDeleted(ctx.items, deleted.data ?? [], ctx.project.id).map((i) => [i.id, i]));

  const loaded = mergeOlder(history.data ?? [], older?.events ?? []);
  const events = loaded.filter((ev) => (!onlyDerogations || isDerogation(ev)) && (!commentsOnly || ev.entityKind === 'comment'));
  const state = endState(mode, older ? older.lastCount : (history.data?.length ?? 0));
  const canMore = mode === 'server' && state === 'more';

  // Annonce du nombre affiché quand la case change (une fois la lecture revenue).
  useEffect(() => {
    if (!announceShown.current || history.loading) return;
    announceShown.current = false;
    setLive(eventsShown(events.length));
  });
  // Le focus passe au premier événement ajouté quand le bouton a disparu avec la dernière page ; il reste sur le bouton sinon.
  useEffect(() => {
    const at = focusRow.current;
    if (at === null) return;
    focusRow.current = null;
    const button = root.current?.querySelector<HTMLElement>('[data-testid="history-more"]');
    if (button) return;
    const row = root.current?.querySelectorAll<HTMLElement>('tbody tr')[at];
    if (row) {
      row.tabIndex = -1;
      row.focus();
    }
  });

  const loadMore = async () => {
    const before = oldestSeq(loaded);
    if (before === null || busy) return;
    setBusy(true);
    setMoreError(null);
    try {
      const page = await call('history.list', { projectId, limit: HISTORY_PAGE, includeIncomingLinks: true, beforeSeq: before, ...(serverFilter ? { kinds: ['comment'] } : {}) });
      const shownBefore = events.length;
      const merged = mergeOlder(older?.events ?? [], page);
      const added = mergeOlder(loaded, page).length - loaded.length;
      focusRow.current = shownBefore;
      setOlder({ events: merged, lastCount: page.length });
      setLive(eventsAdded(added));
    } catch (e) {
      setMoreError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  const emptyText = commentsOnly ? (mode === 'server' ? HISTORY_NO_COMMENT : HISTORY_NO_COMMENT_LOCAL) : null;

  return (
    <div className="project-history" ref={root}>
      <ErrorBanner error={history.error ?? moreError} />
      {copy && (
        <p className="banner banner-info small" role="note" data-testid="copy-history-note">
          {COPY_HISTORY_NOTE}
        </p>
      )}
      {copy && <h2>Historique disponible sur ce poste</h2>}
      <div className="view-toolbar">
        <label className="checkbox">
          <input
            type="checkbox"
            checked={onlyDerogations}
            onChange={(e) => {
              setOnlyDerogations(e.target.checked);
              if (e.target.checked) setCommentsOnly(false);
            }}
          />
          Exceptions justifiées uniquement
        </label>
        {mode !== 'none' && (
          <label className="checkbox">
            <input
              type="checkbox"
              checked={commentsOnly}
              onChange={(e) => {
                announceShown.current = true;
                setCommentsOnly(e.target.checked);
                if (e.target.checked) setOnlyDerogations(false);
              }}
            />
            {HISTORY_COMMENTS_ONLY}
          </label>
        )}
      </div>
      {commentsOnly && mode === 'local' && (
        <p className="small muted" data-testid="history-local-note">
          {HISTORY_LOCAL_NOTE}
        </p>
      )}
      {reach.data === 'no' && (
        <p className="small muted" data-testid="history-unreadable">
          {HISTORY_UNREADABLE}
        </p>
      )}
      {history.data && history.data.length === 0 && !commentsOnly && reach.data !== 'no' && <EmptyState title={copy ? 'Aucun événement visible dans votre périmètre.' : 'Aucun événement'} />}
      {commentsOnly && history.data && events.length === 0 && emptyText && <EmptyState title={emptyText} />}
      <HistoryEventsTable events={events} method={ctx.method} byId={byId} projectName={projectName} projectId={ctx.project.id} openItem={ctx.openItem} />
      {canMore && (
        <Button size="sm" data-testid="history-more" disabled={busy} onClick={() => void loadMore()}>
          {HISTORY_MORE}
        </Button>
      )}
      {mode === 'server' && state === 'end' && (commentsOnly || older !== null) && (
        <p className="small muted" data-testid="history-end">
          {HISTORY_END}
        </p>
      )}
      <p className="sr-only" role="status" aria-live="polite" data-testid="history-live">
        {live}
      </p>
      {copy && <RemoteHistory projectId={ctx.project.id} method={ctx.method} byId={byId} projectName={projectName} openItem={ctx.openItem} />}
    </div>
  );
}
