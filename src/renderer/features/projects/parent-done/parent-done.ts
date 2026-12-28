/** Terminer un parent dont tout est fini, hors de sa fiche (D-781), sans React. */
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { parentsToFinish } from '../../../../core/domain/flows';
import type { Atomic, CallFn } from '../../../api/atomic';
import { changeStatus, doneTarget, type GestureResult, type NeedsAnswers } from '../tasks/task-gestures';

/** Parents dont la fiche ouverte montre déjà la proposition. */
const inSheet = new Set<string>();
export function claimOffer(itemId: string): () => void {
  inSheet.add(itemId);
  return () => void inSheet.delete(itemId);
}
export const isOfferClaimed = (itemId: string): boolean => inSheet.has(itemId);

/** Parents que ces éléments, qui viennent d'être terminés, laissent prêts à terminer. Un automatisme qui les a déjà terminés n'en laisse aucun. */
export async function parentsReady(call: CallFn, def: MethodDefinition, projectId: string, itemIds: ReadonlySet<string>): Promise<Item[]> {
  const items = await call('items.list', { projectId });
  const parents = new Set(items.flatMap((i) => (itemIds.has(i.id) && i.parentId ? [i.parentId] : [])));
  return parents.size === 0 ? [] : parentsToFinish(def, items, parents);
}

/** Termine le parent si tout est encore fini ; `null` : ce n'est plus le cas. */
export const finishParent = (atomic: Atomic<CallFn>, def: MethodDefinition, projectId: string, id: string): Promise<GestureResult | NeedsAnswers | null> =>
  atomic(async (call) => {
    const parent = parentsToFinish(def, await call('items.list', { projectId }), new Set([id]))[0];
    return parent ? changeStatus((fn) => fn(call), def, [parent], (item, options) => doneTarget(def, item, options, true)) : null;
  });
