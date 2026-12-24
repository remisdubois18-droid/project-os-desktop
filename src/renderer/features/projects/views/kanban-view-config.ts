/** Filtre d'un affichage gardé (D-551) : passage entre le filtre de l'écran et sa forme enregistrée dans le projet. */
import type { BoardViewConfig } from '../../../../core/contracts/api/boards';
import { normalizeDisplay, sameDisplay, type BoardDisplay } from '../../../../core/domain/board-display';
import { DUE_RANGES, EMPTY_FILTER, dueRangesOf, isFilterActive, type KanbanFilter } from './kanban-filter';

type StoredFilter = NonNullable<BoardViewConfig['filter']>;

const store = (f: KanbanFilter): BoardViewConfig['filter'] =>
  isFilterActive(f)
    ? {
        text: f.text.trim(),
        labelIds: [...f.labelIds],
        noLabel: f.noLabel,
        people: [...f.people],
        noPerson: f.noPerson,
        due: dueRangesOf(f),
        done: f.hideDone === true ? 'hide' : f.doneOnly === true ? 'only' : 'all',
        mine: f.mine === true,
      }
    : null;

export const configOf = (display: BoardDisplay, filter: KanbanFilter): BoardViewConfig => ({ display: normalizeDisplay(display), filter: store(filter) });

export function filterOf(config: BoardViewConfig): KanbanFilter {
  const f = config.filter;
  if (!f) return EMPTY_FILTER;
  const due = DUE_RANGES.filter((r) => f.due.includes(r));
  return {
    text: f.text,
    labelIds: f.labelIds,
    noLabel: f.noLabel,
    people: f.people,
    noPerson: f.noPerson,
    overdue: due.includes('late'),
    thisWeek: due.includes('week'),
    ...(due.length > 0 ? { due } : {}),
    ...(f.done === 'hide' ? { hideDone: true } : f.done === 'only' ? { doneOnly: true } : {}),
    ...(f.mine ? { mine: true } : {}),
  };
}

const sorted = (f: StoredFilter | null) => f && { ...f, labelIds: [...f.labelIds].sort(), people: [...f.people].sort(), due: [...f.due].sort() };

/** L'écran montre exactement cet affichage. */
export function isCurrentView(config: BoardViewConfig, display: BoardDisplay, filter: KanbanFilter): boolean {
  const now = store(filter);
  const [a, b] = [sorted(config.filter), sorted(now)];
  const keys = Object.keys(a ?? b ?? {}) as (keyof StoredFilter)[];
  return sameDisplay(config.display, display) && (a === null) === (b === null) && keys.every((k) => JSON.stringify(a?.[k]) === JSON.stringify(b?.[k]));
}
