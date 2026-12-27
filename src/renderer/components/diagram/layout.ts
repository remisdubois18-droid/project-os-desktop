/**
 * Disposition automatique d'un schéma (chantier SCHEMAS) par dagre, de gauche à droite : arbre de la carte d'idées, flux de
 * la procédure ; de haut en bas pour un organigramme. dagre est déterministe : les positions calculées sont **rangées dans le modèle** (`x`, `y`), pour que l'export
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

export function layoutDiagram(model: DiagramModel): DiagramModel {
  if (model.nodes.length === 0) return model;
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: model.kind === 'orgchart' ? 'TB' : 'LR', nodesep: NODE_SEP, ranksep: model.kind === 'orgchart' ? LEVEL_SEP : RANK_SEP, marginx: 0, marginy: 0 });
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
