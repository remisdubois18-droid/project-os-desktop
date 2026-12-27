/** Fenêtres de la présentation du tableau et des cartes (D-551 à D-554) : affichage, mesures, réglages d'une colonne, menu d'une carte. */
import type { BoardFlowState, BoardLookState, BoardSavedView, BoardViewConfig } from '../../../../core/contracts/api/boards';
import type { Item } from '../../../../core/contracts/entities';
import type { WorkflowDef } from '../../../../core/contracts/method';
import type { AxisChoice } from '../../../../core/domain/board-axes';
import { extraFieldChoices, sumChoices, type BoardDisplay } from '../../../../core/domain/board-display';
import type { LabelRecord } from '../../../../core/domain/labels';
import { NO_LOOK } from '../../../../core/domain/board-look';
import { useToast } from '../../../components/toast';
import { projectWritable, teamRightNote } from '../../../../core/domain/project-writable';
import type { ProjectContext } from '../../types';
import { useLateSuccessors } from '../tasks/use-late-successors';
import { KanbanBoardsDialog } from './KanbanBoardsDialog';
import { KanbanCoverDialog, KanbanMoveDialog, KanbanQuickEdit } from './KanbanCardDialogs';
import { KanbanColumnLookDialog } from './KanbanColumnLookDialog';
import { KanbanDisplayDialog } from './KanbanDisplayDialog';
import { KanbanFlowDialog } from './KanbanFlowDialog';
import type { BoardScope } from './kanban-scope';
import type { BoardWindows, ShowWindow } from './use-board-windows';

export interface KanbanLookDialogsProps {
  ctx: ProjectContext;
  labels: readonly LabelRecord[];
  scope: BoardScope;
  open: BoardWindows;
  show: ShowWindow;
  look: BoardLookState | null;
  display: BoardDisplay;
  start: BoardDisplay;
  setDisplay: (next: BoardDisplay) => void;
  axes: readonly AxisChoice[];
  config: BoardViewConfig;
  onApplyView: (view: BoardSavedView) => void;
  flow: { state: BoardFlowState | null; failed: boolean };
  workflow: WorkflowDef | null;
  today: string;
  onOpenItem: (id: string) => void;
  onMove: (item: Item, columnKey: string, at: 'top' | 'bottom') => void;
}

export function KanbanLookDialogs({ ctx, labels, scope, open, show, look, display, start, setDisplay, axes, config, onApplyView, flow, workflow, today, onOpenItem, onMove }: KanbanLookDialogsProps) {
  const toast = useToast();
  const { projectId, view, def, items, columns, moveLocked } = scope;
  const sayLate = useLateSuccessors(projectId, def);
  const canPilot = projectWritable(ctx.project, 'pilotage');
  const column = columns.find((c) => c.key === open.lookFor);
  const card = open.card && items.find((i) => i.id === open.card!.itemId);
  const closeCard = () => show({ card: null });
  return (
    <>
      {open.display && (
        <KanbanDisplayDialog
          projectId={projectId}
          viewKey={view.key}
          display={display}
          onChange={setDisplay}
          start={start}
          axes={axes}
          fields={extraFieldChoices(def, view.typeKeys)}
          sums={sumChoices(def, view.typeKeys)}
          hasStates={workflow !== null}
          views={look?.views ?? []}
          config={config}
          canSave={canPilot && look !== null}
          removeNote={teamRightNote(ctx.project, 'pilotage', 'delete')}
          onApply={onApplyView}
          onClose={() => show({ display: false })}
        />
      )}
      {open.boards && canPilot && <KanbanBoardsDialog ctx={ctx} viewKey={view.key} labels={labels} onClose={() => show({ boards: false })} />}
      {open.flow && workflow && <KanbanFlowDialog cards={flow.state?.cards ?? null} failed={flow.failed} states={workflow.states} items={items} today={today} onOpen={(id) => (show({ flow: false }), onOpenItem(id))} onClose={() => show({ flow: false })} />}
      {column && canPilot && <KanbanColumnLookDialog projectId={projectId} viewKey={view.key} column={column} look={look?.columns.find((c) => c.columnId === column.key) ?? NO_LOOK} onClose={() => show({ lookFor: null })} />}
      {card && !moveLocked && open.card!.kind === 'edit' && (
        <KanbanQuickEdit
          item={card}
          def={def}
          onClose={closeCard}
          onSaved={(dates) => {
            closeCard();
            toast.success(`${card.ref} est enregistrée`);
            if (dates) sayLate([card.id]);
          }}
        />
      )}
      {card && !moveLocked && open.card!.kind === 'move' && (
        <KanbanMoveDialog
          item={card}
          columns={columns.filter((c) => !c.provisional)}
          current={columns.find((c) => c.cards.some((i) => i.id === card.id))?.key ?? ''}
          onClose={closeCard}
          onMove={(key, at) => {
            closeCard();
            onMove(card, key, at);
          }}
        />
      )}
      {card && !moveLocked && open.card!.kind === 'cover' && <KanbanCoverDialog item={card} cover={look?.covers.find((c) => c.itemId === card.id)} onClose={closeCard} onSaved={closeCard} />}
    </>
  );
}
