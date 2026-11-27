/**
 * Logique du crayon du tableau blanc (chantier TABLEAU-BLANC, étape TB-4), sans React ni brique : la suite des positions du
 * pointeur (en points du dessin) devient un tracé prêt à ranger. Réemploi du noyau : simplification et arrondi
 * (`simplifyPoints`), bornes (`WHITEBOARD_LIMITS`) ; aucune règle recopiée.
 *
 * Bornes : les points bruts sont coupés **avant** la simplification (`rawPoints` : son pire cas est quadratique) ; les
 * points rangés sont coupés **après** (`pointsPerStroke`). Un tracé coupé garde son début et le dit par une phrase rendue à
 * l'appelant, affichée sous le canevas (jamais en console). Le nombre de tracés et le total des points sont jugés par le
 * noyau au rangement (`addStroke` de `features/diagrams/whiteboard-ops.ts`).
 */
import { PosError } from '../../../core/contracts/errors';
import { simplifyPoints, WHITEBOARD_LIMITS } from '../../../core/diagrams';

/** Points reçus pendant un geste : suite plate `[x0, y0, x1, y1, …]`, et vrai si la suite a été coupée. */
export interface InkCapture {
  points: number[];
  cut: boolean;
}

export type InkResult = { ok: true; points: number[]; notice: string | null } | { ok: false; message: string };

export function startInk(): InkCapture {
  return { points: [], cut: false };
}

/**
 * Ajoute une position au geste en cours ; rend faux si elle n'est pas gardée (valeur non finie, même position que la
 * précédente, ou borne des points bruts atteinte : la suite du geste est alors coupée).
 */
export function addInkPoint(capture: InkCapture, x: number, y: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const n = capture.points.length;
  if (n >= 2 && capture.points[n - 2] === x && capture.points[n - 1] === y) return false;
  if (n >= 2 * WHITEBOARD_LIMITS.rawPoints) {
    capture.cut = true;
    return false;
  }
  capture.points.push(x, y);
  return true;
}

const cutNotice = `Tracé coupé : un tracé garde ${WHITEBOARD_LIMITS.pointsPerStroke} points au plus ; la fin du geste n’est pas gardée.`;
const rawCutNotice = `Tracé coupé : un geste compte ${WHITEBOARD_LIMITS.rawPoints} positions au plus ; la fin du geste n’est pas gardée.`;

/** Fin du geste : tracé simplifié, arrondi au dixième et borné, ou refus en texte. Un simple clic laisse un point posé. */
export function finishInk(capture: InkCapture): InkResult {
  const raw = capture.points.length === 2 ? [...capture.points, ...capture.points] : capture.points;
  if (raw.length === 0) return { ok: false, message: 'Aucun point tracé.' };
  let points: number[];
  try {
    points = simplifyPoints(raw);
  } catch (e) {
    return { ok: false, message: PosError.is(e) ? e.message : 'Ce tracé ne peut pas être gardé.' };
  }
  if (points.length > 2 * WHITEBOARD_LIMITS.pointsPerStroke) return { ok: true, points: points.slice(0, 2 * WHITEBOARD_LIMITS.pointsPerStroke), notice: cutNotice };
  return { ok: true, points, notice: capture.cut ? rawCutNotice : null };
}
