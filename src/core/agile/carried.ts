/**
 * Ce qu'un sprint terminé a laissé à sa clôture (D-710 ; UC-16, UC-11). Calcul PUR, lu dans l'historique : aucune donnée de plus à garder.
 *
 * Reporter les éléments non finis change leur sprint : sans ce calcul, le sprint terminé n'aurait plus que ses éléments faits, et « Engagé » serait
 * toujours égal à « Fait ». Un élément compte comme laissé s'il a quitté le sprint, sans être fini, au moment où celui-ci a été terminé, ou après.
 * Un élément retiré pendant le sprint est un changement de contenu : il ne compte pas.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { stateCategory } from '../domain/method-model';
import type { BurndownEvent } from './burndown';
import type { AgileConfig } from './config';

export interface CarriedItem {
  item: Item;
  /** Instant où l'élément a quitté le sprint. */
  at: string;
}

const byTime = (a: BurndownEvent, b: BurndownEvent): number => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.seq - b.seq);

/** Éléments laissés, par sprint terminé. `events` : historique des éléments du projet, dans n'importe quel ordre. */
export function carriedOver(def: MethodDefinition, config: AgileConfig, items: readonly Item[], events: readonly BurndownEvent[]): Map<string, CarriedItem[]> {
  const finished = new Set(items.filter((i) => i.typeKey === config.sprintType && stateCategory(def, i.typeKey, i.state) === 'done').map((i) => i.id));
  const out = new Map<string, CarriedItem[]>();
  if (finished.size === 0) return out;
  const fieldOf = new Map(config.items.map((c) => [c.typeKey, c.sprintField]));
  const carriers = new Map(items.filter((i) => fieldOf.has(i.typeKey)).map((i) => [i.id, i]));
  const sorted = [...events].sort(byTime);
  // Dernière arrivée dans un statut terminé : un sprint rouvert puis terminé de nouveau se juge sur la seconde fois.
  const closedAt = new Map<string, string>();
  for (const e of sorted) {
    if (!finished.has(e.entityId)) continue;
    const state = e.changes.find((c) => c.field === 'state');
    if (state && typeof state.after === 'string' && stateCategory(def, config.sprintType, state.after) === 'done') closedAt.set(e.entityId, e.at);
  }
  /** Statut au moment du départ : le dernier changement déjà vu ; sinon celui d'avant le premier à venir ; sinon le statut actuel. */
  const seen = new Map<string, unknown>();
  const first = new Map<string, unknown>();
  for (const e of sorted) for (const c of e.changes) if (c.field === 'state' && carriers.has(e.entityId) && !first.has(e.entityId)) first.set(e.entityId, c.before);
  const doneThen = (item: Item): boolean => {
    const state = seen.has(item.id) ? seen.get(item.id) : (first.get(item.id) ?? item.state);
    return typeof state === 'string' && stateCategory(def, item.typeKey, state) === 'done';
  };
  const left = new Map<string, Map<string, string>>();
  for (const e of sorted) {
    const item = carriers.get(e.entityId);
    const moved = item && e.changes.find((c) => c.field === 'state');
    if (moved) seen.set(item.id, moved.after);
    const key = item && fieldOf.get(item.typeKey);
    const change = key && e.changes.find((c) => c.field === `fields.${key}`);
    if (!item || !change || typeof change.before !== 'string') continue;
    const closed = closedAt.get(change.before);
    if (closed === undefined || e.at < closed || doneThen(item)) continue;
    left.set(change.before, (left.get(change.before) ?? new Map<string, string>()).set(item.id, e.at));
  }
  for (const [sprintId, gone] of left) {
    const list = [...gone].flatMap(([id, at]) => {
      const item = carriers.get(id)!;
      // Revenu depuis dans le sprint : il y est déjà compté. Annulé : hors des totaux, comme partout.
      return item.fields[fieldOf.get(item.typeKey)!] === sprintId || stateCategory(def, item.typeKey, item.state) === 'cancelled' ? [] : [{ item, at }];
    });
    if (list.length > 0) out.set(sprintId, list);
  }
  return out;
}
