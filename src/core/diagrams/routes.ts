/**
 * Tracé d'une flèche (D-1175) : droit, ou à angle droit. Une seule règle pour l'écran, l'écrivain SVG (donc PNG et PDF) et l'export Visio.
 *
 * À angle droit, la flèche part du milieu d'un côté et arrive au milieu d'un côté : tout droit entre deux formes alignées, sinon en trois
 * traits. Elle passe à côté (`detour`) quand une forme alignée est sur son chemin ou quand la flèche du retour y est déjà. Si ce tracé
 * traverse encore une étape, un autre chemin est cherché parmi les passages libres (`bypass.ts`, D-1276).
 *
 * Fichier sans autre valeur importée du dossier que `bypass.ts`, `geometry.ts`, `model.ts` et `svg-parts.ts`. Fonctions pures.
 */
import { bypass, crossed, type OtherPath, type Solid } from './bypass';
import { laneBands, nodeBox, shapeOf, type Box } from './geometry';
import { diagramVersionOf, type DiagramModel } from './model';
import { borderPoint } from './svg-parts';

export interface RoutePoint {
  x: number;
  y: number;
}
/** Détour : son côté (`after`, en dessous ou à droite ; `before`, au-dessus ou à gauche) et sa distance à la plus avancée des deux formes. */
export interface SideDetour {
  side: 'after' | 'before';
  by: number;
}
/** Chemin cherché parmi les passages libres : ses points et la place de `b`, comptés depuis le coin de `a`. */
export interface PathDetour {
  points: readonly RoutePoint[];
  to: RoutePoint;
}
export type Detour = SideDetour | PathDetour;

export interface LinkShape {
  aDiamond: boolean;
  bDiamond: boolean;
  elbow?: boolean | undefined;
  detour?: Detour | undefined;
}

/** Bouts d'un trait droit, au bord des deux formes. */
export const linkEnds = (a: Box, b: Box, aDiamond: boolean, bDiamond: boolean) => ({ from: borderPoint(a, b.x + b.w / 2, b.y + b.h / 2, aDiamond), to: borderPoint(b, a.x + a.w / 2, a.y + a.h / 2, bDiamond) });

/** Écart entre deux formes en dessous duquel un coude ne se lirait plus : le trait reste droit. */
const MIN_GAP = 16;
/** Distances essayées d'abord entre un détour et la plus avancée des deux formes ; au-delà, il passe derrière la forme qui gêne. */
const DETOURS = [24, 12] as const;
const STEP = 12;
/** Air gardé entre un détour et une forme, ou un autre détour. */
const AIR = 4;
/** Formes contournées l'une après l'autre, au plus : un dessin très serré ne ralentit pas l'écran. */
const MAX_STEPS = 40;
/** Au-delà, les détours ne s'écartent plus les uns des autres. */
const MAX_SPACED = 1_000;

const gaps = (a: Box, b: Box) => ({ x: Math.max(b.x - a.x - a.w, a.x - b.x - b.w), y: Math.max(b.y - a.y - a.h, a.y - b.y - b.h) });
const middle = (b: Box): RoutePoint => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
/** Même tracé, les deux axes échangés : le calcul n'est écrit qu'une fois, de gauche à droite. */
const turnBox = (b: Box): Box => ({ x: b.y, y: b.x, w: b.h, h: b.w });

/** Tracé couché : `a` et `b` séparés en largeur. */
function lying(a: Box, b: Box): RoutePoint[] {
  const [ca, cb] = [middle(a), middle(b)];
  const right = cb.x > ca.x;
  const from = { x: right ? a.x + a.w : a.x, y: ca.y };
  const to = { x: right ? b.x : b.x + b.w, y: cb.y };
  // Moins d'un point d'écart : un seul trait, sans marche.
  if (Math.abs(from.y - to.y) < 1) return [from, { x: to.x, y: from.y }];
  const x = (from.x + to.x) / 2;
  return [from, { x, y: from.y }, { x, y: to.y }, to];
}

/** Tracé qui contourne, en dessous ou au-dessus des deux formes. */
function around(a: Box, b: Box, detour: SideDetour): RoutePoint[] {
  const under = detour.side === 'after';
  const y = under ? Math.max(a.y + a.h, b.y + b.h) + detour.by : Math.min(a.y, b.y) - detour.by;
  const [ax, bx] = [middle(a).x, middle(b).x];
  return [{ x: ax, y: under ? a.y + a.h : a.y }, { x: ax, y }, { x: bx, y }, { x: bx, y: under ? b.y + b.h : b.y }];
}

/** Points de la flèche de `a` vers `b` : deux pour un trait droit, quatre pour un trait coudé, de trois à six pour un chemin cherché. */
export function linkPoints(a: Box, b: Box, shape: LinkShape): RoutePoint[] {
  const gap = gaps(a, b);
  if (!shape.elbow || Math.max(gap.x, gap.y) < MIN_GAP) {
    const { from, to } = linkEnds(a, b, shape.aDiamond, shape.bDiamond);
    return [from, to];
  }
  let lies = gap.x >= gap.y;
  let detour: SideDetour | undefined;
  if (shape.detour && 'points' in shape.detour) {
    // Une forme en cours de déplacement : ce chemin ne vaut plus, le tracé ordinaire suit jusqu'au lâcher.
    const { points, to } = shape.detour;
    if (Math.abs(b.x - a.x - to.x) < 0.5 && Math.abs(b.y - a.y - to.y) < 0.5) return points.map((p) => ({ x: a.x + p.x, y: a.y + p.y }));
  } else detour = shape.detour;
  // Deux formes en biais : le second tracé prend l'autre coin, sans contourner.
  if (detour && Math.min(gap.x, gap.y) >= MIN_GAP) {
    lies = !lies;
    detour = undefined;
  }
  const [s, t] = lies ? [a, b] : [turnBox(a), turnBox(b)];
  const points = detour ? around(s, t, detour) : lying(s, t);
  return lies ? points : points.map((p) => ({ x: p.y, y: p.x }));
}

const pair = (from: string, to: string) => `${from}\u0000${to}`;

export type LabelSide = 'up' | 'down';
/**
 * Côté du texte d'un petit coude : à l'opposé des autres flèches à angle droit qui partent de la même forme, pour ne pas être barré par
 * elles (« Oui » et « Non » d'une décision). `undefined` : aucune préférence.
 */
export function labelSides(model: DiagramModel): (LabelSide | undefined)[] {
  const height = new Map(model.nodes.map((n) => [n.id, middle(nodeBox(model, n)).y]));
  const range = new Map<string, { top: number; bottom: number }>();
  for (const e of model.edges) {
    const y = height.get(e.to);
    if (e.route !== 'elbow' || y === undefined) continue;
    const seen = range.get(e.from);
    range.set(e.from, seen ? { top: Math.min(seen.top, y), bottom: Math.max(seen.bottom, y) } : { top: y, bottom: y });
  }
  return model.edges.map((e) => {
    const [y, all] = [height.get(e.to), range.get(e.from)];
    if (e.route !== 'elbow' || y === undefined || !all) return undefined;
    const [above, below] = [all.top < y, all.bottom > y];
    return above === below ? undefined : above ? 'down' : 'up';
  });
}

/** Ce qu'un détour évite : une forme, ou le long trait d'un autre détour (`run`). `top` est toujours du côté des formes reliées. */
interface Obstacle {
  lo: number;
  hi: number;
  top: number;
  bottom: number;
  run: boolean;
}
type Side = SideDetour['side'];
const obstacle = (b: Box, side: Side): Obstacle => ({ lo: b.x, hi: b.x + b.w, run: false, ...(side === 'after' ? { top: b.y, bottom: b.y + b.h } : { top: -b.y - b.h, bottom: -b.y }) });

/** Détour d'un côté : sa distance, et les formes que ses deux bouts traversent encore. */
function detourOn(s: Box, t: Box, side: Side, all: readonly Obstacle[]): { by: number; crossed: number } {
  const [sx, tx] = [middle(s).x, middle(t).x];
  const [lo, hi] = [Math.min(sx, tx), Math.max(sx, tx)];
  const near = all.filter((o) => o.lo < hi && o.hi > lo);
  const [se, te] = [obstacle(s, side).bottom, obstacle(t, side).bottom];
  const edge = Math.max(se, te);
  const hit = (level: number): number | undefined => {
    let far: number | undefined;
    for (const o of near) if (o.top - AIR < level && level < o.bottom + AIR) far = Math.max(far ?? o.bottom, o.bottom);
    return far;
  };
  let by = DETOURS.find((d) => hit(edge + d) === undefined);
  if (by === undefined) {
    let level = edge + DETOURS[0];
    for (let k = 0, far = hit(level); far !== undefined && k < MAX_STEPS; k++, far = hit(level)) level = Math.max(far, level) + STEP;
    by = level - edge;
  }
  let crossed = 0;
  for (const o of near) {
    if (o.run || o.top >= edge + by) continue;
    if ((o.lo < sx && sx < o.hi && o.bottom > se) || (o.lo < tx && tx < o.hi && o.bottom > te)) crossed += 1;
  }
  return { by, crossed };
}

/** Détour de chaque flèche à angle droit qui en a besoin, dans l'ordre des flèches du schéma ; `undefined` : aucun. */
export function linkDetours(model: DiagramModel): readonly (Detour | undefined)[] {
  const known = traced.get(model);
  if (known) return known;
  const sides = sideDetours(model);
  const between = betweenRows(model);
  const out = searchPaths(model, between ? sides.map((s, k) => between[k] ?? s) : sides);
  traced.set(model, out);
  return out;
}
/** Un schéma n'est jamais modifié sur place : choisir une forme ou exporter ne refait pas le calcul. */
const traced = new WeakMap<DiagramModel, readonly (Detour | undefined)[]>();

/** Rangées d'une procédure à couloirs (D-1423), du haut vers le bas : une nouvelle commence quand un acteur déjà vu revient. */
function laneRows(model: DiagramModel): { top: number; bottom: number }[] {
  const bands = laneBands(model);
  const rows: { top: number; bottom: number }[] = [];
  if (!bands.some((b) => b.again)) return rows;
  let seen = new Set<string>();
  for (const b of bands.sort((one, two) => one.y - two.y)) {
    const row = rows.at(-1);
    if (row && !seen.has(b.id)) {
      row.bottom = Math.max(row.bottom, b.y + b.h);
      seen.add(b.id);
    } else {
      rows.push({ top: b.y, bottom: b.y + b.h });
      seen = new Set([b.id]);
    }
  }
  return rows;
}

/** Décalages de plusieurs flèches entre les deux mêmes rangées. */
const LANES_APART = [0, 9, -9, 18, -18] as const;

/**
 * Flèche à angle droit d'une rangée à une autre (D-1423) : elle sort par le bas, suit l'espace entre les deux rangées et entre par le haut ;
 * l'inverse pour un retour. `null` : la procédure n'a qu'une rangée.
 */
function betweenRows(model: DiagramModel): (PathDetour | undefined)[] | null {
  const rows = laneRows(model);
  if (rows.length < 2) return null;
  const boxes = new Map(model.nodes.map((n) => [n.id, nodeBox(model, n)]));
  const rowOf = (b: Box) => rows.findIndex((r) => middle(b).y >= r.top && middle(b).y <= r.bottom);
  const used = new Map<number, number>();
  return model.edges.map((e) => {
    const [a, b] = [boxes.get(e.from), boxes.get(e.to)];
    if (e.route !== 'elbow' || !a || !b) return undefined;
    const [one, two] = [rowOf(a), rowOf(b)];
    if (one < 0 || two < 0 || one === two) return undefined;
    const falls = two > one;
    const above = falls ? one : one - 1;
    const [lo, hi] = [rows[above]!.bottom, rows[above + 1]!.top];
    if (hi - lo < MIN_GAP) return undefined;
    const rank = used.get(above) ?? 0;
    used.set(above, rank + 1);
    const y = Math.min(hi - AIR, Math.max(lo + AIR, (lo + hi) / 2 + LANES_APART[rank % LANES_APART.length]!));
    const [ax, bx] = [middle(a).x, middle(b).x];
    const from = { x: ax, y: falls ? a.y + a.h : a.y };
    const to = { x: bx, y: falls ? b.y : b.y + b.h };
    const points = Math.abs(ax - bx) < 1 ? [from, { x: ax, y: to.y }] : [from, { x: ax, y }, { x: bx, y }, to];
    return { points: points.map((p) => ({ x: p.x - a.x, y: p.y - a.y })), to: { x: b.x - a.x, y: b.y - a.y } };
  });
}

/** Tracé ordinaire : un détour en dessous, au-dessus ou à côté des deux formes. */
function sideDetours(model: DiagramModel): (SideDetour | undefined)[] {
  const out: (SideDetour | undefined)[] = model.edges.map(() => undefined);
  if (!model.edges.some((e) => e.route === 'elbow')) return out;
  const boxes = model.nodes.map((n) => ({ id: n.id, box: nodeBox(model, n) }));
  const byId = new Map(boxes.map((n) => [n.id, n.box]));
  const rank = new Map(model.edges.map((e, k) => [pair(e.from, e.to), k]));
  const kept = (turned: boolean, side: Side) => boxes.map(({ box }) => obstacle(turned ? turnBox(box) : box, side));
  const obstacles = { lying: { after: kept(false, 'after'), before: kept(false, 'before') }, standing: { after: kept(true, 'after'), before: kept(true, 'before') } };
  const spaced = model.edges.length <= MAX_SPACED;
  for (const [k, e] of model.edges.entries()) {
    const [a, b] = [byId.get(e.from), byId.get(e.to)];
    if (e.route !== 'elbow' || !a || !b) continue;
    // Un aller et un retour : le second des deux s'écarte ; une flèche droite, elle, ne s'écarte jamais.
    const back = rank.get(pair(e.to, e.from));
    const twin = back !== undefined && (model.edges[back]!.route !== 'elbow' || back < k);
    const gap = gaps(a, b);
    if (Math.max(gap.x, gap.y) < MIN_GAP) continue;
    if (Math.min(gap.x, gap.y) >= MIN_GAP) {
      // En biais : `linkPoints` prend l'autre coin, sans contourner.
      if (twin) out[k] = { side: 'after', by: DETOURS[0] };
      continue;
    }
    const lies = gap.x >= gap.y;
    const [s, t] = lies ? [a, b] : [turnBox(a), turnBox(b)];
    const [left, right] = s.x < t.x ? [s.x + s.w, t.x] : [t.x + t.w, s.x];
    const [cs, ct] = [middle(s).y, middle(t).y];
    const [top, bottom] = [Math.min(cs, ct), Math.max(cs, ct)];
    const seen = obstacles[lies ? 'lying' : 'standing'];
    const blocked = seen.after.some((o) => !o.run && o.lo < right && o.hi > left && o.top < bottom + 1 && o.bottom > top - 1);
    if (!twin && !blocked) continue;
    const [after, before] = [detourOn(s, t, 'after', seen.after), detourOn(s, t, 'before', seen.before)];
    // Le retour d'un aller qui contourne passe de l'autre côté ; sinon, le côté qui traverse le moins de formes, puis le plus court.
    const other = back !== undefined && back < k ? out[back]?.side : undefined;
    const side: Side = other ? (other === 'after' ? 'before' : 'after') : before.crossed < after.crossed || (before.crossed === after.crossed && before.by < after.by) ? 'before' : 'after';
    const by = (side === 'after' ? after : before).by;
    out[k] = { side, by };
    if (!spaced) continue;
    const level = side === 'after' ? Math.max(s.y + s.h, t.y + t.h) + by : -Math.min(s.y, t.y) + by;
    const [lo, hi] = [Math.min(middle(s).x, middle(t).x), Math.max(middle(s).x, middle(t).x)];
    seen[side].push({ lo, hi, top: level, bottom: level, run: true });
  }
  return out;
}

/** Au-delà de ce travail (flèches × formes), ou de ce nombre de chemins essayés, le tracé ordinaire reste : l'écran ne ralentit pas. */
const MAX_LOOKED = 2_000_000;
const MAX_TRIED = 100_000;

/** Formes d'un schéma, par identifiant. */
const solidsOf = (model: DiagramModel) => new Map(model.nodes.map((n): [string, Solid] => [n.id, { box: nodeBox(model, n), diamond: shapeOf(model, n) === 'decision' }]));
/** Formes que la flèche traverse, sans compter les deux qu'elle relie. */
const behind = (points: readonly RoutePoint[], solids: ReadonlyMap<string, Solid>, e: { from: string; to: string }): number =>
  crossed(points, [...solids].filter(([id]) => id !== e.from && id !== e.to).map(([, s]) => s));

/** Un chemin libre pour chaque flèche à angle droit dont le tracé ordinaire traverse une étape. */
function searchPaths(model: DiagramModel, sides: readonly (Detour | undefined)[]): (Detour | undefined)[] {
  const out: (Detour | undefined)[] = [...sides];
  if (!model.edges.some((e) => e.route === 'elbow') || model.edges.length * model.nodes.length > MAX_LOOKED) return out;
  const solids = solidsOf(model);
  const paths = model.edges.map((e, k) => {
    const [a, b] = [solids.get(e.from), solids.get(e.to)];
    return e.route === 'elbow' && a && b ? linkPoints(a.box, b.box, { aDiamond: a.diamond, bDiamond: b.diamond, elbow: true, detour: sides[k] }) : null;
  });
  const budget = { left: MAX_TRIED };
  for (const [k, e] of model.edges.entries()) {
    const points = paths[k];
    // Deux formes presque collées gardent leur trait droit.
    if (!points || (points.length === 2 && points[0]!.x !== points[1]!.x && points[0]!.y !== points[1]!.y)) continue;
    const limit = behind(points, solids, e);
    if (limit === 0) continue;
    if (budget.left <= 0) break;
    const [a, b] = [solids.get(e.from)!.box, solids.get(e.to)!.box];
    const others = paths.flatMap((other, j): OtherPath[] => (other && j !== k ? [{ points: other, from: model.edges[j]!.from === e.from, to: model.edges[j]!.to === e.to }] : []));
    const free = bypass(a, b, model.nodes.filter((n) => n.id !== e.from && n.id !== e.to).map((n) => solids.get(n.id)!.box), others, e.label?.trim(), limit, budget);
    if (!free) continue;
    paths[k] = free;
    out[k] = { points: free.map((p) => ({ x: p.x - a.x, y: p.y - a.y })), to: { x: b.x - a.x, y: b.y - a.y } };
  }
  return out;
}

/**
 * Après une disposition automatique (D-1276) : une flèche droite qui passerait derrière une étape devient à angle droit, si son chemin
 * traverse alors moins de formes. Les autres flèches ne changent pas.
 */
export function aroundSteps(model: DiagramModel): DiagramModel {
  if (model.edges.length * model.nodes.length > MAX_LOOKED) return model;
  const solids = solidsOf(model);
  const count = (m: DiagramModel) => {
    const detours = linkDetours(m);
    return m.edges.map((e, k) => {
      const [a, b] = [solids.get(e.from), solids.get(e.to)];
      return a && b ? behind(linkPoints(a.box, b.box, { aDiamond: a.diamond, bDiamond: b.diamond, elbow: e.route === 'elbow', detour: detours[k] }), solids, e) : 0;
    });
  };
  const before = count(model);
  if (!model.edges.some((e, k) => e.route !== 'elbow' && before[k]! > 0)) return model;
  const bent: DiagramModel = { ...model, edges: model.edges.map((e, k) => (e.route !== 'elbow' && before[k]! > 0 ? { ...e, route: 'elbow' } : e)) };
  const after = count(bent);
  const edges = bent.edges.map((e, k) => (after[k]! < before[k]! || model.edges[k]!.route === 'elbow' ? e : model.edges[k]!));
  return { ...model, edges, schemaVersion: diagramVersionOf({ ...model, edges }) };
}
