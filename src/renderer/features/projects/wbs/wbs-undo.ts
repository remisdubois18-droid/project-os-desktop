/**
 * Annulation d'un changement de parent (BAO-2), sur le modèle de `views/automation-undo.ts` : relire l'élément par
 * `items.get`, comparer à la valeur écrite, réécrire l'ancienne par `items.setParent` (sans `rev`) ; sinon dire pourquoi.
 */
import type { Item } from '../../../../core/contracts/entities';
import { undoneText, undoRefusedText } from './wbs-messages';

export interface ParentMove {
  itemId: string;
  ref: string;
  before: string | null;
  after: string | null;
}

export type UndoCall = {
  get(id: string): Promise<Pick<Item, 'id' | 'parentId' | 'deletedAt'>>;
  setParent(id: string, parentId: string | null): Promise<unknown>;
};

export async function undoParentMove(move: ParentMove, api: UndoCall): Promise<{ ok: boolean; text: string }> {
  try {
    const fresh = await api.get(move.itemId);
    if (fresh.deletedAt) return { ok: false, text: undoRefusedText(move.ref, 'l’élément a été supprimé depuis.') };
    if ((fresh.parentId ?? null) !== move.after) return { ok: false, text: undoRefusedText(move.ref, 'son parent a été changé depuis ; il reste où il est.') };
    await api.setParent(move.itemId, move.before);
    return { ok: true, text: undoneText(move.ref) };
  } catch (e) {
    return { ok: false, text: undoRefusedText(move.ref, e instanceof Error ? e.message : 'l’annulation a été refusée.') };
  }
}
