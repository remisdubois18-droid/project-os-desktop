/**
 * SCHEMAS relance 1 — PNG d'un grand schéma. Un dessin plus grand que la borne de côté du PNG (16 384 points) n'est plus refusé
 * sans issue : l'écran le **réduit** (facteur 1/2 à 1/64), et le service admet ces réductions, et elles seules, en plus des
 * agrandissements entiers 1 à 4. Une procédure d'une soixantaine d'étapes (cas relevé par la relecture : environ 63) s'exporte donc en PNG.
 */
import { describe, expect, it } from 'vitest';
import { checkPngBytes, DIAGRAM_PNG_LIMITS, diagramSvg, PNG_MAX_PIXELS, PNG_MAX_REDUCTION, pngMatchesDrawing, pngScaleFor, pngSize, type DiagramModel } from '../../src/core/diagrams';
import { makePng } from '../fixtures/visionneuse/image-builder';

/** Procédure de `steps` étapes en ligne, de gauche à droite (comme la disposition automatique). */
function longProcedure(steps: number): DiagramModel {
  const nodes = Array.from({ length: steps }, (_, k) => ({ id: `s${k + 1}`, label: `Étape ${k + 1}`, x: k * 260, y: 0, shape: (k === 0 ? 'start' : k === steps - 1 ? 'end' : 'step') as 'start' | 'end' | 'step' }));
  const edges = nodes.slice(1).map((n, k) => ({ from: nodes[k]!.id, to: n.id }));
  return { schemaVersion: 1, kind: 'procedure', nodes, edges };
}

describe('SCHEMAS relance 1 — PNG d’un grand schéma', () => {
  it('procédure de 64 étapes : le dessin dépasse la borne ; l’image est réduite, tient dans les bornes et est admise par le service', () => {
    const drawing = diagramSvg(longProcedure(64), { title: 'Grande procédure' });
    expect(drawing.width).toBeGreaterThan(DIAGRAM_PNG_LIMITS.maxSide);
    const scale = pngScaleFor(drawing);
    expect(scale).not.toBeNull();
    expect(scale!).toBeLessThan(1);
    const size = pngSize(drawing, scale!);
    expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(DIAGRAM_PNG_LIMITS.maxSide);
    expect(size.width * size.height).toBeLessThanOrEqual(PNG_MAX_PIXELS);
    expect(pngMatchesDrawing(size, drawing)).toBe(true);
    expect(checkPngBytes(makePng(size.width, size.height))).toEqual(size);
  });

  it('la réduction est la plus petite qui suffit (1/2 ici)', () => {
    expect(pngScaleFor({ width: 16_385, height: 300 })).toBe(1 / 2);
    expect(pngScaleFor({ width: 16_384, height: 300 })).toBe(1);
    expect(pngScaleFor({ width: 40_000, height: 300 })).toBe(1 / 3);
  });

  it('surface bornée : un dessin carré qui tient en côté mais pas en surface est réduit', () => {
    const scale = pngScaleFor({ width: 12_000, height: 12_000 })!;
    expect(scale).toBeLessThan(1);
    const size = pngSize({ width: 12_000, height: 12_000 }, scale);
    expect(size.width * size.height).toBeLessThanOrEqual(PNG_MAX_PIXELS);
  });

  it('le service n’admet que les réductions 1/2 à 1/64 du dessin, arrondies, et rien d’autre', () => {
    const drawing = { width: 30_001, height: 401 };
    for (let d = 2; d <= PNG_MAX_REDUCTION; d++) expect(pngMatchesDrawing(pngSize(drawing, 1 / d), drawing), `1/${d}`).toBe(true);
    const half = pngSize(drawing, 1 / 2);
    for (const image of [{ width: half.width + 1, height: half.height }, { width: half.width, height: half.height - 1 }, pngSize(drawing, 1 / (PNG_MAX_REDUCTION + 1)), pngSize(drawing, 2 / 3)]) expect(pngMatchesDrawing(image, drawing)).toBe(false);
  });

  it('un dessin que même 1/64 ne ferait pas tenir : aucun facteur (l’écran renvoie au SVG ou au PDF)', () => {
    expect(pngScaleFor({ width: DIAGRAM_PNG_LIMITS.maxSide * PNG_MAX_REDUCTION + 64, height: 10 })).toBeNull();
  });
});
