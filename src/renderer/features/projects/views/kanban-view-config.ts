/** Filtre d'un affichage gardé (D-551) ou d'une vue de liste (D-921) : passage entre le filtre de l'écran et sa forme enregistrée. */
import type { BoardViewConfig } from '../../../../core/contracts/api/boards';
import type { FilterRules, StoredFilter } from '../../../../core/contracts/filter-rules';
import { filledRules } from '../../../../core/domain/filter-rules';
import { normalizeDisplay, sameDisplay, type BoardDisplay } from '../../../../core/domain/board-display';
import { DUE_RANGES, EMPTY_FILTER, dueRangesOf, isFilterActive, type KanbanFilter } from './kanban-filter';

export function storedFilterOf(filter: KanbanFilter): StoredFilter | null {
  const { rules: raw, ...rest } = filter;
  const rules = filledRules(raw);
  const f: KanbanFilter = rules ? { ...rest, rules } : rest;
  return isFilterActive(f)
    ? {
        text: f.text.trim(),
        labelIds: [...f.labelIds],
        noLabel: f.noLabel,
        people: [...f.people],
        noPerson: f.noPerson,
        due: dueRangesOf(f),
        done: f.hideDone === true ? 'hide' : f.doneOnly === true ? 'only' : 'all',
        mine: f.mine === true,
        ...(rules ? { rules } : {}),
      }
    : null;
}

export const configOf = (display: BoardDisplay, filter: KanbanFilter): BoardViewConfig => ({ display: normalizeDisplay(display), filter: storedFilterOf(filter) });

export const filterOf = (config: BoardViewConfig): KanbanFilter => screenFilter(config.filter);

export function screenFilter(f: StoredFilter | null): KanbanFilter {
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
    ...(f.rules ? { rules: f.rules } : {}),
  };
}

const sorted = (f: StoredFilter | null) => f && { ...f, labelIds: [...f.labelIds].sort(), people: [...f.people].sort(), due: [...f.due].sort() };

/** L'écran montre exactement cet affichage. */
export function isCurrentView(config: BoardViewConfig, display: BoardDisplay, filter: KanbanFilter): boolean {
  return sameDisplay(config.display, display) && sameStoredFilter(config.filter, storedFilterOf(filter));
}

/** Le même filtre, dans quelque ordre que ses choix soient cochés. */
export function sameStoredFilter(x: StoredFilter | null, y: StoredFilter | null): boolean {
  const [a, b] = [sorted(x), sorted(y)];
  const keys = Object.keys({ ...a, ...b }) as (keyof StoredFilter)[];
  // Une condition relue peut avoir ses clés dans un autre ordre.
  const text = (f: StoredFilter | null, k: keyof StoredFilter) => (k === 'rules' ? rulesKey(f?.rules) : JSON.stringify(f?.[k]));
  return (a === null) === (b === null) && keys.every((k) => text(a, k) === text(b, k));
}
const rulesKey = (rules: FilterRules | undefined): string | undefined => rules && JSON.stringify([rules.match, rules.groups.map((g) => [g.match, g.rules.map((r) => [r.field, r.op, r.values, r.people ?? []])])]);
