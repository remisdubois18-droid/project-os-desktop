/**
 * TABLEAU-BLANC TB-7, relance 2 (point 2) — JPEG rangé : trame et balayages. Un fichier **écrit à la main** n'est admis au
 * rangement que s'il a la forme de ce que la fenêtre du produit écrit (relevé du point 0, journal de la fiche) : trame `FFC0`,
 * précision 8, 3 composantes ; chaque `SOS` de longueur exactement 6 + 2 × n, n de 1 à 3. À l'entrée rien ne change : l'image
 * y est redessinée avant d'être rangée. Chaque essai attend la **phrase entière**.
 */
import { describe, expect, it } from 'vitest';
import { checkWhiteboard } from '../../src/core/diagrams/whiteboard-model';
import { inspectWhiteboardImage } from '../../src/core/diagrams/whiteboard-image';
import { imageOf, jpeg, sosHeader } from '../fixtures/tableau-blanc/images';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';

const stored = (bytes: Uint8Array) => inspectWhiteboardImage(bytes, 'stored');
const input = (bytes: Uint8Array) => inspectWhiteboardImage(bytes, 'input');
const JPEG_OK = { ok: true, mime: 'image/jpeg', width: 40, height: 30 };
const no = (problem: string) => ({ ok: false, problem });
/** Refusé au rangement par la phrase donnée, admis à l'entrée. */
const storedOnly = (bytes: Uint8Array, problem: string, ok: object) => {
  expect(stored(bytes)).toEqual(no(problem));
  expect(input(bytes)).toEqual(ok);
};

describe('TB-7, relance 2 (point 2) — JPEG rangé : trame et balayages', () => {
  it('trame de 3 composantes seulement (1, 2, 4, 5 refusées au rangement, admises à l’entrée)', () => {
    for (const components of [1, 2, 4, 5]) storedOnly(jpeg(40, 30, { components }), `nombre de composantes de la trame JPEG non admis au rangement (${components}).`, JPEG_OK);
    storedOnly(jpeg(40, 30, { components: 255, sos: sosHeader(3) }), 'nombre de composantes de la trame JPEG non admis au rangement (255).', JPEG_OK);
  });

  it('trame `FFC1` ou précision autre que 8 (12, 16) : refusées au rangement, admises à l’entrée', () => {
    const refusal = 'trame JPEG non admise au rangement (ligne de base de 8 bits seulement).';
    storedOnly(jpeg(40, 30, { sof: 0xc1 }), refusal, JPEG_OK);
    storedOnly(jpeg(40, 30, { precision: 12 }), refusal, JPEG_OK);
    storedOnly(jpeg(40, 30, { precision: 16 }), refusal, JPEG_OK);
    storedOnly(jpeg(40, 30, { sof: 0xc1, precision: 12 }), refusal, JPEG_OK);
  });

  it('`SOS` : longueur exactement 6 + 2 × n ; 10 octets de plus refusés au rangement, admis à l’entrée', () => {
    const refusal = 'segment SOS d’une longueur inattendue, non admis au rangement.';
    for (const n of [1, 2, 3]) {
      expect(stored(jpeg(40, 30, { sos: sosHeader(n) })), `n = ${n}`).toEqual(JPEG_OK);
      storedOnly(jpeg(40, 30, { sos: sosHeader(n, 10) }), refusal, JPEG_OK);
      storedOnly(jpeg(40, 30, { sos: sosHeader(n, 1) }), refusal, JPEG_OK);
    }
    // Un octet de moins que 6 + 2 × n.
    storedOnly(jpeg(40, 30, { sos: sosHeader(3).slice(0, -1) }), refusal, JPEG_OK);
    // Une cachette de 60 000 octets dans l'en-tête d'un balayage.
    storedOnly(jpeg(40, 30, { sos: sosHeader(3, 60_000) }), refusal, JPEG_OK);
  });

  it('`SOS` : n de 1 au nombre de composantes de la trame (n = 0 ; n = 4 pour une trame de 3, longueur 6 + 2 × 4 exacte)', () => {
    const refusal = 'segment SOS d’une longueur inattendue, non admis au rangement.';
    storedOnly(jpeg(40, 30, { sos: sosHeader(0) }), refusal, JPEG_OK);
    storedOnly(jpeg(40, 30, { sos: sosHeader(4) }), refusal, JPEG_OK);
    storedOnly(jpeg(40, 30, { sos: sosHeader(125) }), refusal, JPEG_OK);
    // Deux balayages justes : admis (le nombre de balayages n'est pas borné, limite écrite au journal).
    expect(stored(jpeg(40, 30, { scans: 2 }))).toEqual(JPEG_OK);
  });

  it('le modèle dit le refus avec le nom de l’image', () => {
    const board = (bytes: Uint8Array) => ({ ...sampleWhiteboard(), schemaVersion: 3, images: [imageOf('i1', 'image/jpeg', bytes, 40, 30)] });
    expect(() => checkWhiteboard(board(jpeg(40, 30, { components: 4 })))).toThrowError(/^Schéma refusé : Image « i1 » : nombre de composantes de la trame JPEG non admis au rangement \(4\)\.$/);
    expect(() => checkWhiteboard(board(jpeg(40, 30, { sof: 0xc1 })))).toThrowError(/^Schéma refusé : Image « i1 » : trame JPEG non admise au rangement \(ligne de base de 8 bits seulement\)\.$/);
    expect(() => checkWhiteboard(board(jpeg(40, 30, { sos: sosHeader(3, 10) })))).toThrowError(/^Schéma refusé : Image « i1 » : segment SOS d’une longueur inattendue, non admis au rangement\.$/);
  });
});
