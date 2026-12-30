/**
 * Place du texte d'une flèche, commune à l'écran, à l'écrivain SVG et à l'export Visio. `svg-writer.ts` réexporte ces fonctions par leur nom.
 * Fichier sans autre valeur importée du dossier que `svg-parts.ts`. Fonctions pures.
 */
import type { Box } from './geometry';
import type { LabelSide, RoutePoint } from './routes';
import { CHAR_W, LINE_HEIGHT, signs, wrapLabel } from './svg-parts';

/** Trait qui doit se voir de chaque côté de son étiquette : de quoi reconnaître la ligne et sa pointe. */
const SHOWN = 16;

/**
 * Étiquette d'un lien : au milieu du trait quand il se voit encore de chaque côté, sinon au-dessus ou à droite (SD-15). Entre deux formes trop
 * proches pour elle, elle passe au-dessus des deux (`top` : le haut de la plus haute).
 */
export function placeLabel(text: string, from: { x: number; y: number }, to: { x: number; y: number }, top: number): { lines: string[]; box: Box } {
  const lines = wrapLabel(text, 28, 2);
  const w = Math.max(...lines.map((l) => signs(l))) * CHAR_W + 10;
  const h = lines.length * LINE_HEIGHT + 4;
  const [dx, dy] = [Math.abs(to.x - from.x), Math.abs(to.y - from.y)];
  let cx = (from.x + to.x) / 2;
  let cy = (from.y + to.y) / 2;
  const hidden = dx >= dy ? w * Math.hypot(1, dx ? dy / dx : 0) : h * Math.hypot(1, dy ? dx / dy : 0);
  if (Math.hypot(dx, dy) < hidden + 2 * SHOWN) {
    if (dx < dy) cx += w / 2 + 6 + (h / 2) * (dx / dy);
    else if (dx >= w) cy -= h / 2 + 4 + (w / 2) * (dy / dx);
    else cy = top - h / 2 - 2;
  }
  return { lines, box: { x: cx - w / 2, y: cy - h / 2, w, h } };
}

export const touches = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Flèche qui contourne d'autres formes (D-1276) : son texte se pose au milieu du plus long de ses traits où il laisse voir la ligne. */
function longLabel(text: string, points: readonly RoutePoint[], a: Box, b: Box, top: number): { lines: string[]; box: Box } {
  const parts = points.slice(1).map((q, k) => ({ p: points[k]!, q, long: Math.abs(points[k]!.x - q.x) + Math.abs(points[k]!.y - q.y) }));
  parts.sort((one, two) => two.long - one.long);
  for (const { p, q, long } of parts) {
    const { lines, box } = placeLabel(text, p, q, top);
    if (long < (p.x === q.x ? box.h : box.w) + 2 * SHOWN) continue;
    const at = { ...box, x: (p.x + q.x - box.w) / 2, y: (p.y + q.y - box.h) / 2 };
    if (!touches(at, a) && !touches(at, b)) return { lines, box: at };
  }
  return placeLabel(text, parts[0]!.p, parts[0]!.q, top);
}

/** Étiquette d'une flèche entre `a` et `b` : sur le trait droit, ou sur le trait du milieu d'une flèche coudée, sans couvrir les deux formes. */
export function routeLabel(text: string, points: readonly RoutePoint[], a: Box, b: Box, side?: LabelSide): { lines: string[]; box: Box } {
  const top = Math.min(a.y, b.y);
  if (points.length === 2) return placeLabel(text, points[0]!, points[1]!, top);
  if (points.length !== 4) return longLabel(text, points, a, b, top);
  const [p, q] = [points[1]!, points[2]!];
  const { lines, box } = placeLabel(text, p, q, top);
  const { w, h } = box;
  const [cx, cy] = [(p.x + q.x) / 2, (p.y + q.y) / 2];
  const upright = Math.abs(p.x - q.x) < Math.abs(p.y - q.y);
  // Sur le trait du milieu quand il se voit encore de chaque côté ; sinon au-dessus ou en dessous du petit
  // coude (`side`, ou le côté où il va), ou à sa droite.
  const shown = Math.abs(p.x - q.x) + Math.abs(p.y - q.y) >= (upright ? h : w) + 2 * SHOWN;
  const at = shown ? { x: cx - w / 2, y: cy - h / 2 } : upright ? { x: cx - w / 2, y: (side ?? (q.y > p.y ? 'down' : 'up')) === 'down' ? Math.max(p.y, q.y) + 4 : Math.min(p.y, q.y) - h - 4 } : { x: Math.max(p.x, q.x) + 6, y: cy - h / 2 };
  const near = { ...at, w, h };
  if (!touches(near, a) && !touches(near, b)) return { lines, box: near };
  // Pas la place entre les formes : au-dessus des deux, ou à leur droite.
  return { lines, box: upright ? { ...near, x: cx - w / 2, y: top - h - 2 } : { ...near, x: Math.max(a.x + a.w, b.x + b.w) + 6 } };
}
