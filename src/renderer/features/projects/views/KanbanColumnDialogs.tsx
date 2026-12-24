/** Fenêtres ouvertes sur une colonne du tableau Kanban (RCI-10) : « Colonnes », limite, tout archiver ou déplacer, trier, copier, insérer. */
import { findType, roleDate } from '../../../../core/domain/method-model';
import { itemRightNote, projectWritable } from '../../../../core/domain/project-writable';
import type { ProjectContext } from '../../types';
import type { ArrangeAction } from '../../../../core/domain/board-arrange';
import type { columnGestures } from './kanban-column-gestures';
import type { BoardScope, DoneColumn } from './kanban-scope';
import { KanbanColumnsPanel } from './KanbanColumnsPanel';
import { KanbanCopyColumnDialog } from './KanbanCopyColumnDialog';
import { InsertColumnDialog } from './KanbanFoldedColumn';
import { KanbanLimitDialog } from './KanbanLimitDialog';
import { ArchiveAllDialog, MoveAllDialog } from './KanbanMoveAllDialog';
import { KanbanSortDialog } from './KanbanSortDialog';
import type { BoardWindows, ShowWindow } from './use-board-windows';
import type { BoardWork } from './use-board-work';
import type { SortState } from './use-sort-state';
import { groupedMoveSplit, shownPlacements } from './use-status-follow';

export interface KanbanColumnDialogsProps {
  project: ProjectContext['project'];
  scope: BoardScope;
  open: BoardWindows;
  show: ShowWindow;
  work: BoardWork;
  sort: SortState;
  gestures: ReturnType<typeof columnGestures>;
  arrangeColumns: (action: ArrangeAction) => Promise<string | null>;
  moveByKey: (id: string, delta: -1 | 1, opts?: { focus?: boolean }) => Promise<boolean>;
  arrangeable: boolean;
  filtering: boolean;
  /** Seule la condition de la vue cache des cartes (D-597). */
  byView: boolean;
  /** Cartes qui comptent dans la limite de la colonne ; `doneIn` : celles qui n'y comptent pas. */
  countedIn: (col: DoneColumn) => number;
  doneIn: (col: DoneColumn) => number;
}

export function KanbanColumnDialogs({ project, scope, open, show, work, sort, gestures, arrangeColumns, moveByKey, arrangeable, filtering, byView, countedIn, doneIn }: KanbanColumnDialogsProps) {
  const { projectId, view, def, board, visibleBoard, items, statusLayout, intakeKey, archive, columns } = scope;
  // Une colonne retirée par ailleurs referme la fenêtre ouverte sur elle.
  const at = (key: string | null | undefined): DoneColumn | undefined => (key === null || key === undefined ? undefined : columns.find((c) => c.key === key));
  const limited = at(open.limitFor);
  const bulk = at(open.bulk?.columnId);
  const sorted = at(sort.columnId);
  const copied = at(sort.copyId);
  const insertAt = open.insertAt;
  const anchor = at(insertAt?.anchorId);
  return (
    <>
      {open.panel && arrangeable && (
        <KanbanColumnsPanel
          projectId={projectId}
          viewKey={view.key}
          columns={visibleBoard?.columns ?? []}
          placements={shownPlacements(items, visibleBoard?.placements ?? [], statusLayout)}
          allColumns={board.board?.columns ?? []}
          onMove={(id, delta) => moveByKey(id, delta, { focus: false })}
          items={items}
          intakeId={intakeKey}
          {...(archive.ready && !archive.failed && projectWritable(project, 'pilotage', 'delete') ? { onArchive: archive.archiveColumn } : {})}
          onClose={() => show({ panel: false })}
        />
      )}
      {limited && (
        <KanbanLimitDialog
          projectId={projectId}
          viewKey={view.key}
          columnKey={limited.key}
          label={limited.label}
          current={limited.limit ?? null}
          cards={countedIn(limited)}
          notCounted={doneIn(limited)}
          onClose={() => show({ limitFor: null })}
          onState={() => board.reload()}
        />
      )}
      {bulk && open.bulk?.kind === 'archive' && (
        <ArchiveAllDialog label={bulk.label} count={bulk.cards.length} busy={work.bulk} onConfirm={() => void gestures.confirmArchiveAll(bulk)} onClose={gestures.closeBulk} />
      )}
      {bulk && open.bulk?.kind === 'move' && (
        <MoveAllDialog
          label={bulk.label}
          count={bulk.cards.length}
          addedTo={(id) => bulk.cards.filter((c) => !bulk.done.has(c.id) && groupedMoveSplit([c], id, statusLayout).kept === 0).length}
          keptBy={(id) => groupedMoveSplit(bulk.cards, id, statusLayout).kept}
          destinations={columns.filter((c) => c.key !== bulk.key && !c.provisional).map((c) => ({ id: c.key, label: c.label, counted: countedIn(c), limit: c.limit }))}
          busy={work.bulk}
          onConfirm={(toKey) => void gestures.confirmMoveAll(bulk, toKey)}
          onClose={gestures.closeBulk}
        />
      )}
      {sorted && (
        <KanbanSortDialog
          label={sorted.label}
          cards={sorted.cards.map((i) => ({ id: i.id, ref: i.ref, typeKey: i.typeKey, title: i.title, createdAt: i.createdAt, due: roleDate(findType(def, i.typeKey), i.fields, 'due', 'date') }))}
          filtering={filtering}
          byView={byView}
          busy={work.sorting}
          error={work.sortError}
          onConfirm={(kind) => void gestures.confirmSort(sorted, kind)}
          onClose={gestures.closeSort}
        />
      )}
      {copied && (
        <KanbanCopyColumnDialog
          label={copied.label}
          cardCount={copied.cards.length}
          cardsNote={copied.cards.map((i) => itemRightNote(project, def, i.typeKey)).find((n) => n !== null) ?? null}
          filtering={filtering}
          byView={byView}
          busy={work.copying}
          error={work.copyError}
          onConfirm={(choice) => void gestures.confirmCopy(copied, choice)}
          onClose={gestures.closeCopy}
        />
      )}
      {insertAt && anchor && (
        <InsertColumnDialog
          side={insertAt.side}
          anchorLabel={anchor.label}
          busy={work.arranging}
          onClose={() => show({ insertAt: null })}
          onSubmit={async (name) => {
            const refused = await arrangeColumns({ kind: 'insert', label: name, anchorId: anchor.key, side: insertAt.side });
            if (refused === null) show({ insertAt: null });
            return refused;
          }}
        />
      )}
    </>
  );
}
