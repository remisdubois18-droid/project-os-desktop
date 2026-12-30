/**
 * Écrit un bloc de cases (D-1001, UC-16) : les informations puis le statut de chaque ligne, dans un seul lot, avec un seul « Annuler ».
 * Sans React ; suit `task-gestures.ts`.
 */
import type { Item, TransitionOption } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import type { Atomic, CallFn } from '../../../api/atomic';
import type { BlockRow } from './block-edit';
import { changeStatus, changeValues, NO_CHANGE, undoGesture, type Skipped, type TaskUndo } from './task-gestures';

export interface BlockResult {
  changed: Item[];
  /** Éléments dont le statut a changé. */
  moved: Item[];
  skipped: Skipped[];
  undo: TaskUndo[];
}

const inLot = (call: CallFn): Atomic<CallFn> => (fn) => fn(call);
const ASKS = 'ce statut demande une réponse : changez-le seul';

export async function changeBlock(atomic: Atomic<CallFn>, def: MethodDefinition, rows: readonly BlockRow[]): Promise<BlockResult> {
  const byId = new Map(rows.map((r) => [r.item.id, r]));
  const pick = (has: (r: BlockRow) => boolean) => rows.filter(has).map((r) => r.item);
  return atomic(async (call) => {
    const values = await changeValues(inLot(call), pick((r) => Object.keys(r.fields).length > 0 || r.phase !== undefined), ({ id }) => {
      const { fields, phase } = byId.get(id)!;
      return { fields, ...(phase !== undefined ? { phase } : {}) };
    }, def);
    const target = (item: Item, options: readonly TransitionOption[]): string | { why: string } => {
      const to = byId.get(item.id)!.state!;
      const option = options.find((o) => o.to === to);
      return item.state !== to && option?.allowed && (option.commentRequired || option.warning || (option.ask ?? []).length > 0) ? { why: ASKS } : to;
    };
    const status = await changeStatus(inLot(call), def, pick((r) => r.state !== undefined), target);
    // Impossible : `target` écarte tout passage qui demande une réponse.
    if ('waiting' in status) throw new Error(ASKS);
    const changed = [...new Map([...values.changed, ...status.changed].map((i) => [i.id, i])).values()];
    const touched = new Set(changed.map((i) => i.ref));
    return {
      changed,
      moved: status.changed,
      skipped: [...values.skipped, ...status.skipped].filter((s) => s.why !== NO_CHANGE || !touched.has(s.ref)),
      undo: [values.undo, status.undo].filter((u): u is TaskUndo => u !== null),
    };
  });
}

/** Défait plusieurs gestes d'un même lot, du dernier au premier. */
export async function undoGestures(atomic: Atomic<CallFn>, undos: readonly TaskUndo[]): Promise<{ restored: number; skipped: Skipped[]; restoredIds: string[]; statusIds: string[] }> {
  return atomic(async (call) => {
    const ids = new Set<string>();
    const statusIds: string[] = [];
    const skipped: Skipped[] = [];
    for (const undo of [...undos].reverse()) {
      const r = await undoGesture(inLot(call), undo);
      r.restoredIds.forEach((id) => ids.add(id));
      if (undo.kind === 'status') statusIds.push(...r.restoredIds);
      for (const s of r.skipped) if (!skipped.some((x) => x.ref === s.ref && x.why === s.why)) skipped.push(s);
    }
    return { restored: ids.size, skipped, restoredIds: [...ids], statusIds };
  });
}
