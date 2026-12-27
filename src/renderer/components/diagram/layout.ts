/**
 * Disposition automatique d'un schéma (chantier SCHEMAS) par dagre, de gauche à droite : arbre de la carte d'idées, flux de
 * la procédure. Un organigramme se dispose ici même, de haut en bas. dagre est déterministe : les positions calculées sont **rangées dans le modèle** (`x`, `y`), pour que l'export
 * du noyau dessine ce que l'écran montre. Couloirs d'une procédure : l'abscisse vient de dagre (l'ordre du flux), l'ordonnée
 * est recalculée pour que chaque couloir soit une bande horizontale, dans l'ordre des couloirs, sans chevauchement.
 * Seul ce dossier importe dagre (`scripts/dependency-scopes.mjs`).
 */
import dagre from '@dagrejs/dagre';
import { isTreeKind, LANE_PADDING, nodeBox, type DiagramModel } from '../../../core/diagrams';

const NODE_SEP = 24;
const RANK_SEP = 80;
/** Organigramme : entre un responsable et son équipe. */
const LEVEL_SEP = 56;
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
  // Chaque équipe occupe sa propre colonne, aussi large que la personne ou que tous ceux qui en dépendent.
  const widths = new Map<string, number>();
  const measure = (n: DiagramModel['nodes'][number]): number => {
    const team = teams.get(n.id) ?? [];
    const under = team.reduce((sum, member) => sum + measure(member) + NODE_SEP, -NODE_SEP);
    const width = Math.max(nodeBox(model, n).w, under);
    widths.set(n.id, width);
    return width;
  };
  const at = new Map<string, { x: number; y: number }>();
  const place = (n: DiagramModel['nodes'][number], left: number, y: number): void => {
    const { w, h } = nodeBox(model, n);
    const team = teams.get(n.id) ?? [];
    const width = widths.get(n.id)!;
    at.set(n.id, { x: Math.round(left + (width - w) / 2), y });
    const under = team.reduce((sum, member) => sum + widths.get(member.id)! + NODE_SEP, -NODE_SEP);
    let next = left + (width - under) / 2;
    for (const member of team) {
      place(member, next, y + h + LEVEL_SEP);
      next += widths.get(member.id)! + NODE_SEP;
    }
  };
  let left = 0;
  for (const top of tops) {
    const width = measure(top);
    place(top, left, 0);
    left += width + NODE_SEP;
  }
  return { ...model, nodes: model.nodes.map((n) => ({ ...n, ...at.get(n.id) })) };
}

export function layoutDiagram(model: DiagramModel): DiagramModel {
  if (model.nodes.length === 0) return model;
  if (model.kind === 'orgchart') return layoutOrgChart(model);
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: 'LR', nodesep: NODE_SEP, ranksep: RANK_SEP, marginx: 0, marginy: 0 });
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
