/**
 * TABLEAU-BLANC TB-1 — simplification des points d'un tracé (Ramer-Douglas-Peucker, fonction pure du noyau). Valeurs
 * écrites à la main.
 */
import { describe, expect, it } from 'vitest';
import { checkWhiteboard, WHITEBOARD_LIMITS } from '../../src/core/diagrams/whiteboard-model';
import { roundCoord, simplifyPoints, WHITEBOARD_SIMPLIFY_TOLERANCE } from '../../src/core/diagrams/whiteboard-simplify';

describe('TB-1 — simplification d’un tracé', () => {
  it('points alignés : seuls les deux bouts restent', () => {
    expect(simplifyPoints([0, 0, 1, 1, 2, 2, 3, 3, 10, 10], 1)).toEqual([0, 0, 10, 10]);
    expect(simplifyPoints([0, 0, 5, 0, 10, 0], 1)).toEqual([0, 0, 10, 0]);
  });

  it('un écart au-delà de la tolérance garde le point ; en deçà ou à la tolérance, il est retiré', () => {
    expect(simplifyPoints([0, 0, 5, 3, 10, 0], 1)).toEqual([0, 0, 5, 3, 10, 0]);
    expect(simplifyPoints([0, 0, 5, 0.5, 10, 0], 1)).toEqual([0, 0, 10, 0]);
    expect(simplifyPoints([0, 0, 5, 1, 10, 0], 1)).toEqual([0, 0, 10, 0]);
    expect(simplifyPoints([0, 0, 5, 1.1, 10, 0], 1)).toEqual([0, 0, 5, 1.1, 10, 0]);
  });

  it('angle droit et zigzag : les sommets restent, les points de chaque côté partent', () => {
    expect(simplifyPoints([0, 0, 0, 5, 0, 10, 5, 10, 10, 10], 1)).toEqual([0, 0, 0, 10, 10, 10]);
    expect(simplifyPoints([0, 0, 2, 4, 4, 0, 6, 4, 8, 0], 1)).toEqual([0, 0, 2, 4, 4, 0, 6, 4, 8, 0]);
    // Deux bosses : le point le plus éloigné d'abord, puis chaque moitié.
    expect(simplifyPoints([0, 0, 1, 0, 2, 5, 3, 0, 4, 0, 5, 0, 6, 6, 7, 0, 8, 0], 1)).toEqual([0, 0, 2, 5, 3, 0, 5, 0, 6, 6, 8, 0]);
  });

  it('tracé fermé (mêmes bouts) : l’écart se mesure au point de départ', () => {
    expect(simplifyPoints([0, 0, 10, 0, 10, 10, 0, 10, 0, 0], 1)).toEqual([0, 0, 10, 0, 10, 10, 0, 10, 0, 0]);
    expect(simplifyPoints([0, 0, 0.5, 0.5, 0, 0], 1)).toEqual([0, 0, 0, 0]);
  });

  it('point au-delà du bout du segment : écart mesuré au segment, pas à la droite', () => {
    // (20 ; 0) est sur la droite de (0 ; 0) à (10 ; 0), mais à 10 du segment : gardé.
    expect(simplifyPoints([0, 0, 20, 0, 10, 0], 1)).toEqual([0, 0, 20, 0, 10, 0]);
  });

  it('arrondi au dixième ; points redevenus identiques après l’arrondi retirés ; deux points au moins', () => {
    expect(roundCoord(1.26)).toBe(1.3);
    expect(roundCoord(-0.04)).toBe(0);
    expect(Object.is(roundCoord(-0.04), 0)).toBe(true);
    expect(simplifyPoints([0.04, 0.04, 9.96, 10.04], 1)).toEqual([0, 0, 10, 10]);
    expect(simplifyPoints([0, 0, 0.01, 0.02, 0.03, 0.01], 0)).toEqual([0, 0, 0, 0]);
    expect(simplifyPoints([3, 4, 3, 4], 1)).toEqual([3, 4, 3, 4]);
    expect(simplifyPoints([0, 0, 0.04, 0, 5, 5.04, 5.01, 5], 0)).toEqual([0, 0, 5, 5]);
  });

  it('tolérance nulle : seuls les points exactement alignés partent ; tolérance par défaut écrite', () => {
    expect(simplifyPoints([0, 0, 5, 0, 10, 0, 10, 5], 0)).toEqual([0, 0, 10, 0, 10, 5]);
    expect(WHITEBOARD_SIMPLIFY_TOLERANCE).toBe(1);
    expect(simplifyPoints([0, 0, 5, 1, 10, 0])).toEqual([0, 0, 10, 0]);
  });

  it('l’entrée n’est pas modifiée ; le résultat est admis par le modèle', () => {
    const input = [0.123, 0.456, 50.56, 80.44, 100.999, 0.001];
    const copy = [...input];
    const out = simplifyPoints(input, 1);
    expect(input).toEqual(copy);
    expect(out).toEqual([0.1, 0.5, 50.6, 80.4, 101, 0]);
    expect(checkWhiteboard({ schemaVersion: 2, kind: 'whiteboard', nodes: [], edges: [], strokes: [{ id: 't1', color: 'red', width: 'thin', points: out }] }).strokes[0]!.points).toEqual(out);
  });

  it.each([
    ['nombre impair de coordonnées', [0, 0, 1], 1, /nombre impair de coordonnées/],
    ['un seul point', [0, 0], 1, /deux points au moins/],
    ['NaN', [0, 0, Number.NaN, 1], 1, /nombre fini attendu/],
    ['infini', [0, 0, 1, Number.NEGATIVE_INFINITY], 1, /nombre fini attendu/],
    ['tolérance négative', [0, 0, 1, 1], -1, /tolérance/],
    ['tolérance NaN', [0, 0, 1, 1], Number.NaN, /tolérance/],
  ])('refus nommé : %s', (_name, points, tolerance, message) => {
    expect(() => simplifyPoints(points, tolerance)).toThrowError(message);
  });

  it('entrée bornée : 10 000 points bruts acceptés, 10 001 refusés avant tout calcul', () => {
    expect(WHITEBOARD_LIMITS.rawPoints).toBe(10_000);
    const line = (n: number) => Array.from({ length: 2 * n }, (_, k) => Math.floor(k / 2));
    expect(simplifyPoints(line(10_000), 1)).toEqual([0, 0, 9999, 9999]);
    expect(() => simplifyPoints(line(10_001), 1)).toThrowError(/plus de 10000 points/);
  });

  it('pire cas (zigzag de 10 000 points, aucun retiré) : fini sans épuiser la pile, tous les points rendus', () => {
    // Aucune mesure de durée (relance 1, R-TB4) : rendre les 10 000 points prouve la fin et la pile explicite.
    const zigzag = Array.from({ length: 20_000 }, (_, k) => (k % 2 === 0 ? k / 2 : (k >> 1) % 2 === 0 ? 0 : 50));
    expect(simplifyPoints(zigzag, 1)).toEqual(zigzag);
  });

  it('entrée bornée aux positions du modèle, avant l’arrondi : ±100 000 admis, au-delà refusé (relance 1, m4)', () => {
    expect(simplifyPoints([-100_000, 100_000, 100_000, -100_000], 1)).toEqual([-100_000, 100_000, 100_000, -100_000]);
    expect(() => simplifyPoints([0, 0, 1e6, 1e6], 1)).toThrowError(/^Tracé refusé : point 2 : position hors des bornes \(entre -100000 et 100000\)\.$/);
    // Une valeur finie mais démesurée ne donne jamais `Infinity` dans le calcul des distances : elle est refusée avant.
    expect(() => simplifyPoints([0, 0, 1e308, 1e308, 5, 5], 1)).toThrowError(/point 2 : position hors des bornes/);
    expect(() => simplifyPoints([0, 0, 5, -1e308], 1)).toThrowError(/point 2 : position hors des bornes/);
    // Avant l'arrondi : 100 000,04 s'arrondirait à 100 000, mais c'est l'entrée qui est contrôlée.
    expect(() => simplifyPoints([0, 0, 100_000.04, 0], 1)).toThrowError(/point 2 : position hors des bornes/);
    expect(() => simplifyPoints([-100_000.04, 0, 5, 5], 1)).toThrowError(/point 1 : position hors des bornes/);
  });

  it('spirale serrée de 5 000 points : nettement moins de points, mêmes bouts', () => {
    const spiral: number[] = [];
    for (let k = 0; k < 5000; k++) spiral.push(Math.cos(k / 50) * (k / 10), Math.sin(k / 50) * (k / 10));
    const out = simplifyPoints(spiral, 1);
    expect(out.length / 2).toBeLessThan(1500);
    expect(out.slice(0, 2)).toEqual([roundCoord(spiral[0]!), roundCoord(spiral[1]!)]);
    expect(out.slice(-2)).toEqual([roundCoord(spiral[9998]!), roundCoord(spiral[9999]!)]);
  });
});
