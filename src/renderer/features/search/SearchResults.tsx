/**
 * Liste des résultats de la recherche (T10) : motif ARIA « listbox » ; aucune couleur seule ne porte le sens. Une version d'un
 * document (X-S) montre le titre du document, puis « Version n · état des visas » et le projet, puis l'extrait de son texte.
 */
import type { SearchHit } from '../../../core/contracts/api/search';
import type { Gesture } from './gestures';
import { GESTURES_HEAD, KIND_LABEL, KIND_ORDER, STATE_LABEL } from './search-messages';

export const optionId = (listId: string, index: number) => `${listId}-opt-${index}`;

export function SearchResults({
  gestures = [],
  onGesture,
  hits,
  listId,
  activeIndex,
  labelledBy,
  onActive,
  onOpen,
  onKeyDown,
  hitsFirst = false,
}: {
  /** S8 (D-444) : gestes et pages trouvés sans IA, montrés d'abord (indices 0 à n-1 ; les éléments suivent). */
  gestures?: readonly Gesture[];
  /** U3 (GES-03) : le mot tapé est un genre (« risques ») : les éléments d'abord (indices 0 à m-1), les gestes ensuite. */
  hitsFirst?: boolean;
  onGesture?(gesture: Gesture): void;
  /** Déjà rangés par famille (`groupedHits`). */
  hits: readonly SearchHit[];
  listId: string;
  activeIndex: number;
  labelledBy: string;
  onActive(index: number): void;
  onOpen(hit: SearchHit): void;
  onKeyDown(e: React.KeyboardEvent): void;
}) {
  // Rangs dans la liste (clavier, `aria-activedescendant`) : gestes puis éléments, ou l'inverse (U3).
  const gestureOffset = hitsFirst ? hits.length : 0;
  const hitOffset = hitsFirst ? 0 : gestures.length;
  const gestureBlock = gestures.length > 0 && (
    <div role="group" aria-labelledby={`${listId}-g-gestes`} className="search-group" data-search-gestures>
      <div id={`${listId}-g-gestes`} className="search-group-head">
        {GESTURES_HEAD}
      </div>
      {gestures.map((g, n) => {
        const i = n + gestureOffset;
        return (
          <div
            key={g.id}
            id={optionId(listId, i)}
            role="option"
            aria-selected={i === activeIndex}
            className={i === activeIndex ? 'search-option active' : 'search-option'}
            data-gesture={g.id}
            onMouseMove={() => i !== activeIndex && onActive(i)}
            onClick={() => onGesture?.(g)}
          >
            <span className="search-option-main">
              <strong>{g.label}</strong>
            </span>
            <span className="small muted search-option-meta">{g.where}</span>
          </div>
        );
      })}
    </div>
  );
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
      {!hitsFirst && gestureBlock}
      {KIND_ORDER.map((kind) => {
        const group = hits.map((h, n) => ({ h, i: n + hitOffset })).filter((x) => x.h.kind === kind);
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
      {hitsFirst && gestureBlock}
    </div>
  );
}
