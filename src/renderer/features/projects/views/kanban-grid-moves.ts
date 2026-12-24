/** Déplacer une carte dans le tableau regroupé (D-550) : au glisser, ou avec Alt + flèches ; Alt + Maj + haut ou bas change de ligne. */
import type { DragEvent, KeyboardEvent, RefObject } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import { dueWritten, type AxisContext } from '../../../../core/domain/board-axes';
import { dragCarriesColumn } from '../../../../core/domain/board-arrange';
import { formatDate } from '../../../components/dates';
import type { CardDrag, cardMoves } from './kanban-card-moves';
import { ARROWS } from './kanban-card-moves';
import { planFilteredDrop } from './kanban-filter';
import { cellLabel, changesBetween, publishChanges, type BoardGrid, type GridCell } from './kanban-grid';
import { announceEdge } from './kanban-messages';
import type { BoardScope } from './kanban-scope';
import { groupWrite } from './move-undo';

export const FIRST_LANE = (ref: string): string => `${ref} est déjà dans la première ligne ouverte.`;
/** Un groupe d'échéance couvre plusieurs jours : l'annonce dit celui qui est écrit. */
export const withDue = (label: string, date: string): string => `${label} (échéance le ${formatDate(date)})`;
export const LAST_LANE = (ref: string): string => `${ref} est déjà dans la dernière ligne ouverte.`;

/** Case d'où part un geste : une carte à plusieurs étiquettes est dessinée dans plusieurs lignes. */
export const cellOf = (el: Element): string | null => el.closest<HTMLElement>('[data-cell]')?.dataset.cell ?? null;

export interface GridTools {
  grid: BoardGrid;
  ctx: AxisContext;
  moves: ReturnType<typeof cardMoves>;
  drag: CardDrag;
  /** Case d'où la carte glissée est partie. */
  source: RefObject<string | null>;
  closedLanes: ReadonlySet<string>;
  /** Case de la carte du geste : le focus y revient (`use-board-focus.ts`). */
  cardCell: RefObject<{ id: string; cell: string } | null>;
}

export function gridMoves(scope: BoardScope, { grid, ctx, moves, drag, source, closedLanes, cardCell }: GridTools) {
  const { items, moveLocked, toast, setLive } = scope;
  const cells = grid.lanes.flatMap((l) => l.cells);

  /** Rend `false` quand rien ne bouge. */
  const moveTo = async (item: Item, from: GridCell, to: GridCell, index: number): Promise<boolean> => {
    const wanted = changesBetween(grid, item, from, to, ctx);
    if (!wanted.ok) {
      toast.error(`${item.ref} n’a pas été déplacée.`, [wanted.reason]);
      setLive(wanted.reason);
      return false;
    }
    const { changes } = wanted;
    try {
      const plan = planFilteredDrop(to.full, to.shown, item, index);
      if (plan.noop && changes.length === 0) return false;
      const column = grid.columns.find((c) => c.key === to.column)?.board ?? null;
      const due = dueWritten(item, changes, ctx);
      const label = cellLabel(grid, to);
      return await moves.commit({ item, column, plan, label: due === null ? label : withDue(label, due), fromLabel: cellLabel(grid, from), fields: Object.assign({}, ...changes.map((c) => c.fields ?? {})), also: changes.length > 0 ? groupWrite(changes, (card) => changesBetween(grid, card, from, to, ctx), (done) => publishChanges(scope.projectId, item.id, done)) : undefined });
    } catch (err) {
      moves.failure(err);
      return false;
    }
  };

  const onDragOverCell = (e: DragEvent<HTMLElement>, cell: GridCell) => {
    if (dragCarriesColumn(Array.from(e.dataTransfer.types))) return;
    e.preventDefault();
    drag.setOver(cell.key);
    const index = moves.indexAt(e.currentTarget, e.clientY, cell.shown);
    drag.setDrop((d) => (d && d.state === cell.key && d.index === index ? d : { state: cell.key, index }));
  };

  const onDropCell = (e: DragEvent<HTMLElement>, cell: GridCell) => {
    if (dragCarriesColumn(Array.from(e.dataTransfer.types))) return;
    e.preventDefault();
    drag.setOver(null);
    drag.setDrop(() => null);
    drag.pointerY.current = null;
    if (moveLocked) return;
    const id = e.dataTransfer.getData('text/plain') || drag.dragging;
    const item = items.find((i) => i.id === id);
    const holds = (c: GridCell) => c.shown.some((i) => i.id === id);
    const from = cells.find((c) => c.key === source.current && holds(c)) ?? cells.find(holds);
    drag.setDragging(null);
    if (!item || !from) return;
    moves.byPointer();
    void moveTo(item, from, cell, moves.indexAt(e.currentTarget, e.clientY, cell.shown));
  };

  const onCardKey = (e: KeyboardEvent<HTMLElement>, item: Item) => {
    if (moveLocked || !e.altKey || e.ctrlKey || e.metaKey) return;
    const direction = ARROWS[e.key];
    const from = cells.find((c) => c.key === cellOf(e.currentTarget));
    if (!direction || !from) return;
    const vertical = direction === 'up' || direction === 'down';
    if (e.shiftKey && (!vertical || !grid.lanesAxis)) return;
    e.preventDefault();
    const begin = moves.startKeyMove();
    if (!begin) return;
    const step = direction === 'up' || direction === 'left' ? -1 : 1;
    const at = from.shown.findIndex((i) => i.id === item.id);
    const edge = () => setLive(announceEdge(direction === 'up' ? 'first' : direction === 'down' ? 'last' : direction, item.ref, cellLabel(grid, from)));
    let to: GridCell | undefined = from;
    let index = at + step;
    if (e.shiftKey) {
      const lanes = grid.lanes.filter((l) => !closedLanes.has(l.key));
      to = lanes[lanes.findIndex((l) => l.key === from.lane) + step]?.cells.find((c) => c.column === from.column);
      if (!to) return setLive(step < 0 ? FIRST_LANE(item.ref) : LAST_LANE(item.ref));
      index = to.shown.length;
    } else if (!vertical) {
      const row = grid.lanes.find((l) => l.key === from.lane)!.cells;
      to = row[row.indexOf(from) + step];
      if (!to) return edge();
      index = to.shown.length;
    } else if (index < 0 || index >= from.shown.length) return edge();
    const release = begin(item);
    cardCell.current = { id: item.id, cell: to.key };
    void moveTo(item, from, to, index).then((done) => {
      if (!done) cardCell.current = { id: item.id, cell: from.key };
      release(done);
    });
  };
  return { onDragOverCell, onDropCell, onCardKey };
}
