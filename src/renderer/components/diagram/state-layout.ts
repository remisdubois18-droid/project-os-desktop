/**
 * Place des cases et des flèches du parcours des statuts (D-630), par dagre : de gauche à droite, ou de haut en bas quand le dessin ne tient
 * pas dans la largeur donnée. Même entrée, même dessin.
 */
import dagre from '@dagrejs/dagre';

export interface StateBox {
  id: string;
  w: number;
  h: number;
}
export interface StateArrow {
  from: string;
  to: string;
  /** Taille de l'étiquette ; 0 : aucune. */
  w: number;
  h: number;
  /** Tient les cases dans l'ordre, sans être dessinée. */
  hidden?: boolean;
}
export interface StateLayout {
  width: number;
  height: number;
  boxes: { id: string; x: number; y: number; w: number; h: number }[];
  /** `path` : tracé SVG ; `x`, `y` : centre de l'étiquette. */
  arrows: { from: string; to: string; path: string; x: number; y: number }[];
}

const MARGIN = 12;

export function layoutStates(boxes: readonly StateBox[], arrows: readonly StateArrow[], maxWidth: number): StateLayout {
  const across = place(boxes, arrows, 'LR');
  return across.width <= maxWidth ? across : place(boxes, arrows, 'TB');
}

function place(boxes: readonly StateBox[], arrows: readonly StateArrow[], rankdir: 'LR' | 'TB'): StateLayout {
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir, nodesep: 28, ranksep: 24, edgesep: 14, marginx: MARGIN, marginy: MARGIN });
  g.setDefaultEdgeLabel(() => ({}));
  for (const b of boxes) g.setNode(b.id, { width: b.w, height: b.h });
  for (const a of arrows) g.setEdge(a.from, a.to, { width: a.w, height: a.h, labelpos: 'c' });
  dagre.layout(g);
  const size = g.graph() as { width?: number; height?: number };
  return {
    width: Math.ceil(size.width ?? 0),
    height: Math.ceil(size.height ?? 0),
    boxes: boxes.map((b) => {
      const at = g.node(b.id) as { x: number; y: number };
      return { ...b, x: Math.round(at.x - b.w / 2), y: Math.round(at.y - b.h / 2) };
    }),
    arrows: arrows
      .filter((a) => !a.hidden)
      .map((a) => {
        const e = g.edge(a.from, a.to) as { points: { x: number; y: number }[]; x?: number; y?: number };
        const middle = e.points[Math.floor(e.points.length / 2)]!;
        return { from: a.from, to: a.to, path: curve(e.points), x: Math.round(e.x ?? middle.x), y: Math.round(e.y ?? middle.y) };
      }),
  };
}

/** Points de dagre reliés par une ligne souple : droite aux deux bouts, arrondie à chaque coude. */
function curve(points: { x: number; y: number }[]): string {
  const p = points.map((q) => ({ x: Math.round(q.x * 10) / 10, y: Math.round(q.y * 10) / 10 }));
  const last = p.at(-1)!;
  let d = `M${p[0]!.x} ${p[0]!.y}`;
  for (let i = 1; i < p.length - 1; i++) {
    const next = p[i + 1]!;
    const end = i === p.length - 2 ? last : { x: (p[i]!.x + next.x) / 2, y: (p[i]!.y + next.y) / 2 };
    d += ` Q${p[i]!.x} ${p[i]!.y} ${end.x} ${end.y}`;
  }
  return p.length < 3 ? `${d} L${last.x} ${last.y}` : d;
}
