/**
 * Reprendre une partie d'une variante (D-1237, UC-16) : les dépendances que le projet ne tiendrait plus avec ces seuls changements. Noyau pur ; rien
 * n'est refusé, l'écran le dit avant la reprise.
 */
import type { Item, Link } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { unheldLinks, type UnheldLink } from '../domain/link-holds';
import { isMilestoneType, type TimedTask } from '../domain/link-timing';
import { stateCategory } from '../domain/method-model';
import { shownSpans } from '../domain/wbs-rollup';
import type { WorkCalendar } from '../domain/workdays';
import { EMPTY_VARIANT, type VariantContent } from './model';
import { overlayItem, overlayLinks, withChanges, type VariantChange } from './variant';

export function unheldAfterAdopt(a: {
  def: MethodDefinition;
  items: readonly Item[];
  links: readonly Link[];
  chosen: readonly VariantChange[];
  calendarOf: (item: Item) => WorkCalendar;
}): UnheldLink[] {
  const taken: VariantContent = withChanges(EMPTY_VARIANT, a.chosen, new Map());
  const fresh = new Set([...Object.keys(taken.changed), ...taken.added.map((l) => l.id)]);
  const byId = new Map(a.items.map((i) => [i.id, i]));
  const at = (items: readonly Item[]) => {
    const spans = shownSpans(a.def, items, a.def.objectTypes.map((t) => t.key));
    const here = new Map(items.map((i) => [i.id, i]));
    return (id: string): TimedTask | null => {
      const item = here.get(id);
      if (!item || item.deletedAt || stateCategory(a.def, item.typeKey, item.state) === 'cancelled') return null;
      const span = spans.of(item);
      return span && { ...span, milestone: spans.rolled(item) === null && isMilestoneType(a.def, item.typeKey), halves: spans.halves(item) };
    };
  };
  const links = overlayLinks(a.links, taken, a.items[0]?.projectId ?? '').map((l) => ({
    pred: l.toId,
    succ: l.fromId,
    ...(l.dependencyType ? { type: l.dependencyType } : {}),
    ...(l.lagDays ? { lag: l.lagDays } : {}),
    fresh: fresh.has(l.id),
  }));
  return unheldLinks({ links, before: at(a.items), after: at(a.items.map((i) => overlayItem(i, taken))), calendarOf: (id) => a.calendarOf(byId.get(id)!) });
}
