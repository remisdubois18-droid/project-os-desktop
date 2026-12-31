/**
 * Historique du projet : qui a changé quoi, quand (socle UC-37). Dépendances entrantes (EC-14) : un lien créé ou
 * supprimé dans un autre projet vers un élément de celui-ci apparaît aussi ici, en lecture seule, lu depuis
 * l'événement unique du projet aval (`includeIncomingLinks`). Extrémité de remplacement (L5-4) : quand la cible
 * d'un lien est hors de la copie détenue, l'événement porte sa charge résolue à la lecture (`data.toEnd` —
 * référence, titre, état, jamais de projet cible), affichée sans navigation vers l'objet.
 *
 * TL2 (lecture seulement, aucun événement écrit) : les cases « Exceptions justifiées uniquement » et « Commentaires uniquement »
 * filtrent dans la requête (`derogations`, `kinds`, avant la borne) ; « Afficher plus » lit plus loin dans le passé (`beforeSeq`).
 * Copie : ni la case des commentaires ni le bouton (la liste du point a sa propre pagination).
 *
 * Copie partielle (`project.copy`, L5-3b) : sources distinguées — « Historique disponible sur ce poste » pour
 * `history.list` local, note permanente sur le périmètre.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, EmptyState, ErrorBanner } from '../../components/ui';
import type { HistoryEvent } from '../../../core/contracts/entities';
import { HISTORY_PAGE, endState, mergeOlder, oldestSeq } from '../../../core/domain/history-page';
import { itemWritable } from '../../../core/domain/project-writable';
import type { ProjectContext } from '../types';
import { COPY_HISTORY_NOTE, isCopy } from './copy-text';
import { isDerogation } from './history-text';
import { historySeries } from './history-groups';
import { HistoryEventsTable } from './history-events-table';
import { createDeletedItemsLoader, withDeleted } from './deleted-items';
import {
  HISTORY_COMMENTS_ONLY,
  HISTORY_END,
  HISTORY_MORE,
  HISTORY_NO_COMMENT,
  eventsAdded,
  eventsShown,
  noDerogation,
} from './views/kanban-menu-messages';

// Déplacé dans `history-text` (partagé avec la table des événements du point) ; ré-exporté pour les appelants.
export { linkEventDetail } from './history-text';

export function ProjectHistory({ ctx }: { ctx: ProjectContext }) {
  const copy = isCopy(ctx.project);
  const projectId = ctx.project.id;
  const [onlyDerogations, setOnlyDerogations] = useState(false);
  const [commentsOnly, setCommentsOnly] = useState(false);
  // Les deux cases filtrent dans la lecture, avant la borne : un événement ancien est trouvé même s'il n'était pas affiché.
  const filter = { ...(commentsOnly ? { kinds: ['comment' as const] } : {}), ...(onlyDerogations ? { derogations: true as const } : {}) };
  const history = useQuery(
    () => call('history.list', { projectId, limit: HISTORY_PAGE, includeIncomingLinks: true, ...filter }),
    [projectId, commentsOnly, onlyDerogations],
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
  // quand la liste des éléments change, jamais dans une copie.
  const loader = useMemo(() => createDeletedItemsLoader(), []);
  useEffect(() => () => loader.cancel(), [loader]);
  const deleted = useQuery(() => loader.load(ctx.project), [ctx.project.id, ctx.items], () => false);
  const byId = new Map(withDeleted(ctx.items, deleted.data ?? [], ctx.project.id).map((i) => [i.id, i]));

  const loaded = mergeOlder(history.data ?? [], older?.events ?? []);
  const events = loaded.filter((ev) => (!onlyDerogations || isDerogation(ev)) && (!commentsOnly || ev.entityKind === 'comment'));
  const state = copy ? null : endState(older ? older.lastCount : (history.data?.length ?? 0));
  const canMore = state === 'more';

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
    // Une ligne peut réunir une série de modifications : la page ajoutée peut prolonger la dernière ligne déjà montrée.
    const rows = root.current?.querySelectorAll<HTMLElement>('tbody tr');
    const row = rows?.[Math.min(at, rows.length - 1)];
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
      const page = await call('history.list', { projectId, limit: HISTORY_PAGE, includeIncomingLinks: true, beforeSeq: before, ...filter });
      const shownBefore = historySeries(events).length;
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
              announceShown.current = true;
              setOnlyDerogations(e.target.checked);
              if (e.target.checked) setCommentsOnly(false);
            }}
          />
          Exceptions justifiées uniquement
        </label>
        {!copy && (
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
      {history.data && history.data.length === 0 && !commentsOnly && !onlyDerogations && <EmptyState title={copy ? 'Aucun événement visible dans votre périmètre.' : 'Aucun événement'} />}
      {commentsOnly && history.data && events.length === 0 && <EmptyState title={HISTORY_NO_COMMENT} />}
      {onlyDerogations && !history.loading && history.data && events.length === 0 && <EmptyState title={noDerogation(copy)} />}
      <HistoryEventsTable events={events} method={ctx.method} byId={byId} projectName={projectName} projectId={ctx.project.id} openItem={ctx.openItem} canTake={(item) => !item.deletedAt && itemWritable(ctx.project, ctx.method.definition, item.typeKey)} />
      {canMore && (
        <Button size="sm" data-testid="history-more" disabled={busy} onClick={() => void loadMore()}>
          {HISTORY_MORE}
        </Button>
      )}
      {state === 'end' && (commentsOnly || onlyDerogations || older !== null) && (
        <p className="small muted" data-testid="history-end">
          {HISTORY_END}
        </p>
      )}
      <p className="sr-only" role="status" aria-live="polite" data-testid="history-live">
        {live}
      </p>
    </div>
  );
}
