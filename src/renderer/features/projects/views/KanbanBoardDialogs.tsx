/** Fenêtres du tableau Kanban entier (RCI-10) : étiquettes, archive, clôture, copie, modèle, impression, export, règles, automatismes, modèles de carte. */
import type { LabelState } from '../../../../core/contracts/api/labels';
import type { Item } from '../../../../core/contracts/entities';
import { itemRightNote, projectWritable, teamRightNote } from '../../../../core/domain/project-writable';
import { rulesReach } from '../../../../core/domain/automation-rules';
import { addWouldExceed } from '../../../../core/domain/board-limits';
import { ExportProjectPanel } from '../../../components/ExportProjectPanel';
import { EXPORT_CLOSE, EXPORT_TITLE } from '../../../components/export-project-messages';
import { Button, Modal } from '../../../components/ui';
import { useNavigation } from '../../../shell/navigation';
import type { ProjectContext } from '../../types';
import { AutomationsDialog } from './AutomationsDialog';
import type { columnGestures } from './kanban-column-gestures';
import type { BoardScope, DoneColumn } from './kanban-scope';
import { fromTemplateLimit } from './kanban-template-messages';
import { ArchivePanel } from './KanbanArchivePanel';
import { ClosureEntryDialogs } from './KanbanBoardMenu';
import { KanbanCopyBoardDialog } from './KanbanCopyBoardDialog';
import { KanbanLabelsDialog } from './KanbanLabelsDialog';
import { KanbanLimitConfirm } from './KanbanLimitDialog';
import { KanbanModelDialog } from './KanbanModelDialog';
import { KanbanPrintDialog } from './KanbanPrintDialog';
import { KanbanRulesDialog } from './KanbanRulesDialog';
import { KanbanTemplateLayer } from './KanbanTemplatesDialog';
import type { useAutomations } from './use-automations';
import type { BoardFocus } from './use-board-focus';
import type { BoardWindows, ShowWindow } from './use-board-windows';
import type { useClosureEntry } from './use-closure-entry';
import type { LabelsUiState } from './use-labels-state';
import type { LimitGuard } from './use-limit-guard';
import type { useRulesState } from './use-rules-state';
import type { useTemplatesState } from './use-templates-state';

export interface KanbanBoardDialogsProps {
  ctx: ProjectContext;
  scope: BoardScope;
  open: BoardWindows;
  show: ShowWindow;
  focus: BoardFocus;
  guard: LimitGuard;
  gestures: ReturnType<typeof columnGestures>;
  labels: LabelsUiState;
  onLabelsState: (next: LabelState) => void;
  onLabelsAnnounce: (text: string) => void;
  closure: ReturnType<typeof useClosureEntry>;
  rules: ReturnType<typeof useRulesState>;
  automations: ReturnType<typeof useAutomations>;
  templates: ReturnType<typeof useTemplatesState>;
  countedIn: (col: DoneColumn) => number;
  hiddenCards: number;
  /** Le filtre actif masque cette carte. */
  hiddenByFilter: (item: Item) => boolean;
}

export function KanbanBoardDialogs({ ctx, scope, open, show, focus, guard, gestures, labels, onLabelsState, onLabelsAnnounce, closure, rules, automations, templates, countedIn, hiddenCards, hiddenByFilter }: KanbanBoardDialogsProps) {
  const { navigate } = useNavigation();
  const { projectId, view, def, board, visibleBoard, allItems, archive, columns, shownColumns, intakeKey, moveLocked } = scope;
  const { labelsFor } = open;
  const cardCount = columns.reduce((n, c) => n + c.cards.length, 0);
  const backToMenu = () => focus.focusUi('[data-testid="kanban-board-menu"]');
  const closeBoard = () => {
    show({ board: null });
    backToMenu();
  };
  return (
    <>
      {(labelsFor || open.labelsProject) && labels.state && (
        <KanbanLabelsDialog
          {...(labelsFor ? { item: { id: labelsFor.id, ref: labelsFor.ref } } : {})}
          projectId={projectId}
          state={labels.state}
          canEdit={labels.canEdit}
          project={ctx.project}
          onClose={() => {
            // La carte de la fenêtre peut être sortie du filtre par la pose : sa pastille n'existe plus, le focus va au bouton « Filtrer ».
            const gone = labelsFor !== null && hiddenByFilter(labelsFor);
            show({ labelsFor: null, labelsProject: false });
            if (gone) setTimeout(focus.focusFilter, 0);
          }}
          onState={onLabelsState}
          onAnnounce={onLabelsAnnounce}
        />
      )}
      {open.archive && (
        <ArchivePanel
          cards={archive.cards}
          items={allItems}
          columns={[...(visibleBoard?.columns ?? [])].sort((a, b) => (a.id === intakeKey ? -1 : b.id === intakeKey ? 1 : 0)).map((c) => ({ id: c.id, label: c.label }))}
          allColumns={(board.board?.columns ?? []).map((c) => ({ id: c.id, label: c.label }))}
          archivedColumns={archive.columns}
          onRestoreColumn={archive.restoreColumn}
          ready={archive.ready}
          failed={archive.failed}
          readOnly={!projectWritable(ctx.project)}
          restoreNote={(typeKey) => itemRightNote(ctx.project, def, typeKey, 'delete')}
          columnNote={teamRightNote(ctx.project, 'pilotage', 'delete')}
          onRestore={archive.restore}
          limitNote={gestures.restoredLimitNote}
          onClose={gestures.closeArchivePanel}
        />
      )}
      <ClosureEntryDialogs ctx={ctx} entry={closure} />
      {open.board === 'copy' && <KanbanCopyBoardDialog project={ctx.project} view={view} types={def.objectTypes} cardCount={cardCount} onClose={closeBoard} onOpen={(id) => navigate({ kind: 'project', projectId: id, tab: 'view:kanban' })} />}
      {open.board === 'model' && <KanbanModelDialog project={ctx.project} view={view} types={def.objectTypes} cardCount={cardCount} onClose={closeBoard} />}
      {open.board === 'print' && (
        <KanbanPrintDialog
          project={ctx.project}
          view={view}
          columns={shownColumns.filter((c) => !c.provisional).map((c) => ({ label: c.label, ids: c.shown.map((i) => i.id) }))}
          hiddenCount={hiddenCards}
          onClose={closeBoard}
        />
      )}
      {open.board === 'export' && (
        <Modal title={EXPORT_TITLE} onClose={closeBoard} footer={<Button onClick={closeBoard}>{EXPORT_CLOSE}</Button>}>
          <ExportProjectPanel projectId={projectId} projectName={ctx.project.name} focusSubmit />
        </Modal>
      )}
      {open.rules && (
        <KanbanRulesDialog
          asideNote={teamRightNote(ctx.project, 'pilotage', 'delete')}
          ui={rules}
          reach={rulesReach(def.objectTypes, view.typeKeys)}
          onFlows={() => {
            show({ rules: false });
            ctx.showTab('flows');
          }}
          onClose={() => {
            show({ rules: false });
            backToMenu();
          }}
        />
      )}
      {open.automations && <AutomationsDialog ui={automations} onClose={() => show({ automations: false })} editorBoard={automations.board} canManage={projectWritable(ctx.project, 'pilotage')} asideNote={teamRightNote(ctx.project, 'pilotage', 'delete')} />}
      <KanbanTemplateLayer
        open={open.templates}
        onClose={() => show({ templates: null })}
        state={templates}
        def={def}
        view={view}
        projectId={projectId}
        locked={moveLocked}
        project={ctx.project}
        columnInfo={(key) => {
          const col = columns.find((c) => c.key === key);
          if (!col) return null;
          const counted = countedIn(col);
          return { label: col.label, first: key === (intakeKey ?? columns[0]?.key), limitNote: col.limit !== undefined && addWouldExceed(counted, col.limit, false) ? fromTemplateLimit(col.label, counted, col.limit) : null };
        }}
        hiddenByFilter={hiddenByFilter}
      />
      {guard.pending !== null && <KanbanLimitConfirm sentence={guard.pending} onConfirm={() => guard.answer(true)} onCancel={() => guard.answer(false)} />}
    </>
  );
}
