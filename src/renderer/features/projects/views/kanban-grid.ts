/**
 * Tableau regroupé (D-550, UC-16) : les cartes du tableau rangées en lignes, et au besoin sous d'autres colonnes que les siennes. Fonctions
 * pures : la grille à dessiner, et ce qu'un dépôt dans une de ses cases change sur la carte.
 */
import type { Item } from '../../../../core/contracts/entities';
import { axisGroups, groupKeysOf, mergeChanges, planAxisChange, type AxisCard, type AxisChange, type AxisContext, type AxisGroup, type BoardAxis } from '../../../../core/domain/board-axes';
import type { CallFn } from '../../../api/client';
import { orderColumn } from './kanban-order';
import type { ShownColumn } from './kanban-scope';
import { publishLabelPosed } from './rules-events';

export interface GridColumn extends AxisGroup {
  /** Colonne du tableau ; `null` : groupe d'un autre axe. */
  board: ShownColumn | null;
  shown: Item[];
}

export interface GridCell {
  key: string;
  lane: string;
  column: string;
  /** Suite où la place se calcule : la colonne du tableau entière, ou toutes ses cartes sous un autre axe. */
  full: Item[];
  /** Cartes dessinées dans la case, filtre compris. */
  shown: Item[];
}

export interface GridLane extends AxisGroup {
  shown: Item[];
  cells: GridCell[];
}

export interface BoardGrid {
  lanesAxis: BoardAxis | null;
  columnsAxis: BoardAxis | null;
  columns: GridColumn[];
  /** Une seule ligne, sans titre, quand seules les colonnes changent. */
  lanes: GridLane[];
}

const ALL = '';
export const cellKey = (lane: string, column: string): string => JSON.stringify([lane, column]);

export function buildGrid(args: { shownColumns: readonly ShownColumn[]; lanes: BoardAxis | null; columns: BoardAxis | null; hideEmpty: boolean; ctx: AxisContext }): BoardGrid {
  const { shownColumns, hideEmpty, ctx } = args;
  const full = orderColumn(shownColumns.flatMap((c) => c.cards));
  const shown = orderColumn(shownColumns.flatMap((c) => c.shown));
  const inGroup = (axis: BoardAxis) => {
    const keys = new Map(shown.map((i) => [i.id, groupKeysOf(axis, i, ctx)]));
    return (key: string) => shown.filter((i) => keys.get(i.id)!.includes(key));
  };
  const split = (axis: BoardAxis) => {
    const of = inGroup(axis);
    return axisGroups(axis, ctx)
      .map((g) => ({ ...g, shown: of(g.key) }))
      .filter((g) => !hideEmpty || g.shown.length > 0);
  };
  const columns: GridColumn[] = args.columns ? split(args.columns).map((g) => ({ ...g, board: null })) : shownColumns.map((c) => ({ key: c.key, label: c.label, board: c, shown: c.shown }));
  const lanes = args.lanes ? split(args.lanes) : [{ key: ALL, label: '', shown }];
  return {
    lanesAxis: args.lanes,
    columnsAxis: args.columns,
    columns,
    lanes: lanes.map((lane) => {
      const own = new Set(lane.shown.map((i) => i.id));
      return { ...lane, cells: columns.map((c) => ({ key: cellKey(lane.key, c.key), lane: lane.key, column: c.key, full: c.board?.cards ?? full, shown: c.shown.filter((i) => own.has(i.id)) })) };
    }),
  };
}

/** Changements d'une carte qui passe d'une case à une autre ; `reason` : la phrase qui dit pourquoi elle ne peut pas y aller. */
export function changesBetween(grid: BoardGrid, card: AxisCard, from: Pick<GridCell, 'lane' | 'column'>, to: Pick<GridCell, 'lane' | 'column'>, ctx: AxisContext): { ok: true; changes: AxisChange[] } | { ok: false; reason: string } {
  const lane = grid.lanesAxis ? planAxisChange(grid.lanesAxis, card, from.lane, to.lane, ctx) : { ok: true as const, change: null };
  if (!lane.ok) return lane;
  const column = grid.columnsAxis ? planAxisChange(grid.columnsAxis, card, from.column, to.column, ctx) : { ok: true as const, change: null };
  if (!column.ok) return column;
  return { ok: true, changes: mergeChanges(lane.change, column.change) };
}

/** Case d'où part une carte neuve : son type est connu, le reste (phase en cours, valeur de départ d'un champ) est à écrire. */
export function startCell(grid: BoardGrid, typeKey: string): Pick<GridCell, 'lane' | 'column'> {
  const at = (axis: BoardAxis | null) => (axis === 'type' ? `=${typeKey}` : '');
  return { lane: at(grid.lanesAxis), column: at(grid.columnsAxis) };
}

/** Nom d'une case, pour l'annonce : « En cours, Camille Renard ». */
export function cellLabel(grid: BoardGrid, cell: Pick<GridCell, 'lane' | 'column'>): string {
  const name = (groups: readonly AxisGroup[], key: string) => groups.find((g) => g.key === key)?.label ?? '';
  return [name(grid.columns, cell.column), name(grid.lanes, cell.lane)].filter(Boolean).join(', ');
}

/** Une fois le lot validé : une étiquette posée par le geste réveille les règles de la personne, comme depuis la fenêtre « Étiquettes ». */
export function publishChanges(projectId: string, itemId: string, changes: readonly AxisChange[]): void {
  for (const c of changes) if (c.attach) publishLabelPosed(projectId, itemId, c.attach);
}

/** Écrit les changements sur la carte, dans le lot du geste ; rend la carte telle qu'elle est après. */
export async function writeChanges(call: CallFn, item: Item, changes: readonly AxisChange[]): Promise<Item> {
  let now = item;
  for (const c of changes) {
    if (c.fields || c.phase !== undefined) now = await call('items.update', { id: item.id, rev: now.rev, ...(c.fields ? { fields: c.fields } : {}), ...(c.phase !== undefined ? { phase: c.phase } : {}) });
    if (c.detach) await call('label.detach', { itemId: item.id, labelId: c.detach });
    if (c.attach) await call('label.attach', { itemId: item.id, labelId: c.attach });
  }
  return now;
}
