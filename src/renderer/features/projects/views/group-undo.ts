/**
 * Défaire un déplacement de plusieurs cartes (D-605, UC-16) : écritures sans React, pour les essais du service. Les cartes encore telles
 * que le geste les a laissées reviennent en une seule opération ; une carte changée depuis reste où elle est, et une phrase le dit.
 */
import type { CardPlacement } from '../../../../core/domain/board-selection';
import type { Atomic, CallFn } from '../../../api/atomic';

export interface GroupMove {
  projectId: string;
  viewKey: string;
  /** Places écrites par le geste, puis places d'avant, dans le même ordre. */
  after: readonly CardPlacement[];
  before: readonly CardPlacement[];
}

export interface GroupBack {
  /** Cartes remises à leur place, et cartes changées, archivées ou supprimées depuis. */
  back: number;
  changed: number;
}

export function undoGroupMove(move: GroupMove, batch: Atomic<CallFn>): Promise<GroupBack> {
  const { projectId, viewKey, after, before } = move;
  return batch(async (inBatch) => {
    const placed = new Map((await inBatch('board.get', { projectId, viewKey })).placements.map((p) => [p.itemId, p.columnId]));
    const archived = new Set((await inBatch('board.getArchive', { projectId, viewKey })).cards.map((c) => c.itemId));
    const ranks = new Map((await inBatch('items.list', { projectId })).filter((i) => !i.deletedAt).map((i) => [i.id, i.rank ?? null]));
    const still = new Set(after.filter((a) => placed.get(a.itemId) === a.columnId && ranks.get(a.itemId) === a.rank && !archived.has(a.itemId)).map((a) => a.itemId));
    const cards = before.filter((b) => still.has(b.itemId));
    if (cards.length > 0) await inBatch('board.moveCards', { projectId, viewKey, cards });
    return { back: cards.length, changed: before.length - cards.length };
  });
}
