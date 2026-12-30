/**
 * Disposition automatique d'un schéma (chantier SCHEMAS) par dagre, de gauche à droite : arbre de la carte d'idées, flux de
 * la procédure. Un organigramme se dispose ici même, de haut en bas. dagre est déterministe : les positions calculées sont **rangées dans le modèle** (`x`, `y`), pour que l'export
 * du noyau dessine ce que l'écran montre. Couloirs d'une procédure : l'abscisse vient de dagre (l'ordre du flux), l'ordonnée
 * est recalculée pour que chaque couloir soit une bande horizontale, dans l'ordre des couloirs, sans chevauchement.
 * Seul ce dossier importe dagre (`scripts/dependency-scopes.mjs`).
 */
import dagre from '@dagrejs/dagre';
import { aroundSteps, DIAGRAM_LIMITS, isTreeKind, LANE_PADDING, nodeBox, type DiagramModel } from '../../../core/diagrams';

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
    else teams.set(n.parent, [...(teams.get(n.parent) ?? []), n]);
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
 * `down` : procédure de haut en bas (D-961) ; sans effet quand elle a des couloirs, qui sont des bandes couchées. Dans une procédure, une
 * flèche qui passerait derrière une autre étape devient à angle droit et la contourne (D-1276).
 */
export function layoutDiagram(model: DiagramModel, down = false): DiagramModel {
  const placed = withinBounds(arrange(model, down));
  return placed.kind === 'procedure' ? aroundSteps(placed) : placed;
}

function arrange(model: DiagramModel, down: boolean): DiagramModel {
  if (model.nodes.length === 0) return model;
  if (model.kind === 'orgchart') return layoutOrgChart(model);
  const g = new dagre.graphlib.Graph();
  const falls = down && model.kind === 'procedure' && (model.lanes ?? []).length === 0;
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
  const placed = model.nodes.map((n) => {
    const b = nodeBox(model, n);
    const at = g.node(n.id) as { x: number; y: number };
    return { ...n, x: Math.round(at.x - b.w / 2), y: Math.round(at.y - b.h / 2) };
  });
  const lanes = model.kind === 'procedure' ? (model.lanes ?? []) : [];
  if (lanes.length === 0) return { ...model, nodes: placed };

  // Bandes : une par couloir dans l'ordre du modèle, puis les nœuds sans couloir. Dans une bande, les nœuds d'une même
  // colonne (même abscisse) s'empilent dans l'ordre que dagre leur a donné.
  const order = [...lanes.map((l) => l.id), NO_LANE];
  const y = new Map<string, number>();
  let top = 0;
  for (const lane of order) {
    const inLane = placed.filter((n) => (n.lane ?? NO_LANE) === lane);
    if (inLane.length === 0) continue;
    const columns = new Map<number, typeof inLane>();
    for (const n of inLane) {
      const column = columns.get(n.x);
      if (column) column.push(n);
      else columns.set(n.x, [n]);
    }
    let height = 0;
    for (const column of columns.values()) {
      column.sort((a, b) => a.y - b.y);
      let at = top;
      for (const n of column) {
        y.set(n.id, at);
        at += nodeBox(model, n).h + STACK_GAP;
      }
      height = Math.max(height, at - STACK_GAP - top);
    }
    top += height + 2 * LANE_PADDING + STACK_GAP;
  }
  return { ...model, nodes: placed.map((n) => ({ ...n, y: y.get(n.id) ?? n.y })) };
}
