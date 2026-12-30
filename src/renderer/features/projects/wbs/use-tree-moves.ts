/**
 * Ranger l'arbre du découpage (D-1389) : les mêmes gestes et la même place que les lignes du Gantt (`plan-rows.ts`, D-945). Chaque geste
 * est dit avec « Annuler », et Ctrl + Z le défait encore ensuite (D-1296).
 */
import { useRef } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import { call, withBatch } from '../../../api/client';
import { useToast } from '../../../components/toast';
import { useUndoOwner, type UndoOutcome } from '../../../components/undo/last-gestures';
import { revertGesture, type Atomic, type GanttCall, type GanttUndo } from '../gantt/gantt-write';
import { usePlanRows } from '../views/use-plan-rows';
import { ROW_NO_ABOVE, type RowMove, type RowSide } from '../views/plan-rows';
import { SORTED_ROWS } from './wbs-messages';
import type { WbsRow } from './wbs-model';

const gcall = call as unknown as GanttCall;
const atomic = withBatch as unknown as Atomic<GanttCall>;
const NONE: ReadonlySet<string> = new Set();

export interface TreeMovesProps {
  projectItems: readonly Item[];
  viewItems: readonly Item[];
  rows: readonly WbsRow[];
  /** Un tri de colonne range les lignes : leur place dans le planning ne se voit pas. */
  sorted: boolean;
  /** Pourquoi cette ligne ne se range pas, sinon `null`. */
  refusal: (id: string) => string | null;
  /** Ligne rangée ou remise : elle garde le clavier. `parentId` : le parent où elle vient d'arriver ; absent, elle n'en a pas changé. */
  onMoved: (id: string, parentId: string | null | undefined) => void;
}

/** Ligne de même niveau affichée juste au-dessus. */
export function rowAbove(rows: readonly WbsRow[], id: string): WbsRow | null {
  const index = rows.findIndex((r) => r.item.id === id);
  const row = rows[index];
  if (!row) return null;
  for (let k = index - 1; k >= 0 && rows[k]!.level >= row.level; k--) if (rows[k]!.level === row.level) return rows[k]!;
  return null;
}

export function useTreeMoves(p: TreeMovesProps) {
  const toast = useToast();
  const owner = useUndoOwner();
  const busy = useRef(false);
  const alone = async <T>(work: () => Promise<T>): Promise<T | null> => {
    if (busy.current) return null;
    busy.current = true;
    try {
      return await work();
    } finally {
      busy.current = false;
    }
  };
  const say = (text: string) => toast.info(text);
  const undo = async (u: GanttUndo, id: string, what: string): Promise<UndoOutcome> => {
    const r = await alone(() => revertGesture(gcall, u, { onPlaced: lines.placed, atomic }));
    if (r === null) return 'again';
    if (r.ok) {
      p.onMoved(id, u.kind === 'placed' ? u.steps[0]?.before.parentId : undefined);
      return void toast.success(`C’est annulé : ${what}`);
    }
    toast.error('Rien n’a été annulé', [`${r.why.charAt(0).toUpperCase()}${r.why.slice(1).replace(/\.$/, '')}.`]);
    return r.again ? 'again' : undefined;
  };
  const moving = useRef('');
  const lines = usePlanRows({
    projectItems: p.projectItems,
    viewItems: p.viewItems,
    rows: p.rows.map((r) => ({ id: r.item.id, phase: false })),
    picked: NONE,
    refusal: p.refusal,
    refOf: (id) => p.projectItems.find((i) => i.id === id)?.ref ?? '',
    say,
    write: (work, text) => {
      const id = moving.current;
      void alone(() => work(gcall, atomic)).then((r) => {
        if (r === null) return;
        if (!r.ok) return toast.error('Rien n’a changé', [r.why]);
        p.onMoved(id, r.value.kind === 'placed' ? r.value.steps[0]?.after.parentId : undefined);
        toast.success(text, { actions: [{ label: 'Annuler', run: () => undo(r.value, id, text) }], about: [id], owner });
      });
    },
  });
  const drop = (id: string, target: string, side: RowSide) => {
    moving.current = id;
    lines.drop(id, target, side);
  };
  return {
    drop,
    move: (how: RowMove, id: string) => {
      if (p.sorted && (how === 'up' || how === 'down')) return say(SORTED_ROWS);
      if (how === 'in') {
        // Avec un tri, la ligne du dessus est celle de l'écran, pas celle du planning.
        const above = rowAbove(p.rows, id);
        return above ? drop(id, above.item.id, 'inside') : say(ROW_NO_ABOVE);
      }
      moving.current = id;
      lines.move(how, id);
    },
  };
}
