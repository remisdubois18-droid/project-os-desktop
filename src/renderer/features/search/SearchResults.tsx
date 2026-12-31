/**
 * Liste des résultats de la recherche (T10) : motif ARIA « listbox » ; aucune couleur seule ne porte le sens. Une version d'un
 * document (X-S) montre le titre du document, puis « Version n · état des visas » et le projet, puis l'extrait de son texte.
 */
import { lineRef } from '../../../core/domain/qualified-ref';
import type { SearchHit } from '../../../core/contracts/api/search';
import { Avatar } from '../../components/Avatar';
import { formatDate } from '../../components/dates';
import { BlockedTag, OverdueTag } from '../../components/overdue';
import type { Gesture } from './gestures';
import { CLOSE_GESTURES_HEAD, GESTURES_HEAD, KIND_LABEL, KIND_ORDER, PROJECT_STATE_LABEL, RETIRED_LABEL, STATE_LABEL } from './search-messages';

/** À droite d'un élément : ce qui bloque, puis le retard (les deux s'il y a lieu), sinon le statut ; la date ; le responsable. */
function Facts({ facts, projectId }: { facts: NonNullable<SearchHit['facts']>; projectId: string }) {
  const { blocked, late, stateLabel, due, assignee } = facts;
  return (
    <span className="search-facts">
      {blocked && <BlockedTag label={stateLabel ?? 'Bloqué'} />}
      {late && <OverdueTag due={due ?? undefined} who={assignee} projectId={projectId} />}
      {!blocked && !late && stateLabel && <span>{stateLabel}</span>}
      {due && <span>{formatDate(due)}</span>}
      {assignee && (
        <span title={assignee}>
          <Avatar name={assignee} />
          <span className="sr-only">{assignee}</span>
        </span>
      )}
    </span>
  );
}

export const optionId = (listId: string, index: number) => `${listId}-opt-${index}`;

/** « Entrée », au bout de la réponse que cette touche ouvre. La phrase d'aide du champ le dit déjà au lecteur d'écran. */
const EnterMark = () => (
  <kbd className="search-enter" aria-hidden="true">
    Entrée
  </kbd>
);

export function SearchResults({
  gestures = [],
  onGesture,
  hits,
  listId,
  activeIndex,
  firstIndex = -1,
  labelledBy,
  onActive,
  onOpen,
  onKeyDown,
}: {
  /** S8 (D-444) : gestes et pages trouvés sans IA, montrés d'abord (indices 0 à n-1 ; les éléments suivent). */
  gestures?: readonly Gesture[];
  onGesture?(gesture: Gesture): void;
  /** Déjà rangés par famille (`groupedHits`). */
  hits: readonly SearchHit[];
  listId: string;
  activeIndex: number;
  /** Réponse qu'Entrée ouvre tant qu'aucune n'est choisie (D-1507) ; -1 : aucune. */
  firstIndex?: number;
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
      {gestures.length > 0 && (
        <div role="group" aria-labelledby={`${listId}-g-gestes`} className="search-group" data-search-gestures>
          <div id={`${listId}-g-gestes`} className="search-group-head">
            {gestures[0]!.close ? CLOSE_GESTURES_HEAD : GESTURES_HEAD}
          </div>
          {gestures.map((g, i) => (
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
                {i === firstIndex && <EnterMark />}
              </span>
              <span className="small muted search-option-meta">{g.where}</span>
            </div>
          ))}
        </div>
      )}
      {KIND_ORDER.map((kind) => {
        const group = hits.map((h, n) => ({ h, i: n + gestures.length })).filter((x) => x.h.kind === kind);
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
                <span className="search-option-line">
                <span className="search-option-main">
                  {h.kind !== 'project' && h.ref && <span className="ref">{lineRef(h, h.ref)}</span>} <strong>{h.kind === 'comment' || h.kind === 'case' ? h.snippet || h.title : h.title}</strong>
                  {h.state && <span className="badge search-state">{h.kind === 'thing' ? RETIRED_LABEL : STATE_LABEL[h.state]}</span>}
                  {h.projectState && <span className="badge search-state">{PROJECT_STATE_LABEL[h.projectState]}</span>}
                </span>
                {i === firstIndex && <EnterMark />}
                {h.facts && h.projectId !== null && <Facts facts={h.facts} projectId={h.projectId} />}
                </span>
                <span className="small muted search-option-meta">
                  {[h.kind === 'project' || h.kind === 'comment' || h.kind === 'case' ? '' : h.typeLabel, h.kind === 'comment' || h.kind === 'case' ? `sur l’élément « ${h.title} »` : '', h.kind === 'project' ? '' : h.projectName ?? '']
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
