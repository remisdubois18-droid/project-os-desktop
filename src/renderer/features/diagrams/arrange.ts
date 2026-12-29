/** Aligner et répartir des cadres : calcul commun au tableau blanc (D-592) et aux schémas (D-960). Fonctions pures. */
import type { Box } from '../../../core/diagrams';

export type AlignSide = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';
export const ALIGN_LABELS: Readonly<Record<AlignSide, string>> = { left: 'À gauche', center: 'Au centre', right: 'À droite', top: 'En haut', middle: 'Au milieu', bottom: 'En bas' };

export type Shift = readonly [dx: number, dy: number];

export const isStill = (shifts: Iterable<Shift>): boolean => [...shifts].every(([dx, dy]) => Math.round(dx) === 0 && Math.round(dy) === 0);

/** Décalage de chaque cadre pour l'aligner sur les repères (`marks`). */
export function alignShifts(list: readonly Box[], side: AlignSide, marks: readonly Box[] = list): Shift[] {
  const [left, top] = [Math.min(...marks.map((b) => b.x)), Math.min(...marks.map((b) => b.y))];
  const [right, bottom] = [Math.max(...marks.map((b) => b.x + b.w)), Math.max(...marks.map((b) => b.y + b.h))];
  return list.map((b) => [
    side === 'left' ? left - b.x : side === 'right' ? right - b.x - b.w : side === 'center' ? (left + right) / 2 - b.x - b.w / 2 : 0,
    side === 'top' ? top - b.y : side === 'bottom' ? bottom - b.y - b.h : side === 'middle' ? (top + bottom) / 2 - b.y - b.h / 2 : 0,
  ]);
}

/** Même espace entre les cadres ; le premier et le dernier ne bougent pas. Rendu dans l'ordre reçu. */
export function distributeShifts(list: readonly Box[], axis: 'x' | 'y'): Shift[] {
  const size = axis === 'x' ? 'w' : 'h';
  const order = list.map((b, k) => ({ b, k })).sort((p, q) => p.b[axis] - q.b[axis]);
  const [first, last] = [order[0]?.b, order[order.length - 1]?.b];
  const out: Shift[] = list.map(() => [0, 0]);
  if (!first || !last) return out;
  const gap = (last[axis] + last[size] - first[axis] - list.reduce((n, b) => n + b[size], 0)) / (list.length - 1);
  let at = first[axis];
  for (const { b, k } of order) {
    out[k] = axis === 'x' ? [at - b.x, 0] : [0, at - b.y];
    at += b[size] + gap;
  }
  return out;
}
