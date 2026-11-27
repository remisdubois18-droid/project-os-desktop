/**
 * Simplification des points d'un tracé à main levée (chantier TABLEAU-BLANC, étape TB-1) : algorithme de
 * Ramer-Douglas-Peucker, écrit ici (aucune bibliothèque), puis arrondi au dixième — la forme que le modèle exige
 * (`whiteboard-model.ts`). Fonction pure, itérative (pile explicite : un tracé de 10 000 points ne creuse pas la pile).
 *
 * Le pire cas est quadratique (un zigzag dont aucun point ne part) : l'entrée est bornée (`WHITEBOARD_LIMITS.rawPoints`),
 * l'appelant coupe un tracé plus long avant de simplifier.
 */
import { PosError } from '../contracts/errors';
import { DIAGRAM_LIMITS } from './model-rules';
import { WHITEBOARD_LIMITS } from './whiteboard-model';

/** Écart au plus, en points du dessin, entre le tracé rangé et le tracé dessiné (choix réversible). */
export const WHITEBOARD_SIMPLIFY_TOLERANCE = 1;

/** Coordonnée arrondie au dixième (jamais « -0 »). */
export function roundCoord(v: number): number {
  const r = Math.round(v * 10) / 10;
  return r === 0 ? 0 : r;
}

const refusal = (detail: string) => new PosError('VALIDATION', `Tracé refusé : ${detail}`);

/** Carré de la distance du point `p` au **segment** `[a ; b]` (au point `a` si `a` et `b` sont confondus). */
function segmentDistance2(pts: readonly number[], p: number, a: number, b: number): number {
  const ax = pts[2 * a]!;
  const ay = pts[2 * a + 1]!;
  const dx = pts[2 * b]! - ax;
  const dy = pts[2 * b + 1]! - ay;
  const px = pts[2 * p]! - ax;
  const py = pts[2 * p + 1]! - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, (px * dx + py * dy) / len2));
  const ex = px - t * dx;
  const ey = py - t * dy;
  return ex * ex + ey * ey;
}

/**
 * Simplifie une suite plate `[x0, y0, x1, y1, …]` : un point n'est gardé que s'il s'écarte de plus de `tolerance` du segment
 * qui joint ses voisins gardés ; les deux bouts restent. Le résultat est arrondi au dixième, sans deux points consécutifs
 * identiques, avec deux points au moins. L'entrée n'est pas modifiée. Chaque valeur reçue est un nombre fini dans les bornes
 * des positions du modèle (`DIAGRAM_LIMITS.coord`), sinon refus nommé.
 */
export function simplifyPoints(points: readonly number[], tolerance: number = WHITEBOARD_SIMPLIFY_TOLERANCE): number[] {
  if (!Number.isFinite(tolerance) || tolerance < 0) throw refusal('tolérance de simplification invalide (nombre positif ou nul attendu).');
  if (points.length % 2 !== 0) throw refusal('nombre impair de coordonnées.');
  const n = points.length / 2;
  if (n < 2) throw refusal('deux points au moins.');
  if (n > WHITEBOARD_LIMITS.rawPoints) throw refusal(`plus de ${WHITEBOARD_LIMITS.rawPoints} points à simplifier.`);
  for (let k = 0; k < points.length; k++) {
    const v = points[k];
    if (typeof v !== 'number' || !Number.isFinite(v)) throw refusal(`point ${Math.floor(k / 2) + 1} : nombre fini attendu.`);
    // Borne des positions du modèle, contrôlée sur l'entrée (avant l'arrondi) : le calcul des distances reste fini.
    if (Math.abs(v) > DIAGRAM_LIMITS.coord) throw refusal(`point ${Math.floor(k / 2) + 1} : position hors des bornes (entre -${DIAGRAM_LIMITS.coord} et ${DIAGRAM_LIMITS.coord}).`);
  }

  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  const limit2 = tolerance * tolerance;
  const stack: number[] = [0, n - 1];
  while (stack.length > 0) {
    const last = stack.pop()!;
    const first = stack.pop()!;
    let far = -1;
    let farDistance2 = limit2;
    for (let p = first + 1; p < last; p++) {
      const d2 = segmentDistance2(points, p, first, last);
      if (d2 > farDistance2) {
        far = p;
        farDistance2 = d2;
      }
    }
    if (far === -1) continue;
    keep[far] = 1;
    stack.push(first, far, far, last);
  }

  const out: number[] = [];
  for (let p = 0; p < n; p++) {
    if (keep[p] !== 1) continue;
    const x = roundCoord(points[2 * p]!);
    const y = roundCoord(points[2 * p + 1]!);
    if (out.length >= 2 && out[out.length - 2] === x && out[out.length - 1] === y) continue;
    out.push(x, y);
  }
  // Tout le tracé tient en un point après l'arrondi : il reste un point posé (deux points confondus).
  if (out.length === 2) out.push(out[0]!, out[1]!);
  return out;
}
