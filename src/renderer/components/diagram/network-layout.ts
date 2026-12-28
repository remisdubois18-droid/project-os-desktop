/**
 * Place des cases et des flèches du réseau des tâches (D-744), par dagre, de gauche à droite : une tâche est toujours à droite de celles qu'elle
 * attend. Les cases sans enchaînement forment une grille sous le réseau. Aucune échelle de temps. Même entrée, même dessin.
 */
import dagre from '@dagrejs/dagre';

export interface NetworkSpot {
  id: string;
  w: number;
  h: number;
}
export interface NetworkArrow {
  id: string;
  from: string;
  to: string;
  /** Largeur de l'étiquette ; 0 : aucune. */
  labelWidth: number;
}
export interface NetworkLayout {
  width: number;
  height: number;
  spots: Map<string, { x: number; y: number }>;
  /** `path` : tracé SVG ; `x`, `y` : centre de l'étiquette. */
  arrows: Map<string, { path: string; x: number; y: number }>;
  /** Haut de la grille des cases sans enchaînement ; `null` : il n'y en a pas. */
  looseTop: number | null;
}

type Point = { x: number; y: number };

const ROW_GAP = 28;
const COLUMN_GAP = 72;
const LOOSE_GAP = 24;
const LABEL_HEIGHT = 18;
/** Place du titre au-dessus de la grille. */
export const LOOSE_TITLE = 40;
/** Au-delà, dagre range les colonnes par une règle plus rapide (une seconde pour 1 200 tâches au lieu de trois). */
const FAST_FROM = 500;

export function layoutNetwork(boxes: readonly NetworkSpot[], arrows: readonly NetworkArrow[]): NetworkLayout {
  const linked = new Set(arrows.flatMap((a) => [a.from, a.to]));
  const inNetwork = boxes.filter((b) => linked.has(b.id));
  const loose = boxes.filter((b) => !linked.has(b.id));
  const spots = new Map<string, Point>();
  const drawn: NetworkLayout['arrows'] = new Map();
  let width = 0;
  let height = 0;

  if (inNetwork.length > 0) {
    const g = new dagre.graphlib.Graph();
    g.setGraph({ rankdir: 'LR', nodesep: ROW_GAP, ranksep: COLUMN_GAP, edgesep: 16, marginx: 0, marginy: 0, ranker: inNetwork.length > FAST_FROM ? 'tight-tree' : 'network-simplex' });
    g.setDefaultEdgeLabel(() => ({}));
    for (const b of inNetwork) g.setNode(b.id, { width: b.w, height: b.h });
    for (const a of arrows) g.setEdge(a.from, a.to, { width: a.labelWidth, height: a.labelWidth > 0 ? LABEL_HEIGHT : 0, labelpos: 'c' });
    dagre.layout(g);
    /** Moitié de la largeur de chaque colonne de cases, par abscisse de son centre. */
    const columns = new Map<number, number>();
    const byId = new Map(inNetwork.map((b) => [b.id, b]));
    for (const b of inNetwork) {
      const at = g.node(b.id) as Point;
      spots.set(b.id, { x: Math.round(at.x - b.w / 2), y: Math.round(at.y - b.h / 2) });
      const column = Math.round(at.x);
      columns.set(column, Math.max(columns.get(column) ?? 0, b.w / 2));
      width = Math.max(width, at.x + b.w / 2);
      height = Math.max(height, at.y + b.h / 2);
    }
    for (const a of arrows) {
      const e = g.edge(a.from, a.to) as { points: Point[]; x?: number; y?: number };
      const [from, to] = [spots.get(a.from)!, spots.get(a.to)!];
      const start = { x: from.x + byId.get(a.from)!.w, y: from.y + byId.get(a.from)!.h / 2 };
      const end = { x: to.x, y: to.y + byId.get(a.to)!.h / 2 };
      const label = e.x === undefined || e.y === undefined ? null : { x: e.x, y: e.y };
      const way = [start, ...passages(e.points.slice(1, -1), columns, label), end];
      const middle = label ?? { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
      drawn.set(a.id, { path: flowing(way), x: Math.round(middle.x), y: Math.round(middle.y) });
      for (const p of way) height = Math.max(height, p.y);
    }
  }

  let looseTop: number | null = null;
  if (loose.length > 0) {
    looseTop = inNetwork.length > 0 ? Math.round(height) + 2 * LOOSE_GAP : 0;
    const w = Math.max(...loose.map((b) => b.w));
    const perRow = Math.min(8, Math.max(4, Math.floor((width + LOOSE_GAP) / (w + LOOSE_GAP))));
    let y = looseTop + LOOSE_TITLE;
    for (let i = 0; i < loose.length; i += perRow) {
      const row = loose.slice(i, i + perRow);
      row.forEach((b, n) => spots.set(b.id, { x: n * (w + LOOSE_GAP), y }));
      width = Math.max(width, row.length * (w + LOOSE_GAP) - LOOSE_GAP);
      y += Math.max(...row.map((b) => b.h)) + LOOSE_GAP;
    }
    height = y - LOOSE_GAP;
  }
  return { width: Math.ceil(width), height: Math.ceil(height), spots, arrows: drawn, looseTop };
}

/** Une flèche longue traverse chaque colonne de cases tout droit, entre deux cases ; elle ne change de hauteur qu'entre les colonnes. */
function passages(points: readonly Point[], columns: ReadonlyMap<number, number>, label: Point | null): Point[] {
  return points.flatMap((p) => {
    const half = columns.get(Math.round(p.x));
    if (half !== undefined) return [{ x: p.x - half, y: p.y }, { x: p.x + half, y: p.y }];
    return label && Math.abs(p.x - label.x) < 1 ? [{ x: label.x, y: label.y }] : [];
  });
}

const r = (n: number): number => Math.round(n * 10) / 10;

/** Courbe souple, à plat à chaque point de passage. */
function flowing(points: readonly Point[]): string {
  let d = `M${r(points[0]!.x)} ${r(points[0]!.y)}`;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    if (Math.abs(a.y - b.y) < 0.5) d += ` L${r(b.x)} ${r(b.y)}`;
    else d += ` C${r((a.x + b.x) / 2)} ${r(a.y)} ${r((a.x + b.x) / 2)} ${r(b.y)} ${r(b.x)} ${r(b.y)}`;
  }
  return d;
}
