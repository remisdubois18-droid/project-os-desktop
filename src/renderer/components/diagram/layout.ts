/**
 * Disposition automatique d'un schéma (chantier SCHEMAS) par dagre, de gauche à droite : arbre de la carte d'idées, flux de
 * la procédure. Un organigramme se dispose ici même, de haut en bas. dagre est déterministe : les positions calculées sont **rangées dans le modèle** (`x`, `y`), pour que l'export
 * du noyau dessine ce que l'écran montre. Couloirs d'une procédure : l'abscisse vient de dagre (l'ordre du flux), l'ordonnée
 * est recalculée pour que chaque couloir soit une bande horizontale, dans l'ordre des couloirs, sans chevauchement.
 * Seul ce dossier importe dagre (`scripts/dependency-scopes.mjs`).
 */
import dagre from '@dagrejs/dagre';
import { printedTextSize } from '../../../core/documents/diagram-sheets';
import { aroundSteps, DIAGRAM_LIMITS, diagramVersionOf, isTreeKind, LANE_HEADER, LANE_PADDING, nodeBox, type DiagramModel } from '../../../core/diagrams';
import { pushTo } from '../../../core/domain/grouping';

const NODE_SEP = 24;
const RANK_SEP = 80;
/** Organigramme : entre un responsable et son équipe. */
const LEVEL_SEP = 56;
/** Largeur d'une rangée d'équipe : une quarantaine de personnes. */
const MAX_ROW = 9_000;
const STACK_GAP = 16;
/** Clé du groupe des nœuds sans couloir (aucun identifiant de couloir ne peut valoir une chaîne vide). */
const NO_LANE = '';

/** Organigramme : chaque équipe sous son responsable, dans l'ordre du plan (dagre ne garantit pas cet ordre). */
function layoutOrgChart(model: DiagramModel): DiagramModel {
  const ids = new Set(model.nodes.map((n) => n.id));
  const teams = new Map<string, DiagramModel['nodes']>();
  const tops: DiagramModel['nodes'] = [];
  for (const n of model.nodes) {
    if (n.parent === undefined || !ids.has(n.parent)) tops.push(n);
    else pushTo(teams, n.parent, n);
  }
  // Chaque personne et son équipe forment un bloc ; les blocs d'une équipe se suivent, sur plusieurs rangées quand elle est très large.
  type Row = { members: DiagramModel['nodes']; w: number; h: number };
  type Block = { w: number; h: number; rows: Row[] };
  const blocks = new Map<string, Block>();
  const rowsOf = (team: DiagramModel['nodes']): Row[] => {
    const rows: Row[] = [];
    for (const member of team) {
      const b = measure(member);
      const row = rows.at(-1);
      if (row && row.w + NODE_SEP + b.w <= MAX_ROW) {
        row.members.push(member);
        row.w += NODE_SEP + b.w;
        row.h = Math.max(row.h, b.h);
      } else rows.push({ members: [member], w: b.w, h: b.h });
    }
    return rows;
  };
  const measure = (n: DiagramModel['nodes'][number]): Block => {
    const { w, h } = nodeBox(model, n);
    const rows = rowsOf(teams.get(n.id) ?? []);
    const block = { w: Math.max(w, ...rows.map((r) => r.w)), h: h + rows.reduce((sum, r) => sum + LEVEL_SEP + r.h, 0), rows };
    blocks.set(n.id, block);
    return block;
  };
  const at = new Map<string, { x: number; y: number }>();
  const placeRow = (row: Row, left: number, y: number): void => {
    let next = left;
    for (const member of row.members) {
      const block = blocks.get(member.id)!;
      const { w, h } = nodeBox(model, member);
      at.set(member.id, { x: Math.round(next + (block.w - w) / 2), y: Math.round(y) });
      let under = y + h + LEVEL_SEP;
      for (const r of block.rows) {
        placeRow(r, next + (block.w - r.w) / 2, under);
        under += r.h + LEVEL_SEP;
      }
      next += block.w + NODE_SEP;
    }
  };
  let y = 0;
  for (const row of rowsOf(tops)) {
    placeRow(row, 0, y);
    y += row.h + LEVEL_SEP;
  }
  return { ...model, nodes: model.nodes.map((n) => ({ ...n, ...at.get(n.id) })) };
}

/** Un dessin démesuré est resserré : au-delà de la borne des positions, il ne s'enregistrerait plus. */
function withinBounds(model: DiagramModel): DiagramModel {
  const far = model.nodes.reduce((max, n) => Math.max(max, Math.abs(n.x), Math.abs(n.y)), 0);
  if (far <= DIAGRAM_LIMITS.coord) return model;
  const ratio = DIAGRAM_LIMITS.coord / far;
  return { ...model, nodes: model.nodes.map((n) => ({ ...n, x: Math.trunc(n.x * ratio), y: Math.trunc(n.y * ratio) })) };
}

/**
 * `down` : procédure de haut en bas (D-961) ; sans effet quand elle a des couloirs, qui sont des bandes couchées. `rows` : procédure à couloirs
 * sur plusieurs rangées (D-1423), assez pour bien remplir une page. Dans une procédure, une flèche qui passerait derrière une autre étape
 * devient à angle droit et la contourne (D-1276).
 */
export const layoutDiagram = (model: DiagramModel, way: 'across' | 'down' | 'rows' = 'across'): DiagramModel => layoutRows(model, way).model;

/** La disposition, et son nombre de rangées : l'écran le dit. */
export function layoutRows(model: DiagramModel, way: 'across' | 'down' | 'rows'): Laid {
  const laid = arrange(model, way);
  const placed = withinBounds(laid.model);
  return { model: placed.kind === 'procedure' ? aroundSteps(placed) : placed, rows: laid.rows };
}

export interface Laid {
  model: DiagramModel;
  rows: number;
}
const inOneRow = (model: DiagramModel): Laid => ({ model, rows: 1 });

/** Entre deux rangées : la flèche qui passe de l'une à l'autre s'y voit. */
const ROW_GAP = 40;
const MAX_ROWS = 12;

type Placed = DiagramModel['nodes'][number];
interface Column {
  left: number;
  right: number;
  nodes: Placed[];
}
interface LaneRow {
  columns: Column[];
  w: number;
  h: number;
}

/** Colonnes coupées en rangées dont aucune ne dépasse cette largeur. */
function cut(columns: readonly Column[], most: number): Column[][] {
  const rows: Column[][] = [];
  for (const c of columns) {
    const row = rows.at(-1);
    if (row && c.right - row[0]!.left <= most) row.push(c);
    else rows.push([c]);
  }
  return rows;
}

/** Hauteur d'une colonne dans un couloir : ses étapes empilées. */
const stackHeight = (model: DiagramModel, nodes: readonly Placed[]): number => nodes.reduce((h, n) => h + nodeBox(model, n).h + STACK_GAP, -STACK_GAP);

/**
 * Procédure à couloirs : l'abscisse vient de dagre, l'ordonnée est refaite pour que chaque couloir soit une bande, dans l'ordre des couloirs
 * puis les étapes sans couloir. `several` : le nombre de rangées qui se lit le mieux sur une page couchée ; chaque rangée reprend les couloirs
 * qui y ont une étape.
 */
function layoutLanes(model: DiagramModel, columns: Column[], several: boolean): Laid {
  const order = [...(model.lanes ?? []).map((l) => l.id), NO_LANE];
  const laneOf = (n: Placed) => (n.lane !== undefined && order.includes(n.lane) ? n.lane : NO_LANE);
  const stacks = new Map(columns.map((c) => [c, new Map(order.map((lane) => [lane, c.nodes.filter((n) => laneOf(n) === lane)]))]));
  const heightOf = (row: readonly Column[], lane: string) => Math.max(0, ...row.map((c) => stackHeight(model, stacks.get(c)!.get(lane)!)));
  const sized = (list: Column[][]): LaneRow[] =>
    list.map((row) => ({
      columns: row,
      w: row.at(-1)!.right - row[0]!.left,
      h: order.reduce((sum, lane) => sum + (heightOf(row, lane) > 0 ? heightOf(row, lane) + 2 * LANE_PADDING + STACK_GAP : 0), 0),
    }));
  let rows = sized([columns]);
  if (several) {
    const scale = (list: LaneRow[]) => printedTextSize({ width: Math.max(...list.map((r) => r.w)) + LANE_HEADER + 2 * LANE_PADDING, height: list.reduce((sum, r) => sum + r.h + ROW_GAP, -ROW_GAP) }, 'a4');
    const whole = rows[0]!.w;
    const widest = Math.max(...columns.map((c) => c.right - c.left));
    for (let count = 2; count <= Math.min(MAX_ROWS, columns.length); count += 1) {
      // Largeur la plus petite qui donne ce nombre de rangées : elles sont alors de longueurs voisines.
      let [low, high] = [Math.max(widest, whole / count), whole];
      while (high - low > 1) {
        const half = (low + high) / 2;
        if (cut(columns, half).length <= count) high = half;
        else low = half;
      }
      const next = sized(cut(columns, high));
      if (scale(next) > scale(rows)) rows = next;
    }
  }
  const at = new Map<string, { x: number; y: number; row: number }>();
  let top = 0;
  for (const [k, row] of rows.entries()) {
    for (const lane of order) {
      const height = heightOf(row.columns, lane);
      if (height === 0) continue;
      for (const c of row.columns) {
        let y = top;
        for (const n of stacks.get(c)!.get(lane)!) {
          at.set(n.id, { x: n.x - row.columns[0]!.left, y, row: k });
          y += nodeBox(model, n).h + STACK_GAP;
        }
      }
      top += height + 2 * LANE_PADDING + STACK_GAP;
    }
    top += ROW_GAP;
  }
  const rowOf = (id: string) => at.get(id)?.row;
  // Une flèche qui change de rangée passe entre les deux, à angle droit : tout droit, elle barrerait le dessin.
  const edges = rows.length > 1 ? model.edges.map((e) => (rowOf(e.from) !== rowOf(e.to) ? { ...e, route: 'elbow' as const } : e)) : model.edges;
  return { model: { ...model, nodes: model.nodes.map((n) => ({ ...n, x: at.get(n.id)!.x, y: at.get(n.id)!.y })), edges, schemaVersion: diagramVersionOf({ ...model, edges }) }, rows: rows.length };
}

function arrange(model: DiagramModel, way: 'across' | 'down' | 'rows'): Laid {
  if (model.nodes.length === 0) return inOneRow(model);
  if (model.kind === 'orgchart') return inOneRow(layoutOrgChart(model));
  const g = new dagre.graphlib.Graph();
  const falls = way === 'down' && model.kind === 'procedure' && (model.lanes ?? []).length === 0;
  g.setGraph({ rankdir: falls ? 'TB' : 'LR', nodesep: NODE_SEP, ranksep: falls ? LEVEL_SEP : RANK_SEP, marginx: 0, marginy: 0 });
  g.setDefaultEdgeLabel(() => ({}));
  const ids = new Set(model.nodes.map((n) => n.id));
  for (const n of model.nodes) {
    const b = nodeBox(model, n);
    g.setNode(n.id, { width: b.w, height: b.h });
  }
  if (isTreeKind(model.kind)) {
    // L'arbre seul décide de la disposition ; les liens libres ne la déforment pas.
    for (const n of model.nodes) if (n.parent !== undefined && ids.has(n.parent)) g.setEdge(n.parent, n.id);
  } else {
    for (const e of model.edges) if (ids.has(e.from) && ids.has(e.to)) g.setEdge(e.from, e.to);
  }
  dagre.layout(g);
  const columns = new Map<number, Column>();
  const placed = model.nodes.map((n): Placed => {
    const b = nodeBox(model, n);
    const at = g.node(n.id) as { x: number; y: number };
    const own = { ...n, x: Math.round(at.x - b.w / 2), y: Math.round(at.y - b.h / 2) };
    // Une colonne se reconnaît à son milieu : un début et une étape n'ont pas la même largeur.
    const column = columns.get(at.x) ?? { left: Infinity, right: -Infinity, nodes: [] };
    column.nodes.push(own);
    columns.set(at.x, { left: Math.min(column.left, own.x), right: Math.max(column.right, own.x + b.w), nodes: column.nodes });
    return own;
  });
  if (model.kind !== 'procedure' || (model.lanes ?? []).length === 0) return inOneRow({ ...model, nodes: placed });
  const inOrder = [...columns].sort(([a], [b]) => a - b).map(([, c]) => c);
  for (const c of inOrder) c.nodes.sort((a, b) => a.y - b.y);
  return layoutLanes(model, inOrder, way === 'rows');
}
