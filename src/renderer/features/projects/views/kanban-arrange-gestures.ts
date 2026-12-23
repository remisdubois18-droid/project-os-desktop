/** Insérer et déplacer une colonne du tableau (T6a) : rang calculé sur toutes les colonnes, écritures jouées dans l'ordre, phrase de l'état réel en cas de refus. */
import { COLUMN_RANK_OVERFLOW_MESSAGE } from '../../../../core/domain/board';
import { CREATED, intakeAfterSteps, neighbourPlacement, planArrangement, runArrangement, type ArrangeAction } from '../../../../core/domain/board-arrange';
import { needsIntake } from '../../../../core/domain/board-status';
import { call, toApiError } from '../../../api/client';
import { NO_EDGE_LEFT, NO_EDGE_RIGHT, arrangeFailed, arrangeFailedAfterIntake, arrangeFailedIntakeMoved, columnInserted, columnPlace, insertedAtEnd, keptAsIntake } from './kanban-arrange-messages';
import type { BoardScope } from './kanban-scope';

/** Cartes sans rangement du tableau (celles que la colonne des cartes nouvelles reçoit), comparées à l'état réel par le service. */
export function unplacedIds({ board, allItems, view, archive, statusLayout }: Pick<BoardScope, 'board' | 'allItems' | 'view' | 'archive' | 'statusLayout'>): string[] {
  const known = new Set((board.board?.columns ?? []).map((c) => c.id));
  const placed = new Map((board.board?.placements ?? []).map((p) => [p.itemId, p.columnId]));
  return allItems
    .filter((i) => view.typeKeys.includes(i.typeKey) && !archive.archivedCards.has(i.id))
    .filter((i) => (statusLayout?.follows ? needsIntake({ ...statusLayout, raw: placed.get(i.id), state: i.state }) : !known.has(placed.get(i.id) ?? '')))
    .map((i) => i.id);
}

const headerSelector = (id: string) => `.kanban-col[data-column-id="${id}"] .kanban-col-header, .kanban-col[data-column-id="${id}"] [data-testid="kanban-fold-open"]`;

export function arrangeGestures(scope: BoardScope, { busy, setBusy, focusUi }: { busy: boolean; setBusy: (busy: boolean) => void; focusUi: (selector: string) => void }) {
  const { projectId, view, board, visibleBoard, visibleIds, archive, toast, setLive } = scope;
  /**
   * Insère ou déplace une colonne (T6a) : le rang est calculé sur tous les rangs (`board-arrange.ts`), les écritures sont jouées dans l'ordre
   * (réglage de la colonne des cartes nouvelles, puis le geste). Rend la phrase d'un refus, ou `null` quand c'est écrit.
   */
  const arrangeColumns = async (action: ArrangeAction, opts: { focus?: boolean } = {}): Promise<string | null> => {
    if (busy) return null;
    const all = board.board?.columns ?? [];
    const labelOf = (id: string) => all.find((c) => c.id === id)?.label ?? '';
    const plan = planArrangement({ all, visible: visibleBoard?.columns ?? [], chosen: archive.intakeId, unplaced: unplacedIds(scope), action });
    if (!plan.ok) {
      setLive(arrangeFailed(plan.message));
      toast.error(plan.message);
      return plan.message;
    }
    setBusy(true);
    let createdId: string | null = null;
    const known = new Set(all.map((c) => c.id));
    const result = await runArrangement(
      {
        intake: async (columnId, previousId, cardIds) => archive.setIntake(columnId, previousId, cardIds),
        rank: async (id, rank) => void (await call('board.updateColumn', { projectId: projectId, id, rank })),
        create: async (label, rank) => {
          const next = await call('board.createColumn', { projectId: projectId, viewKey: view.key, label, rank });
          createdId = next.columns.find((c) => !known.has(c.id))?.id ?? null;
          if (!createdId) throw new Error('La colonne ajoutée n’a pas été retrouvée.');
          return createdId;
        },
      },
      plan.steps,
    );
    setBusy(false);
    if (!result.ok) {
      const reason = result.error instanceof Error && result.error.message === COLUMN_RANK_OVERFLOW_MESSAGE ? result.error.message : toApiError(result.error).message;
      // La phrase dit l'état réel : quelle colonne reçoit maintenant les cartes nouvelles, et si la colonne créée est restée à la fin.
      const received = plan.keep ? intakeAfterSteps(plan.steps, result.done, createdId) : null;
      const labelNow = (id: string) => labelOf(id) || (action.kind === 'insert' && id === createdId ? action.label.trim() : '');
      let message = !plan.keep || received === null ? arrangeFailed(reason) : received === plan.keep ? arrangeFailedAfterIntake(labelOf(plan.keep), reason) : arrangeFailedIntakeMoved(labelNow(received), labelOf(plan.keep), reason);
      if (action.kind === 'insert' && createdId) message = `${message} ${insertedAtEnd(action.label.trim())}`;
      setLive(message);
      toast.error(message);
      return message;
    }
    const movedId = action.kind === 'move' ? action.id : createdId;
    const where = plan.after.map((id) => (id === CREATED ? (createdId ?? id) : id));
    const place = where.indexOf(movedId ?? '') + 1;
    const name = action.kind === 'move' ? labelOf(action.id) : action.label.trim();
    const first = action.kind === 'insert' ? columnInserted(name, action.side, labelOf(action.anchorId)) : columnPlace(name, place, where.length);
    setLive([first, plan.keep ? keptAsIntake(labelOf(plan.keep)) : null].filter(Boolean).join(' '));
    if (movedId && opts.focus !== false) focusUi(headerSelector(movedId));
    return null;
  };
  /** Déplace la colonne d'une place (menu ou clavier) ; au bord, une phrase le dit. Calculé sur l'ordre affiché à jour. */
  const moveNow = async (id: string, delta: -1 | 1, opts?: { focus?: boolean }): Promise<string | null> => {
    const target = neighbourPlacement(visibleIds, id, delta);
    if (!target) {
      setLive(delta < 0 ? NO_EDGE_LEFT : NO_EDGE_RIGHT);
      return null;
    }
    return arrangeColumns({ kind: 'move', id, anchorId: target.anchorId, side: target.side }, opts);
  };
  return { arrangeColumns, moveNow };
}
