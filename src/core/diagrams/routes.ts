/**
 * Tracé d'une flèche (D-1175) : droit, ou à angle droit. Une seule règle pour l'écran, l'écrivain SVG (donc PNG et PDF) et l'export Visio.
 *
 * À angle droit, la flèche part du milieu d'un côté et arrive au milieu d'un côté : tout droit entre deux formes alignées, sinon en trois
 * traits. Elle passe à côté (`detour`) quand une forme alignée est sur son chemin ou quand la flèche du retour y est déjà.
 *
 * Fichier sans autre valeur importée du dossier que `geometry.ts` et `svg-parts.ts`. Fonctions pures.
 */
import { nodeBox, type Box } from './geometry';
import type { DiagramModel } from './model';
import { borderPoint } from './svg-parts';

export interface RoutePoint {
  x: number;
  y: number;
}
/** Côté du détour : `after`, en dessous ou à droite ; `before`, au-dessus ou à gauche. */
export type Detour = 'after' | 'before';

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
/** Distance entre un détour et la plus avancée des deux formes. */
const DETOUR = 24;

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
function around(a: Box, b: Box, detour: Detour): RoutePoint[] {
  const under = detour === 'after';
  const y = under ? Math.max(a.y + a.h, b.y + b.h) + DETOUR : Math.min(a.y, b.y) - DETOUR;
  const [ax, bx] = [middle(a).x, middle(b).x];
  return [{ x: ax, y: under ? a.y + a.h : a.y }, { x: ax, y }, { x: bx, y }, { x: bx, y: under ? b.y + b.h : b.y }];
}

/** Points de la flèche de `a` vers `b` : deux pour un trait droit, quatre pour un trait coudé. */
export function linkPoints(a: Box, b: Box, shape: LinkShape): RoutePoint[] {
  const gap = gaps(a, b);
  if (!shape.elbow || Math.max(gap.x, gap.y) < MIN_GAP) {
    const { from, to } = linkEnds(a, b, shape.aDiamond, shape.bDiamond);
    return [from, to];
  }
  let lies = gap.x >= gap.y;
  let detour = shape.detour;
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

/** Détour de chaque flèche à angle droit qui en a besoin, dans l'ordre des flèches du schéma ; `undefined` : aucun. */
export function linkDetours(model: DiagramModel): (Detour | undefined)[] {
  if (!model.edges.some((e) => e.route === 'elbow')) return model.edges.map(() => undefined);
  const boxes = model.nodes.map((n) => ({ id: n.id, box: nodeBox(model, n) }));
  const byId = new Map(boxes.map((n) => [n.id, n.box]));
  const rank = new Map(model.edges.map((e, k) => [pair(e.from, e.to), k]));
  return model.edges.map((e, k) => {
    const [a, b] = [byId.get(e.from), byId.get(e.to)];
    if (e.route !== 'elbow' || !a || !b) return undefined;
    // Un aller et un retour : le second des deux s'écarte ; une flèche droite, elle, ne s'écarte jamais.
    const back = rank.get(pair(e.to, e.from));
    const twin = back !== undefined && (model.edges[back]!.route !== 'elbow' || back < k);
    const gap = gaps(a, b);
    let blocked = false;
    if (Math.min(gap.x, gap.y) < MIN_GAP && Math.max(gap.x, gap.y) >= MIN_GAP) {
      const lies = gap.x >= gap.y;
      const [s, t] = lies ? [a, b] : [turnBox(a), turnBox(b)];
      const [left, right] = s.x < t.x ? [s.x + s.w, t.x] : [t.x + t.w, s.x];
      const [cs, ct] = [middle(s).y, middle(t).y];
      const [top, bottom] = [Math.min(cs, ct), Math.max(cs, ct)];
      blocked = boxes.some(({ id, box }) => {
        if (id === e.from || id === e.to) return false;
        const o = lies ? box : turnBox(box);
        return o.x < right && o.x + o.w > left && o.y < bottom + 1 && o.y + o.h > top - 1;
      });
    }
    return twin && blocked ? 'before' : twin || blocked ? 'after' : undefined;
  });
}
