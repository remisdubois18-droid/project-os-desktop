/**
 * Liste des résultats de la recherche (T10) : motif ARIA « listbox » ; aucune couleur seule ne porte le sens. Une version d'un
 * document (X-S) montre le titre du document, puis « Version n · état des visas » et le projet, puis l'extrait de son texte.
 */
import type { SearchHit } from '../../../core/contracts/api/search';
import { KIND_LABEL, KIND_ORDER, STATE_LABEL } from './search-messages';

export const optionId = (listId: string, index: number) => `${listId}-opt-${index}`;

export function SearchResults({
  hits,
  listId,
  activeIndex,
  labelledBy,
  onActive,
  onOpen,
  onKeyDown,
}: {
  /** Déjà rangés par famille (`groupedHits`). */
  hits: readonly SearchHit[];
  listId: string;
  activeIndex: number;
  labelledBy: string;
  onActive(index: number): void;
  onOpen(hit: SearchHit): void;
  onKeyDown(e: React.KeyboardEvent): void;
}) {
  return (
    <div
      id={listId}
      className="search-list"
      role="listbox"
      tabIndex={0}
      aria-labelledby={labelledBy}
      aria-activedescendant={activeIndex >= 0 ? optionId(listId, activeIndex) : undefined}
      onKeyDown={onKeyDown}
    >
      {KIND_ORDER.map((kind) => {
        const group = hits.map((h, i) => ({ h, i })).filter((x) => x.h.kind === kind);
        if (group.length === 0) return null;
        const headId = `${listId}-g-${kind}`;
        return (
          <div key={kind} role="group" aria-labelledby={headId} className="search-group">
            <div id={headId} className="search-group-head">
              {KIND_LABEL[kind]}
            </div>
            {group.map(({ h, i }) => (
              <div
                key={`${h.kind}:${h.id}`}
                id={optionId(listId, i)}
                role="option"
                aria-selected={i === activeIndex}
                className={i === activeIndex ? 'search-option active' : 'search-option'}
                onMouseMove={() => i !== activeIndex && onActive(i)}
                onClick={() => onOpen(h)}
              >
                <span className="search-option-main">
                  {h.kind !== 'project' && h.ref && <span className="ref">{h.ref}</span>} <strong>{h.kind === 'comment' || h.kind === 'case' ? h.snippet || h.title : h.title}</strong>
                  {h.state && <span className="badge search-state">{STATE_LABEL[h.state]}</span>}
                </span>
                <span className="small muted search-option-meta">
                  {[h.kind === 'card' || h.kind === 'meeting' || h.kind === 'document' || h.kind === 'file' ? h.typeLabel : '', h.kind === 'comment' || h.kind === 'case' ? `sur l’élément « ${h.title} »` : '', h.kind === 'project' ? '' : h.projectName ?? '']
                    .filter((x) => x !== '')
                    .join(' · ')}
                </span>
                {h.snippet && h.kind !== 'comment' && h.kind !== 'case' && <span className="small search-snippet">{h.snippet}</span>}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
