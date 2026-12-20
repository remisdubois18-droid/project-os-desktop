/**
 * Fenêtre « Rechercher ou demander » (T10, puis S8 de l'audit de simplicité, D-444) : un champ où l'on écrit ce qu'on veut faire
 * ou ce qu'on cherche. En tête, « Aller à » : les gestes et les pages qui répondent, trouvés sans IA (`findGestures`), y compris
 * les rubriques du projet affiché ; puis les éléments trouvés, rangés par famille ; enfin « Demander à l'assistant », qui recopie
 * la question dans l'assistant (rien ne part sans la relire). Deux cases (cartes archivées, corbeille) et un choix d'ordre. Entrée ou un clic ouvre l'élément et ferme la fenêtre ; Échap ferme sans rien faire et rend le focus au déclencheur.
 * Monté une seule fois par `WorkspaceLayout`, **démonté à la fermeture** : rien de ce qui a été cherché n'est conservé, la
 * fenêtre se rouvre vide.
 */
import { useEffect, useId, useMemo, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { Modal } from '../../components/ui';
import { call } from '../../api/client';
import { useNavigation, type Route } from '../../shell/navigation';
import { routeOf } from '../../shell/menu/model';
import { requestAssistantQuestion } from '../../shell/menu/assistant-request';
import { currentProjectNav, subscribeProjectNav } from '../projects/current-project-nav';
import { loadRecentProjectNav } from '../projects/recent-project-nav';
import { asksForGenre, findGestures, type Gesture, type GestureSources } from './gestures';
import { SearchResults } from './SearchResults';
import {
  SEARCH_ARCHIVED_LABEL,
  SEARCH_BUTTON,
  SEARCH_CAPPED,
  SEARCH_REQUESTS_NOTE,
  SEARCH_DRAFT_REFUSAL,
  SEARCH_LOADING,
  SEARCH_MORE,
  SEARCH_NOT_KEPT,
  SEARCH_PLACEHOLDER_HINT,
  SEARCH_SORT_LABEL,
  SEARCH_TITLE,
  SEARCH_INTRO,
  ASK_ASSISTANT,
  ASK_ASSISTANT_NOTE,
  SEARCH_TRASH_LABEL,
  SORT_LABEL,
  noResultText,
  gesturesCountText,
  resultCountText,
} from './search-messages';
import { groupedHits, hasUnsavedDraft, requestOpening, useSearch } from './use-search';
import type { SearchHit } from '../../../core/contracts/api/search';
import { SEARCH_SORTS, type SearchSort } from '../../../core/domain/search-rank';
import './search.css';
import './search-s8.css';

/** Bouton « Rechercher ou demander » de la barre du haut (S8, D-444 ; avant : petit bouton de la barre de gauche). */
export function SearchButton({ onOpen }: { onOpen(): void }) {
  return (
    <button type="button" className="search-open search-open-top" onClick={onOpen} aria-haspopup="dialog" aria-keyshortcuts="Control+K" title="Ctrl + K">
      <span aria-hidden="true" className="search-open-icon">⌕</span> <span className="search-open-label">{SEARCH_BUTTON}</span>
      <kbd className="search-open-kbd" aria-hidden="true">Ctrl K</kbd>
    </button>
  );
}

export function SearchDialog({
  onClose,
  entries = [],
  words,
}: {
  onClose(): void;
  /** Rubriques de l'application présentes (S8). */
  entries?: readonly { key: string; label: string }[];
  /** Mots du projet de l'Aide (TRV-14), passés par le cadre : un module d'interface n'importe pas l'Aide. */
  words?: GestureSources['words'];
}) {
  const { state, controller } = useSearch();
  const { navigate } = useNavigation();
  const listId = useId();
  const headId = `${listId}-head`;
  const [active, setActive] = useState(-1);
  const [refusal, setRefusal] = useState('');
  const hits = groupedHits(state.hits);
  // S8 (D-444) : gestes et pages trouvés sans IA, en tête de la liste ; les éléments viennent ensuite (indices décalés).
  const shownProject = useSyncExternalStore(subscribeProjectNav, currentProjectNav);
  // U3 (TRV-01) : hors d'un projet, les gestes du projet récent (lu une fois à l'ouverture de la fenêtre).
  const [recent, setRecent] = useState<Awaited<ReturnType<typeof loadRecentProjectNav>>>(null);
  const outside = shownProject === null;
  useEffect(() => {
    if (!outside) return;
    let live = true;
    void loadRecentProjectNav().then((nav) => {
      if (live) setRecent(nav);
    });
    return () => {
      live = false;
    };
  }, [outside]);
  const gestures = useMemo(() => findGestures(state.query, { entries, project: shownProject, recent: outside ? recent : null, routeOf, words }), [state.query, entries, shownProject, outside, recent, words]);
  // U3 (GES-03) : « risques », « décision » : les éléments de ce genre passent avant les gestes.
  const hitsFirst = hits.length > 0 && state.answered === state.query && asksForGenre(state.query, hits.filter((h) => h.kind === 'card' || h.kind === 'meeting').map((h) => h.typeLabel));
  // L'ordre change (éléments avant gestes) ou des éléments s'ajoutent devant les gestes : la ligne choisie est oubliée,
  // jamais remplacée en silence par une autre.
  const orderKey = hitsFirst ? hits.length : -1;
  useEffect(() => {
    setActive(-1);
  }, [orderKey]);
  const total = gestures.length + hits.length;
  const activeIndex = Math.min(active, total - 1);
  const question = state.query.trim();
  // « Demander » seulement quand un assistant est branché (connexion activée) : sinon la question n'aurait personne à qui aller.
  const [assistantReady, setAssistantReady] = useState(false);
  useEffect(() => {
    let live = true;
    call('providers.list', {})
      .then((configs) => {
        if (live) setAssistantReady(configs.some((c) => c.enabled && c.capability !== 'transcription'));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  const canAsk = assistantReady && question.length >= 2 && entries.some((e) => e.key === 'assistant-ia');

  const go = (route: Route) => {
    if (hasUnsavedDraft()) {
      setRefusal(SEARCH_DRAFT_REFUSAL);
      return;
    }
    onClose();
    navigate(route);
  };
  const openGesture = (g: Gesture) => {
    // Projet déjà affiché : la rubrique est ouverte sur l'écran (la route peut déjà la nommer, naviguer ne changerait rien).
    const shown = currentProjectNav();
    if (g.route.kind === 'project' && g.route.tab && shown?.projectId === g.route.projectId) {
      if (hasUnsavedDraft()) {
        setRefusal(SEARCH_DRAFT_REFUSAL);
        return;
      }
      onClose();
      shown.openTab(g.route.tab);
      return;
    }
    go(g.route);
  };
  const ask = () => {
    if (hasUnsavedDraft()) {
      setRefusal(SEARCH_DRAFT_REFUSAL);
      return;
    }
    requestAssistantQuestion(question);
    go(routeOf('assistant-ia'));
  };
  const openAt = (index: number) => {
    if (hitsFirst) {
      if (index < hits.length) open(hits[index]!);
      else if (gestures[index - hits.length]) openGesture(gestures[index - hits.length]!);
    } else if (index < gestures.length) openGesture(gestures[index]!);
    else if (hits[index - gestures.length]) open(hits[index - gestures.length]!);
  };

  const open = (hit: SearchHit) => {
    // Un brouillon non enregistré n'est jamais perdu : l'ouverture est refusée avec une phrase.
    if (hasUnsavedDraft()) {
      setRefusal(SEARCH_DRAFT_REFUSAL);
      return;
    }
    // Demande de la réunion ou de la version d'un document (X-S) déposée pour l'onglet du projet ; rien n'est restauré ni désarchivé.
    const route = requestOpening(hit);
    onClose();
    navigate(route);
  };

  const move = (e: KeyboardEvent): boolean => {
    if (e.key === 'ArrowDown' && total > 0) {
      e.preventDefault();
      setActive(Math.min(total - 1, activeIndex + 1));
      return true;
    }
    if (e.key === 'ArrowUp' && total > 0) {
      e.preventDefault();
      setActive(Math.max(0, activeIndex - 1));
      return true;
    }
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (activeIndex >= 0 && activeIndex < total) openAt(activeIndex);
      else controller.submit();
      return true;
    }
    return false;
  };

  const count = state.status === 'ready' && state.total > 0 ? resultCountText(state.total) : '';
  // Des gestes proposés : « aucun résultat » ne contredit pas la liste ; l'annonce les compte.
  const empty =
    state.status === 'ready' && state.total === 0 ? (gestures.length > 0 ? gesturesCountText(gestures.length) : noResultText(state.answered, state.includeArchived, state.includeTrash)) : '';

  return (
    <Modal title={SEARCH_TITLE} onClose={onClose} wide>
      <div className="search-body">
        <label htmlFor={`${listId}-q`} className="search-label">
          {SEARCH_TITLE}
        </label>
        <input
          id={`${listId}-q`}
          data-autofocus
          type="text"
          role="combobox"
          aria-expanded={total > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeIndex >= 0 ? `${listId}-opt-${activeIndex}` : undefined}
          aria-describedby={`${listId}-hint`}
          autoComplete="off"
          spellCheck={false}
          maxLength={200}
          value={state.query}
          onChange={(e) => {
            setRefusal('');
            setActive(-1);
            controller.setQuery(e.target.value);
          }}
          onKeyDown={move}
        />
        <p id={`${listId}-hint`} className="small muted">
          {SEARCH_INTRO} {SEARCH_PLACEHOLDER_HINT} {SEARCH_NOT_KEPT}
        </p>
        <div className="search-options">
          <label className="check">
            <input type="checkbox" checked={state.includeArchived} onChange={(e) => controller.setIncludeArchived(e.target.checked)} /> {SEARCH_ARCHIVED_LABEL}
          </label>
          <label className="check">
            <input type="checkbox" checked={state.includeTrash} onChange={(e) => controller.setIncludeTrash(e.target.checked)} /> {SEARCH_TRASH_LABEL}
          </label>
          <label className="search-sort">
            {SEARCH_SORT_LABEL}{' '}
            <select value={state.sort} onChange={(e) => controller.setSort(e.target.value as SearchSort)}>
              {SEARCH_SORTS.map((s) => (
                <option key={s} value={s}>
                  {SORT_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div role="status" aria-live="polite" className="search-status">
          {state.status === 'loading' ? SEARCH_LOADING : state.status === 'ready' ? count || empty : state.message}
        </div>
        {refusal && (
          <p role="alert" className="search-refusal">
            {refusal}
          </p>
        )}
        {total > 0 && (
          <>
            <span id={headId} className="sr-only">
              {count || SEARCH_TITLE}
            </span>
            <SearchResults
              gestures={gestures}
              hitsFirst={hitsFirst}
              onGesture={openGesture}
              hits={hits}
              listId={listId}
              activeIndex={activeIndex}
              labelledBy={headId}
              onActive={setActive}
              onOpen={open}
              onKeyDown={(e) => void move(e)}
            />
          </>
        )}
        {canAsk && (
          <div className="search-ask" data-search-ask>
            <button type="button" className="btn btn-sm" onClick={ask}>
              {ASK_ASSISTANT} : « {question.length > 80 ? `${question.slice(0, 79)}…` : question} »
            </button>
            <span className="small muted">{ASK_ASSISTANT_NOTE}</span>
          </div>
        )}
        {state.more && (
          <button type="button" className="btn btn-sm search-more" onClick={() => controller.loadMore()}>
            {SEARCH_MORE}
          </button>
        )}
        {state.capped && <p className="small">{SEARCH_CAPPED}</p>}
        <p className="small muted">
          {SEARCH_REQUESTS_NOTE}
        </p>
      </div>
    </Modal>
  );
}
