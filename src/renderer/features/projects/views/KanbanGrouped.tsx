/**
 * Tableau regroupé (D-550) : une rangée d'en-têtes, puis une ligne par groupe, à ouvrir ou refermer. Les cartes, leurs gestes et leurs menus
 * sont ceux du tableau de départ.
 */
import type { DragEvent } from 'react';
import type { ColumnMenuKey } from '../../../../core/domain/board-menu';
import { Avatar } from '../../../components/Avatar';
import { Sign } from '../../../components/icons';
import { plural } from '../../../components/text';
import { INTAKE_ALREADY } from './kanban-archive-messages';
import type { BoardGrid, GridCell, GridColumn, GridLane } from './kanban-grid';
import type { ShownColumn } from './kanban-scope';
import { KanbanCardList, type KanbanCardListProps } from './KanbanColumn';
import { KanbanColumnHeader } from './KanbanColumnHeader';
import { KanbanColumnMenu } from './KanbanColumnMenu';
import { KanbanColumnNote, type ColumnLookNote } from './KanbanColumnNote';
import { KanbanLabelChip } from './KanbanLabelChips';
import { KanbanQuickAdd, type KanbanQuickAddProps } from './KanbanQuickAdd';

export interface KanbanGroupedProps {
  grid: BoardGrid;
  closed: ReadonlySet<string>;
  onToggleLane: (key: string) => void;
  /** Ce que toutes les cases partagent avec les cartes. */
  cards: Pick<KanbanCardListProps, 'common' | 'factsOf' | 'cellsOf' | 'on' | 'dragging' | 'pinned'>;
  limitOf: (cell: string) => number;
  onMore: (cell: string) => void;
  over: string | null;
  lineAt: (cell: string) => number | null;
  onDragOver: (e: DragEvent<HTMLElement>, cell: GridCell) => void;
  onDragLeave: (e: DragEvent<HTMLElement>, cell: GridCell) => void;
  onDrop: (e: DragEvent<HTMLElement>, cell: GridCell) => void;
  /** Colonnes du tableau : cartes terminées, menu, réglages, statut qui bloque. */
  doneIn: (col: ShownColumn) => number;
  menuKeysOf: (col: ShownColumn) => ColumnMenuKey[];
  onEntry: (columnKey: string, key: ColumnMenuKey) => void;
  intakeKey: string | null;
  lookOf: (col: GridColumn) => ColumnLookNote;
  isBlocking: (col: ShownColumn) => boolean;
  /** Ajout d'une carte dans la case ; `null` : rien ne s'y crée. */
  quickAddOf: (cell: GridCell) => Omit<KanbanQuickAddProps, 'readOnly'> | null;
}

function LaneName({ grid, lane }: { grid: BoardGrid; lane: GridLane }) {
  if (lane.color) return <KanbanLabelChip label={{ name: lane.label, color: lane.color }} />;
  return (
    <>
      {grid.lanesAxis === 'person' && <Avatar name={lane.key === 'none' ? null : lane.label} />}
      <span>{lane.label}</span>
    </>
  );
}

export function KanbanGrouped({ grid, closed, onToggleLane, cards, limitOf, onMore, over, lineAt, onDragOver, onDragLeave, onDrop, doneIn, menuKeysOf, onEntry, intakeKey, lookOf, isBlocking, quickAddOf }: KanbanGroupedProps) {
  const columnName = new Map(grid.columns.map((c) => [c.key, c.label]));
  const shownCount = new Set(grid.columns.flatMap((c) => c.shown.map((i) => i.id))).size;
  if (grid.columns.length === 0 || grid.lanes.length === 0) return <p className="muted kanban-grid-empty">Aucun groupe n’a de carte.</p>;
  return (
    <>
      {grid.columns.map((col) => {
        const look = lookOf(col);
        const keys = col.board ? menuKeysOf(col.board) : [];
        return (
          <div key={col.key} className={`kanban-col kanban-grid-head${col.board && isBlocking(col.board) ? ' is-blocking' : ''}`} data-column-id={col.key} {...(look.color ? { 'data-column-color': look.color } : {})}>
            <KanbanColumnHeader
              label={col.label}
              count={col.shown.length}
              {...(col.board ? { total: col.board.cards.length, done: doneIn(col.board), limit: col.board.limit ?? null } : {})}
              {...(keys.length > 0 ? { menu: <KanbanColumnMenu label={col.label} keys={keys} onSelect={(key) => onEntry(col.key, key)} disabled={col.key === intakeKey ? { intake: INTAKE_ALREADY } : {}} /> } : {})}
            />
            <KanbanColumnNote look={look} />
          </div>
        );
      })}
      {grid.lanes.map((lane) => {
        const open = !closed.has(lane.key);
        return (
          <div key={lane.key} className="kanban-lane" role="group" aria-label={lane.label || 'Cartes'} data-lane={lane.key}>
            {grid.lanesAxis && (
              <div className="kanban-lane-head">
                <button type="button" aria-expanded={open} data-testid="kanban-lane-toggle" onClick={() => onToggleLane(lane.key)}>
                  <Sign kind={open ? 'open' : 'closed'} />
                  <LaneName grid={grid} lane={lane} />
                  <span className="kanban-lane-count small muted">{plural(lane.shown.length, 'carte', 'cartes')}</span>
                </button>
              </div>
            )}
            {open &&
              lane.cells.map((cell) => {
                const add = quickAddOf(cell);
                return (
                  <section
                    key={cell.key}
                    className={`kanban-col kanban-cell${over === cell.key ? ' drop-target' : ''}`}
                    aria-label={[columnName.get(cell.column), lane.label].filter(Boolean).join(', ')}
                    data-cell={cell.key}
                    onDragOver={(e) => onDragOver(e, cell)}
                    onDragLeave={(e) => onDragLeave(e, cell)}
                    onDrop={(e) => onDrop(e, cell)}
                  >
                    <KanbanCardList {...cards} columnKey={cell.column} shown={cell.shown} limit={limitOf(cell.key)} onMore={() => onMore(cell.key)} lineAt={lineAt(cell.key)} />
                    {add && <KanbanQuickAdd {...add} readOnly={false} />}
                  </section>
                );
              })}
          </div>
        );
      })}
      {grid.spread && grid.lanes.reduce((n, l) => n + l.shown.length, 0) > shownCount && <p className="small muted kanban-grid-empty">{grid.lanesAxis === 'label' ? 'Une carte à plusieurs étiquettes paraît dans plusieurs lignes.' : 'Une carte qui cite plusieurs personnes paraît dans plusieurs lignes.'}</p>}
    </>
  );
}
