/**
 * Géométrie commune d'un schéma (chantier SCHEMAS) : taille d'un nœud, bandes des couloirs, cadre du dessin. Une seule
 * règle pour l'écran et pour l'écrivain SVG : l'export dessine ce que l'écran montre. Fonctions pures.
 */
import type { DiagramModel, DiagramNode, DiagramShape } from './model';

/** Taille par défaut d'un nœud selon sa forme (pixels du dessin). */
export const DEFAULT_NODE_SIZE: Readonly<Record<DiagramShape, { w: number; h: number }>> = {
  topic: { w: 180, h: 48 },
  start: { w: 140, h: 48 },
  step: { w: 180, h: 60 },
  decision: { w: 180, h: 96 },
  end: { w: 140, h: 48 },
  document: { w: 180, h: 72 },
  data: { w: 180, h: 60 },
  database: { w: 150, h: 80 },
  subprocess: { w: 180, h: 60 },
  manual: { w: 180, h: 60 },
  delay: { w: 160, h: 60 },
  reference: { w: 64, h: 64 },
  note: { w: 180, h: 72 },
  person: { w: 200, h: 64 },
};

/** Forme effective d'un nœud : `topic` dans une carte d'idées, `person` dans un organigramme, `step` par défaut dans une procédure. */
export function shapeOf(model: Pick<DiagramModel, 'kind'>, node: Pick<DiagramNode, 'shape'>): DiagramShape {
  if (model.kind === 'mindmap') return 'topic';
  if (model.kind === 'orgchart') return 'person';
  return node.shape ?? 'step';
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Rectangle d'un nœud (`x`, `y` : coin haut gauche). */
export function nodeBox(model: Pick<DiagramModel, 'kind'>, node: DiagramNode): Box {
  const d = DEFAULT_NODE_SIZE[shapeOf(model, node)];
  return { x: node.x, y: node.y, w: node.w ?? d.w, h: node.h ?? d.h };
}

/** Marge autour d'un couloir et largeur de son en-tête (nom de l'acteur). */
export const LANE_PADDING = 20;
export const LANE_HEADER = 140;

export interface LaneBand {
  id: string;
  label: string;
  /** Bande horizontale : du haut du nœud le plus haut au bas du plus bas, marge comprise. */
  y: number;
  h: number;
}

/** Hauteur d'un couloir sans étape. */
const EMPTY_LANE_HEIGHT = 80;

/** Bandes des couloirs, dans leur ordre ; ceux qui n'ont aucune étape viennent après, sous le dessin. */
export function laneBands(model: DiagramModel): LaneBand[] {
  const out: LaneBand[] = [];
  const empty: { id: string; label: string }[] = [];
  for (const lane of model.lanes ?? []) {
    let top = Infinity;
    let bottom = -Infinity;
    for (const n of model.nodes) {
      if (n.lane !== lane.id) continue;
      const b = nodeBox(model, n);
      top = Math.min(top, b.y);
      bottom = Math.max(bottom, b.y + b.h);
    }
    if (top === Infinity) {
      empty.push(lane);
      continue;
    }
    out.push({ id: lane.id, label: lane.label, y: top - LANE_PADDING, h: bottom - top + 2 * LANE_PADDING });
  }
  // Couloir sans étape : une bande vide sous le dessin, pour que l'acteur se voie. Un schéma sans aucune étape reste vide.
  if (empty.length > 0 && model.nodes.length > 0) {
    let under = Math.max(...out.map((b) => b.y + b.h), ...model.nodes.map((n) => nodeBox(model, n)).map((b) => b.y + b.h));
    for (const lane of empty) {
      out.push({ id: lane.id, label: lane.label, y: under + LANE_PADDING, h: EMPTY_LANE_HEIGHT });
      under += LANE_PADDING + EMPTY_LANE_HEIGHT;
    }
  }
  return out;
}

/** Cadre du dessin : tous les nœuds et toutes les bandes, en-tête des couloirs compris. Schéma vide : cadre minimal. */
export function diagramBounds(model: DiagramModel, bands: readonly LaneBand[] = laneBands(model)): Box {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const n of model.nodes) {
    const b = nodeBox(model, n);
    left = Math.min(left, b.x);
    top = Math.min(top, b.y);
    right = Math.max(right, b.x + b.w);
    bottom = Math.max(bottom, b.y + b.h);
  }
  if (left === Infinity) return { x: 0, y: 0, w: 200, h: 80 };
  for (const band of bands) {
    top = Math.min(top, band.y);
    bottom = Math.max(bottom, band.y + band.h);
  }
  if (bands.length > 0) left -= LANE_HEADER + LANE_PADDING;
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** Point du bord d'un rectangle ou d'un losange : défini dans `svg-parts.ts` (commun à l'écrivain du tableau blanc), réexporté ici par son nom. */
export { borderPoint } from './svg-parts';
