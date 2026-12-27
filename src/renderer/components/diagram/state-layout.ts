/**
 * Place des cases et des flèches du parcours des statuts (D-630), par dagre : de gauche à droite, ou de haut en bas quand le dessin ne tient
 * pas dans la largeur donnée. Même entrée, même dessin.
 *
 * Dès qu'une case a été placée à la main (D-686), dagre ne range plus rien : chaque case garde sa place, une case sans place va sous les
 * autres, et chaque flèche contourne les cases qu'elle ne relie pas.
 */
import dagre from '@dagrejs/dagre';

export interface StateBox {
  id: string;
  w: number;
  h: number;
  /** Place choisie à la main (D-686). */
  at?: { x: number; y: number } | undefined;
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
  if (boxes.some((b) => b.at)) return placedStates(boxes, arrows);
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

type Point = { x: number; y: number };
type Box = StateLayout['boxes'][number];
const GAP = 40;

function placedStates(boxes: readonly StateBox[], arrows: readonly StateArrow[]): StateLayout {
  const floor = Math.max(...boxes.map((b) => (b.at ? b.at.y + b.h : 0))) + GAP;
  let nextX = Math.min(...boxes.map((b) => b.at?.x ?? Infinity));
  const placed = boxes.map((b): Box => {
    if (b.at) return { id: b.id, w: b.w, h: b.h, x: b.at.x, y: b.at.y };
    const at = { x: nextX, y: floor };
    nextX += b.w + GAP;
    return { id: b.id, w: b.w, h: b.h, ...at };
  });
  const byId = new Map(placed.map((b) => [b.id, b]));
  const shown = arrows.filter((a) => !a.hidden);
  const labels: Box[] = [];
  const drawn = shown.map((a) => {
    const route = routeArrow(byId.get(a.from)!, byId.get(a.to)!, a, placed, labels, shown.some((o) => o.from === a.to && o.to === a.from));
    labels.push({ id: '', x: route.x - a.w / 2, y: route.y - a.h / 2, w: a.w, h: a.h });
    return { from: a.from, to: a.to, ...route };
  });
  const all = [...placed, ...labels];
  return { width: Math.ceil(Math.max(...all.map((b) => b.x + b.w)) + MARGIN), height: Math.ceil(Math.max(...all.map((b) => b.y + b.h)) + MARGIN), boxes: placed, arrows: drawn };
}

const holds = (b: Box, p: Point, pad = 0): boolean => p.x > b.x - pad && p.x < b.x + b.w + pad && p.y > b.y - pad && p.y < b.y + b.h + pad;
const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const centre = (b: Box): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const mix = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const round = (n: number): number => Math.round(n * 10) / 10;
const SAMPLES = 48;
/** Écarts essayés, du plus droit au plus courbé. Un aller et son retour se courbent du même côté de leur sens : ils ne se superposent pas. */
const BENDS = [0, 50, -50, 100, -100, 170, -170, 260, -260, 380, -380];

/** Courbe d'un bord à l'autre ; la première qui ne traverse aucune autre case, ne cache aucun nom et reste dans le dessin. */
function routeArrow(from: Box, to: Box, label: { w: number; h: number }, boxes: readonly Box[], labels: readonly Box[], isTwoWay: boolean): { path: string; x: number; y: number } {
  const [a, b] = [centre(from), centre(to)];
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const normal = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
  let best: { cost: number; path: string; x: number; y: number } | null = null;
  for (const [rank, bend] of (isTwoWay ? BENDS.map((n) => n + 40) : BENDS).entries()) {
    const c = { x: (a.x + b.x) / 2 + normal.x * bend * 2, y: (a.y + b.y) / 2 + normal.y * bend * 2 };
    const at = (t: number): Point => mix(mix(a, c, t), mix(c, b, t), t);
    const points = Array.from({ length: SAMPLES + 1 }, (_, i) => at(i / SAMPLES));
    // La flèche va du dernier point dans la case de départ au premier dans la case d'arrivée.
    const enter = points.findIndex((p, i) => i > 0 && holds(to, p));
    const end = enter < 0 ? SAMPLES : enter;
    const start = Math.max(0, points.slice(0, end).findLastIndex((p) => holds(from, p)));
    const [t0, t1] = [edge(at, from, start / SAMPLES, Math.min(1, (start + 1) / SAMPLES)), edge(at, to, end / SAMPLES, Math.max(0, (end - 1) / SAMPLES))];
    const [p0, p1] = [at(t0), at(t1)];
    const control = mix(mix(a, c, t0), mix(c, b, t0), t1);
    const middle = at((t0 + t1) / 2);
    const own: Box = { id: '', x: middle.x - label.w / 2, y: middle.y - label.h / 2, w: label.w, h: label.h };
    const crossed = boxes.filter((o) => o !== from && o !== to && points.slice(start, end + 1).some((p) => holds(o, p, 4))).length;
    const hidden = boxes.filter((o) => overlaps(o, own)).length + labels.filter((o) => overlaps(o, own)).length;
    const isOut = own.x < 0 || own.y < 0 || points.slice(start, end + 1).some((p) => p.x < 2 || p.y < 2);
    const cost = crossed * 100 + hidden * 60 + (isOut ? 80 : 0) + rank;
    if (best && best.cost <= cost) continue;
    best = { cost, path: `M${round(p0.x)} ${round(p0.y)} Q${round(control.x)} ${round(control.y)} ${round(p1.x)} ${round(p1.y)}`, x: Math.round(middle.x), y: Math.round(middle.y) };
    if (cost === rank) break;
  }
  return best!;
}

/** Bord de la case entre un instant du dedans et un instant du dehors. */
function edge(at: (t: number) => Point, box: Box, inside: number, outside: number): number {
  for (let i = 0; i < 12; i++) {
    const half = (inside + outside) / 2;
    if (holds(box, at(half))) inside = half;
    else outside = half;
  }
  return outside;
}
