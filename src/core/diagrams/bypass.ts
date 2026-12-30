/**
 * Chemin d'une flèche qui passerait derrière une étape (D-1276). `routes.ts` cherche ici un autre chemin à angle droit quand le tracé
 * ordinaire traverse une forme : la flèche sort d'un côté, suit un passage libre et entre par un côté. Le plus court des chemins libres gagne ;
 * à défaut, celui qui traverse le moins de formes. Déterministe. Fonctions pures.
 */
import type { Box } from './geometry';
import { routeLabel, touches } from './link-label';
import type { RoutePoint } from './routes';

/** Forme à éviter ; un losange ne se traverse que dans son dessin, pas dans les coins de son cadre. */
export interface Solid {
  box: Box;
  diamond: boolean;
}

/** Longueurs du trait qui sort d'une forme ou y entre. */
const STUBS = [20, 32, 8] as const;
/** Passages essayés le long d'une forme : assez près pour tenir entre deux étapes empilées, assez loin pour se séparer d'un autre trait. */
const BESIDE = [8, 20, 32] as const;
/** Air gardé entre le trait et une forme. */
const AIR = 4;
/** Passages essayés dans un sens, les plus proches des deux formes d'abord. */
const MAX_LEVELS = 48;
/** Prix d'un chemin, en points de longueur : ce qui se lit mal coûte plus cher qu'un détour. */
const COST = { turn: 40, across: 1_000_000, close: 2_000, over: 400, label: 600, crossing: 25, short: 100 } as const;

type Path = readonly RoutePoint[];

/** Le trait de `p` à `q` passe-t-il dans la forme, à plus d'un point de son bord ? */
export function throughSolid(p: RoutePoint, q: RoutePoint, { box, diamond }: Solid): boolean {
  if (diamond) {
    const [cx, cy, hw, hh] = [box.x + box.w / 2, box.y + box.h / 2, box.w / 2 - 1, box.h / 2 - 1];
    const [dx, dy] = [q.x - p.x, q.y - p.y];
    // Distance au centre du losange : au plus bas aux bouts, ou là où le trait croise un de ses axes.
    return [0, 1, dx ? (cx - p.x) / dx : 0, dy ? (cy - p.y) / dy : 0].some((t) => t >= 0 && t <= 1 && Math.abs(p.x + t * dx - cx) / hw + Math.abs(p.y + t * dy - cy) / hh < 1);
  }
  let [t0, t1] = [0, 1];
  for (const [d, from, lo, hi] of [
    [q.x - p.x, p.x, box.x + 1, box.x + box.w - 1],
    [q.y - p.y, p.y, box.y + 1, box.y + box.h - 1],
  ] as const) {
    if (d === 0) {
      if (from <= lo || from >= hi) return false;
      continue;
    }
    const [one, two] = [(lo - from) / d, (hi - from) / d];
    t0 = Math.max(t0, Math.min(one, two));
    t1 = Math.min(t1, Math.max(one, two));
  }
  return t0 < t1;
}

/** Nombre de formes que le tracé traverse. */
export const crossed = (points: Path, solids: readonly Solid[]): number => solids.filter((s) => points.some((q, k) => k > 0 && throughSolid(points[k - 1]!, q, s))).length;

/** Le trait couché ou debout de `p` à `q` entre-t-il dans le cadre ? */
const enters = (p: RoutePoint, q: RoutePoint, b: Box): boolean =>
  Math.min(p.x, q.x) < b.x + b.w && Math.max(p.x, q.x) > b.x && Math.min(p.y, q.y) < b.y + b.h && Math.max(p.y, q.y) > b.y;

/** Points utiles d'un chemin : sans doublon ni point au milieu d'un trait ; `null` s'il revient sur ses pas. */
function tidy(raw: Path): RoutePoint[] | null {
  const out: RoutePoint[] = [];
  for (const p of raw) {
    const last = out.at(-1);
    if (last && last.x === p.x && last.y === p.y) continue;
    const before = out.at(-2);
    if (before && last && ((before.x === last.x && last.x === p.x) || (before.y === last.y && last.y === p.y))) {
      if ((last.x - before.x) * (p.x - last.x) + (last.y - before.y) * (p.y - last.y) < 0) return null;
      out.pop();
    }
    out.push(p);
  }
  return out.length < 2 ? null : out;
}

/** Passages libres possibles, dans un sens : le long de chaque forme, du plus proche des deux bouts au plus lointain. */
function levels(boxes: readonly Box[], from: number, to: number, start: (b: Box) => number, size: (b: Box) => number): number[] {
  const [lo, hi] = [Math.min(from, to), Math.max(from, to)];
  const far = (v: number) => (v < lo ? lo - v : v > hi ? v - hi : 0);
  const all = new Set([(from + to) / 2]);
  for (const b of boxes) for (const d of BESIDE) all.add(start(b) - d).add(start(b) + size(b) + d);
  return [...all].sort((one, two) => far(one) - far(two) || Math.abs(one - from) - Math.abs(two - from) || one - two).slice(0, MAX_LEVELS);
}

/** Chemins qui sortent de `a` par sa droite ou sa gauche ; `long` écarte d'avance ceux qui seraient plus longs que le meilleur trouvé. */
function* paths(a: Box, b: Box, xs: readonly number[], ys: readonly number[], long: (length: number) => boolean): Generator<RoutePoint[]> {
  const [ay, bx, by] = [a.y + a.h / 2, b.x + b.w / 2, b.y + b.h / 2];
  for (const out of [1, -1]) {
    const from = { x: out > 0 ? a.x + a.w : a.x, y: ay };
    for (const into of [-1, 1]) {
      // Entrée par la gauche ou la droite de `b` : trois traits, ou cinq par un passage couché.
      const to = { x: into > 0 ? b.x + b.w : b.x, y: by };
      for (const x of xs) if (out * (x - from.x) >= STUBS.at(-1)! && into * (x - to.x) >= STUBS.at(-1)!) yield [from, { x, y: ay }, { x, y: by }, to];
      for (const one of STUBS)
        for (const two of STUBS) {
          const [x1, x2] = [from.x + out * one, to.x + into * two];
          for (const y of ys) if (!long(one + two + Math.abs(y - ay) + Math.abs(x2 - x1) + Math.abs(y - by))) yield [from, { x: x1, y: ay }, { x: x1, y }, { x: x2, y }, { x: x2, y: by }, to];
        }
      // Entrée par le haut ou le bas de `b` : deux traits, ou quatre.
      const end = { x: bx, y: into > 0 ? b.y + b.h : b.y };
      if (out * (bx - from.x) > 0 && into * (ay - end.y) > 0) yield [from, { x: bx, y: ay }, end];
      for (const one of STUBS)
        for (const two of STUBS) {
          const [x, y] = [from.x + out * one, end.y + into * two];
          yield [from, { x, y: ay }, { x, y }, { x: bx, y }, end];
        }
    }
  }
}

const turn = (p: RoutePoint): RoutePoint => ({ x: p.y, y: p.x });
const turnBox = (b: Box): Box => ({ x: b.y, y: b.x, w: b.h, h: b.w });

/** Autre flèche à angle droit déjà tracée ; `kin` : elle part de la même forme ou arrive à la même, leurs bouts peuvent se confondre. */
export interface OtherPath {
  points: Path;
  from: boolean;
  to: boolean;
}

/** Trait couché (`flat`) ou debout : sa hauteur ou son abscisse, et ses deux bouts. */
interface Stroke {
  flat: boolean;
  at: number;
  lo: number;
  hi: number;
}
const stroke = (p: RoutePoint, q: RoutePoint): Stroke =>
  p.y === q.y ? { flat: true, at: p.y, lo: Math.min(p.x, q.x), hi: Math.max(p.x, q.x) } : { flat: false, at: p.x, lo: Math.min(p.y, q.y), hi: Math.max(p.y, q.y) };
/** Trait d'une autre flèche ; `from`, `to` : premier ou dernier trait d'une flèche de même départ ou de même arrivée. */
type OtherStroke = Stroke & { from: boolean; to: boolean };

/** Résultat gardé pour chaque hauteur (ou abscisse) : les chemins essayés passent tous par les mêmes. */
function perLevel<T>(find: (at: number) => T): (at: number) => T {
  const known = new Map<number, T>();
  return (at) => {
    let found = known.get(at);
    if (found === undefined) known.set(at, (found = find(at)));
    return found;
  };
}

/** Ce qu'un trait rencontre, rangé d'avance par hauteur et par abscisse : un grand schéma reste rapide. */
function scene(solids: readonly Box[], others: readonly OtherPath[]) {
  const strokes = others.flatMap((o) => o.points.slice(1).map((q, k): OtherStroke => ({ ...stroke(o.points[k]!, q), from: o.from && k === 0, to: o.to && k === o.points.length - 2 })));
  const side = (flat: boolean) => ({
    boxes: perLevel((at) => solids.map((s) => (flat ? s : turnBox(s))).filter((s) => s.y - AIR < at && at < s.y + s.h + AIR)),
    along: perLevel((at) => strokes.filter((o) => o.flat === flat && Math.abs(o.at - at) < 6)),
    across: perLevel((at) => strokes.filter((o) => o.flat !== flat && o.lo < at && at < o.hi)),
  });
  const [lying, standing] = [side(true), side(false)];
  return {
    /** Formes traversées ou frôlées. */
    boxes({ flat, at, lo, hi }: Stroke): number {
      let cost = 0;
      for (const s of (flat ? lying : standing).boxes(at)) {
        if (s.x - AIR >= hi || s.x + s.w + AIR <= lo) continue;
        cost += s.x < hi && s.x + s.w > lo && s.y < at && at < s.y + s.h ? COST.across : COST.close;
      }
      return cost;
    },
    /** Autres flèches : deux traits confondus se lisent comme un seul. */
    others({ flat, at, lo, hi }: Stroke, first: boolean, last: boolean): number {
      const near = flat ? lying : standing;
      let cost = 0;
      for (const o of near.along(at)) if (!(o.from && first) && !(o.to && last) && Math.min(hi, o.hi) - Math.max(lo, o.lo) > 8) cost += COST.over;
      for (const o of near.across(at)) if (lo < o.at && o.at < hi) cost += COST.crossing;
      return cost;
    },
  };
}

/**
 * Meilleur chemin à angle droit de `a` vers `b` parmi les autres formes (`solids`) et les flèches déjà tracées (`drawn`). `null` : aucun ne
 * traverse moins de formes que `limit`, le tracé ordinaire reste. `budget` : chemins encore permis pour tout le schéma.
 */
export function bypass(a: Box, b: Box, solids: readonly Box[], drawn: readonly OtherPath[], label: string | undefined, limit: number, budget: { left: number }): RoutePoint[] | null {
  const all = [a, b, ...solids];
  const ys = levels(all, a.y + a.h / 2, b.y + b.h / 2, (s) => s.y, (s) => s.h);
  const xs = levels(all, a.x + a.w / 2, b.x + b.w / 2, (s) => s.x, (s) => s.w);
  const around = scene(solids, drawn);
  let best: { points: RoutePoint[]; cost: number } | null = null;
  const most = () => best?.cost ?? limit * COST.across;
  const consider = (raw: RoutePoint[]): void => {
    budget.left -= 1;
    const points = tidy(raw);
    if (!points) return;
    const strokes = points.slice(1).map((q, k) => stroke(points[k]!, q));
    let cost = COST.turn * (points.length - 2);
    for (const s of strokes) cost += s.hi - s.lo;
    if (cost >= most()) return;
    const end = strokes.length - 1;
    if (strokes[end]!.hi - strokes[end]!.lo < 14) cost += COST.short;
    for (const [k, s] of strokes.entries()) {
      if ((k > 0 && enters(points[k]!, points[k + 1]!, a)) || (k < end && enters(points[k]!, points[k + 1]!, b))) return;
      cost += around.boxes(s);
      if (cost >= most()) return;
    }
    for (const [k, s] of strokes.entries()) cost += around.others(s, k === 0, k === end);
    if (cost >= most()) return;
    if (label) {
      const { box } = routeLabel(label, points, a, b);
      if (solids.some((s) => touches(box, s))) cost += COST.label;
    }
    if (cost < most()) best = { points, cost };
  };
  const long = (length: number) => budget.left <= 0 || length >= most();
  for (const p of paths(a, b, xs, ys, long)) consider(p);
  for (const p of paths(turnBox(a), turnBox(b), ys, xs, long)) consider(p.map(turn));
  return (best as { points: RoutePoint[] } | null)?.points ?? null;
}
