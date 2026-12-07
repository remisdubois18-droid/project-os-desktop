/**
 * Fenêtre « Rechercher » (T10) : un champ, deux cases (cartes archivées, corbeille), un choix d'ordre, les résultats rangés par
 * famille. Entrée ou un clic ouvre l'élément et ferme la fenêtre ; Échap ferme sans rien faire et rend le focus au déclencheur.
 * Monté une seule fois par `WorkspaceLayout`, **démonté à la fermeture** : rien de ce qui a été cherché n'est conservé, la
 * fenêtre se rouvre vide.
 */
import { useId, useState, type KeyboardEvent } from 'react';
import { Modal } from '../../components/ui';
import { useNavigation } from '../../shell/navigation';
import { requestMeeting } from '../../shell/menu/meeting-request';
import { requestDocument } from '../../shell/menu/document-request';
import { SearchResults } from './SearchResults';
import {
  SEARCH_ARCHIVED_LABEL,
  SEARCH_BUTTON,
  SEARCH_CAPPED,
  SEARCH_COPY_NOTE,
  SEARCH_DRAFT_REFUSAL,
  SEARCH_LOADING,
  SEARCH_MORE,
  SEARCH_NOT_KEPT,
  SEARCH_PLACEHOLDER_HINT,
  SEARCH_SORT_LABEL,
  SEARCH_TEAM_NOTE,
  SEARCH_TITLE,
  SEARCH_TRASH_LABEL,
  SORT_LABEL,
  noResultText,
  resultCountText,
} from './search-messages';
import { groupedHits, hasUnsavedDraft, routeOfHit, useSearch } from './use-search';
import type { SearchHit } from '../../../core/contracts/api/search';
import { SEARCH_SORTS, type SearchSort } from '../../../core/domain/search-rank';
import './search.css';

/** Bouton « Rechercher » de la barre de gauche (sur la ligne du bloc « Espace »). */
export function SearchButton({ onOpen }: { onOpen(): void }) {
  return (
    <button type="button" className="search-open" onClick={onOpen} aria-haspopup="dialog" title="Ctrl + K">
      {SEARCH_BUTTON}
    </button>
  );
}

export function SearchDialog({ team, onClose }: { team: boolean; onClose(): void }) {
  const { state, controller } = useSearch();
  const { navigate } = useNavigation();
  const listId = useId();
  const headId = `${listId}-head`;
  const [active, setActive] = useState(-1);
  const [refusal, setRefusal] = useState('');
  const hits = groupedHits(state.hits);
  const activeIndex = Math.min(active, hits.length - 1);

  const open = (hit: SearchHit) => {
    // Un brouillon non enregistré n'est jamais perdu : l'ouverture est refusée avec une phrase.
    if (hasUnsavedDraft()) {
      setRefusal(SEARCH_DRAFT_REFUSAL);
      return;
    }
    const { route, meetingId, document } = routeOfHit(hit);
    if (meetingId) requestMeeting(hit.projectId, meetingId);
    // Version d'un document (X-S) : demande déposée pour l'onglet « Documents » du projet ; l'ouverture ne restaure ni ne désarchive rien.
    if (document) requestDocument(hit.projectId, document.documentId, document.versionId);
    onClose();
    navigate(route);
  };

  const move = (e: KeyboardEvent): boolean => {
    if (e.key === 'ArrowDown' && hits.length > 0) {
      e.preventDefault();
      setActive(Math.min(hits.length - 1, activeIndex + 1));
      return true;
    }
    if (e.key === 'ArrowUp' && hits.length > 0) {
      e.preventDefault();
      setActive(Math.max(0, activeIndex - 1));
      return true;
    }
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (activeIndex >= 0 && hits[activeIndex]) open(hits[activeIndex]!);
      else controller.submit();
      return true;
    }
    return false;
  };

  const count = state.status === 'ready' && state.total > 0 ? resultCountText(state.total) : '';
  const empty = state.status === 'ready' && state.total === 0 ? noResultText(state.answered, state.includeArchived, state.includeTrash) : '';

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
          aria-expanded={hits.length > 0}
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
          {SEARCH_PLACEHOLDER_HINT} {SEARCH_NOT_KEPT}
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
        {hits.length > 0 && (
          <>
            <span id={headId} className="sr-only">
              {count}
            </span>
            <SearchResults hits={hits} listId={listId} activeIndex={activeIndex} labelledBy={headId} onActive={setActive} onOpen={open} onKeyDown={(e) => void move(e)} />
          </>
        )}
        {state.more && (
          <button type="button" className="btn btn-sm search-more" onClick={() => controller.loadMore()}>
            {SEARCH_MORE}
          </button>
        )}
        {state.capped && <p className="small">{SEARCH_CAPPED}</p>}
        <p className="small muted">{team ? `${SEARCH_TEAM_NOTE} ` : ''}{SEARCH_COPY_NOTE}</p>
      </div>
    </Modal>
  );
}
