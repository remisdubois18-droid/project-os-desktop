/**
 * SCHEMAS relance 2 — noyau.
 * 1. Un schéma écrit par une version **plus récente** de l'application (`schemaVersion` plus grand que celui de ce poste) est refusé
 *    avec une phrase qui le dit, et une marque lisible par l'écran (`details.newerFormat`) : l'écran l'ouvre alors en lecture seule
 *    et n'enregistre rien (sinon l'enregistrement masquerait le travail de l'autre poste). Le contrôle passe **avant** la forme
 *    stricte : un format futur peut avoir des champs que ce poste ne connaît pas.
 * 2. Le service n'admet une réduction du PNG que si le dessin, à sa taille, ne tient pas dans les bornes.
 * 3. Un refus de taille ou de dimensions du PNG est marqué (`details.reason = 'png_too_large'`), pas un PNG altéré.
 */
import { describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { checkDiagram, checkPngBytes, DIAGRAM_PNG_LIMITS, DIAGRAM_ROUTED_SCHEMA_VERSION, newerDiagramFormat, parseDiagramBytes, pngMatchesDrawing } from '../../src/core/diagrams';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { sampleMindmap } from '../fixtures/schemas/models';

const refusalOf = (f: () => unknown): PosError => {
  try {
    f();
  } catch (e) {
    return e as PosError;
  }
  throw new Error('aucun refus');
};

describe('SCHEMAS relance 2 — format plus récent', () => {
  it('version au-delà de celle que ce poste lit : refus qui dit « écrit par une version plus récente de l’application », marqué pour l’écran', () => {
    const e = refusalOf(() => checkDiagram({ ...sampleMindmap(), schemaVersion: DIAGRAM_ROUTED_SCHEMA_VERSION + 1 }));
    expect(e).toBeInstanceOf(PosError);
    expect(e.code).toBe('VALIDATION');
    expect(e.message).toContain('écrit par une version plus récente de l’application');
    expect(newerDiagramFormat(e.details)).toBe(DIAGRAM_ROUTED_SCHEMA_VERSION + 1);
  });

  it('format futur avec des champs inconnus : toujours « plus récent », jamais « champ inconnu »', () => {
    const future = { ...sampleMindmap(), schemaVersion: 7, theme: 'sombre', nodes: sampleMindmap().nodes.map((n) => ({ ...n, icon: 'étoile' })) };
    const e = refusalOf(() => parseDiagramBytes(new TextEncoder().encode(JSON.stringify(future))));
    expect(e.message).toContain('version plus récente');
    expect(newerDiagramFormat(e.details)).toBe(7);
  });

  it('un format plus ancien, non entier ou non numérique n’est pas « plus récent »', () => {
    for (const v of [0, 1.5, '2', null]) {
      const e = refusalOf(() => checkDiagram({ ...sampleMindmap(), schemaVersion: v }));
      expect(e.code).toBe('VALIDATION');
      expect(newerDiagramFormat(e.details)).toBeNull();
      expect(e.message).not.toContain('plus récente');
    }
    expect(newerDiagramFormat(undefined)).toBeNull();
    expect(newerDiagramFormat({ newerFormat: 1 })).toBeNull();
    expect(newerDiagramFormat({ newerFormat: 'x' })).toBeNull();
    expect(newerDiagramFormat({ newerFormat: 2.5 })).toBeNull();
  });
});

describe('SCHEMAS relance 2 — PNG', () => {
  it('dessin qui tient à sa taille : aucune réduction admise', () => {
    const drawing = { width: 300, height: 120 };
    expect(pngMatchesDrawing({ width: 300, height: 120 }, drawing)).toBe(true);
    expect(pngMatchesDrawing({ width: 150, height: 60 }, drawing)).toBe(false);
    expect(pngMatchesDrawing({ width: 100, height: 40 }, drawing)).toBe(false);
  });

  it('dessin plus grand que les bornes : réduction admise', () => {
    const drawing = { width: 20_000, height: 100 };
    expect(pngMatchesDrawing({ width: 10_000, height: 50 }, drawing)).toBe(true);
  });

  it('refus de taille ou de dimensions marqué « png_too_large » ; PNG altéré non marqué', () => {
    const big = refusalOf(() => checkPngBytes(new Uint8Array(DIAGRAM_PNG_LIMITS.maxBytes + 1)));
    expect((big.details as { reason?: string } | undefined)?.reason).toBe('png_too_large');
    const wide = refusalOf(() => checkPngBytes(makePng(DIAGRAM_PNG_LIMITS.maxSide + 1, 1)));
    expect((wide.details as { reason?: string } | undefined)?.reason).toBe('png_too_large');
    const bytes = makePng(4, 4);
    const at = bytes.length - 20;
    bytes[at] = bytes[at]! ^ 0xff;
    const altered = refusalOf(() => checkPngBytes(bytes));
    expect(altered.message).toMatch(/^Image refusée/);
    expect((altered.details as { reason?: string } | undefined)?.reason).toBeUndefined();
  });
});
