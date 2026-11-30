/**
 * TABLEAU-BLANC TB-4 — logique du crayon (`components/diagram/whiteboard-ink-points.ts`) : une suite de positions du
 * pointeur devient un tracé simplifié (réemploi de `simplifyPoints` du noyau), arrondi au dixième, borné par les bornes
 * du modèle (`WHITEBOARD_LIMITS`) : points bruts coupés **avant** la simplification, points rangés coupés **après** ; un
 * tracé coupé le dit par une phrase rendue à l'appelant (jamais en console). Le geste réel à la souris est éprouvé par
 * l'e2e de TB-5.
 */
import { describe, expect, it, vi } from 'vitest';
import { checkWhiteboard, WHITEBOARD_LIMITS } from '../../src/core/diagrams';
import { addInkPoint, finishInk, startInk } from '../../src/renderer/components/diagram/whiteboard-ink-points';
import { addStroke } from '../../src/renderer/features/diagrams/whiteboard-ops';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';

const draw = (pts: readonly (readonly [number, number])[]) => {
  const c = startInk();
  for (const [x, y] of pts) addInkPoint(c, x, y);
  return finishInk(c);
};

describe('TABLEAU-BLANC TB-4 — du pointeur au tracé', () => {
  it('ligne presque droite : simplifiée aux deux bouts, arrondie au dixième (valeurs écrites à la main)', () => {
    const r = draw([
      [0.04, 0.04],
      [10.02, 0.3],
      [20.01, -0.2],
      [30.06, 0.12],
    ]);
    expect(r).toEqual({ ok: true, points: [0, 0, 30.1, 0.1], notice: null });
  });

  it('un angle est gardé ; positions identiques consécutives réunies ; valeurs non finies ignorées', () => {
    const c = startInk();
    for (const [x, y] of [
      [0, 0],
      [0, 0],
      [50, 0],
      [Number.NaN, 3],
      [50, 50],
      [50, Number.POSITIVE_INFINITY],
    ] as const)
      addInkPoint(c, x, y);
    expect(c.points).toEqual([0, 0, 50, 0, 50, 50]);
    expect(finishInk(c)).toEqual({ ok: true, points: [0, 0, 50, 0, 50, 50], notice: null });
  });

  it('un simple clic laisse un point posé (deux points confondus) ; aucun point : refus dit', () => {
    expect(draw([[12.34, 5.67]])).toEqual({ ok: true, points: [12.3, 5.7, 12.3, 5.7], notice: null });
    expect(finishInk(startInk())).toEqual({ ok: false, message: 'Aucun point tracé.' });
  });

  it('le tracé rendu est accepté par le noyau et rangé par l’opération', () => {
    const r = draw(Array.from({ length: 200 }, (_, k) => [k, Math.round(40 * Math.sin(k / 10))] as const));
    if (!r.ok) throw new Error(r.message);
    const op = addStroke(sampleWhiteboard(), 't9', r.points, 'green', 'medium');
    expect(op.ok).toBe(true);
    if (op.ok) expect(checkWhiteboard(op.model).strokes.at(-1)?.points).toEqual(r.points);
  });

  it('position hors des bornes du modèle : refus du noyau, rendu en texte', () => {
    expect(draw([
      [0, 0],
      [200_000, 0],
    ])).toEqual({ ok: false, message: 'Tracé refusé : point 2 : position hors des bornes (entre -100000 et 100000).' });
  });
});

describe('TABLEAU-BLANC TB-4 — bornes du tracé', () => {
  it('points bruts : au-delà de rawPoints, la suite n’est plus gardée (coupée avant la simplification) et le tracé le dit', () => {
    const c = startInk();
    let accepted = 0;
    for (let k = 0; k < WHITEBOARD_LIMITS.rawPoints + 50; k++) if (addInkPoint(c, k % 2 === 0 ? 0 : 30, k)) accepted++;
    expect(accepted).toBe(WHITEBOARD_LIMITS.rawPoints);
    expect(c.points.length).toBe(2 * WHITEBOARD_LIMITS.rawPoints);
    expect(c.cut).toBe(true);
    const r = finishInk(c);
    if (!r.ok) throw new Error(r.message);
    expect(r.notice).toMatch(/^Tracé coupé/);
    expect(r.points.length).toBeLessThanOrEqual(2 * WHITEBOARD_LIMITS.pointsPerStroke);
  });

  it('points rangés : un zigzag dont aucun point ne part est coupé à pointsPerStroke après la simplification, et le dit', () => {
    // 8 000 points bruts (sous rawPoints) en zigzag de 30 : la simplification les garde tous, au-delà des 5 000 admis.
    const zigzag = Array.from({ length: 8000 }, (_, k) => [k, k % 2 === 0 ? 0 : 30] as const);
    const r = draw(zigzag);
    if (!r.ok) throw new Error(r.message);
    expect(r.points.length).toBe(2 * WHITEBOARD_LIMITS.pointsPerStroke);
    expect(r.points.slice(0, 6)).toEqual([0, 0, 1, 30, 2, 0]);
    expect(r.notice).toBe(`Tracé coupé : un tracé garde ${WHITEBOARD_LIMITS.pointsPerStroke} points au plus ; la fin du geste n’est pas gardée.`);
    expect(addStroke(sampleWhiteboard(), 't9', r.points, 'red', 'thin').ok).toBe(true);
  });

  it('aucune phrase en console', () => {
    const spies = (['log', 'warn', 'error', 'info'] as const).map((k) => vi.spyOn(console, k).mockImplementation(() => undefined));
    const c = startInk();
    for (let k = 0; k < WHITEBOARD_LIMITS.rawPoints + 10; k++) addInkPoint(c, k % 2 === 0 ? 0 : 30, k);
    finishInk(c);
    finishInk(startInk());
    for (const s of spies) {
      expect(s).not.toHaveBeenCalled();
      s.mockRestore();
    }
  });
});
