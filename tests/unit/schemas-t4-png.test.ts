/**
 * SCHEMAS T4 — contrôle pur d'un PNG reçu de la fenêtre : un PNG et rien d'autre (signature, morceaux bien formés jusqu'au
 * dernier octet, sommes de contrôle), dimensions bornées, et accord avec le dessin du noyau à un facteur entier près.
 */
import { describe, expect, it } from 'vitest';
import { checkPngBytes, DIAGRAM_PNG_LIMITS, PNG_SCALES, pngMatchesDrawing, pngScaleFor } from '../../src/core/diagrams';
import { makePng } from '../fixtures/visionneuse/image-builder';

describe('SCHEMAS T4 — contrôle d’un PNG', () => {
  it('un PNG bien formé : ses dimensions', () => {
    expect(checkPngBytes(makePng(640, 320))).toEqual({ width: 640, height: 320 });
    expect(checkPngBytes(new Uint8Array(makePng(1, 1)))).toEqual({ width: 1, height: 1 });
    // Vue décalée dans un tampon plus grand : seules ses bornes comptent.
    const padded = Buffer.concat([Buffer.alloc(7, 0xaa), makePng(8, 4), Buffer.alloc(5, 0xbb)]);
    const image = makePng(8, 4);
    expect(checkPngBytes(padded.subarray(7, 7 + image.length))).toEqual({ width: 8, height: 4 });
  });

  it.each([
    ['vide', new Uint8Array(0), /n’est pas un PNG/],
    ['signature seule', makePng(4, 4).subarray(0, 8), /PNG incomplet/],
    ['premier morceau qui n’est pas IHDR', Buffer.concat([makePng(4, 4).subarray(0, 8), makePng(4, 4).subarray(33)]), /n’est pas un PNG/],
    ['tronqué au milieu d’un morceau', makePng(4, 4).subarray(0, 40), /PNG incomplet/],
    ['sans IEND', makePng(4, 4).subarray(0, makePng(4, 4).length - 12), /PNG incomplet/],
    ['longueur de morceau démesurée', (() => { const b = Buffer.from(makePng(4, 4)); b.writeUInt32BE(0xfffffff0, 33); return b; })(), /PNG incomplet/],
    ['octet ajouté après IEND', Buffer.concat([makePng(4, 4), Buffer.from([0])]), /octets après la fin/],
    ['second PNG collé à la suite', Buffer.concat([makePng(4, 4), makePng(4, 4)]), /octets après la fin/],
    ['largeur nulle', makePng(0, 4), /dimensions hors des bornes/],
    ['côté au-delà de la borne', makePng(1, DIAGRAM_PNG_LIMITS.maxSide + 1), /dimensions hors des bornes/],
  ])('refusé : %s', (_name, bytes, message) => {
    expect(() => checkPngBytes(bytes)).toThrowError(message);
    expect(() => checkPngBytes(bytes)).toThrowError(/^Image refusée : .* Rien n’a été écrit\.$/);
  });

  it('un octet changé n’importe où dans un morceau : somme de contrôle fausse', () => {
    const image = makePng(16, 16);
    for (const at of [12, 20, 30, 45, image.length - 6]) {
      const altered = Buffer.from(image);
      altered[at] = altered[at]! ^ 0x01;
      expect(() => checkPngBytes(altered), `octet ${at}`).toThrowError(/somme de contrôle|n’est pas un PNG|PNG incomplet/);
    }
  });

  it('au-delà de 16 Mio : refusé avant tout parcours (des octets qui ne sont pas un PNG donnent le même refus)', () => {
    expect(() => checkPngBytes(new Uint8Array(DIAGRAM_PNG_LIMITS.maxBytes + 1))).toThrowError(/dépasse 16 Mio/);
  });
});

describe('SCHEMAS T4 — accord entre l’image et le dessin', () => {
  it('mêmes dimensions à un facteur entier de 1 à 4 ; tout autre rapport refusé', () => {
    const drawing = { width: 300, height: 120 };
    for (const k of PNG_SCALES) expect(pngMatchesDrawing({ width: 300 * k, height: 120 * k }, drawing)).toBe(true);
    // Relance 1 : la moitié (150 × 60) est une réduction admise (grands schémas) ; elle est éprouvée dans `schemas-r1-png`.
    for (const image of [{ width: 301, height: 120 }, { width: 600, height: 360 }, { width: 1500, height: 600 }, { width: 200, height: 80 }, { width: 120, height: 300 }]) expect(pngMatchesDrawing(image, drawing)).toBe(false);
  });

  it('facteur choisi par l’écran : 2, sauf pour un dessin très grand', () => {
    expect(pngScaleFor({ width: 800, height: 400 })).toBe(2);
    expect(pngScaleFor({ width: 4096, height: 100 })).toBe(2);
    expect(pngScaleFor({ width: 4097, height: 100 })).toBe(1);
    expect(pngScaleFor({ width: 100, height: 9000 })).toBe(1);
  });
});
