/**
 * TABLEAU-BLANC TB-7, relance 2 — dernières cachettes d'un fichier rangé. Un fichier **écrit à la main** (autre poste, copie
 * modifiée) n'est admis au rangement que s'il a la forme de ce que la fenêtre du produit écrit (relevé du point 0, journal
 * de la fiche) : PNG de 8 bits par canal, type de couleur 6 (et 2, plafond de la consigne), compression 0, filtre 0, sans
 * entrelacement, sans `PLTE` ni `tRNS` ; JPEG à trame `FFC0`, précision 8, 3 composantes, `SOS` de longueur 6 + 2 × n, n de
 * 1 à 3. À l'entrée rien ne change : l'image y est redessinée avant d'être rangée. Chaque essai attend la **phrase entière**.
 */
import { describe, expect, it } from 'vitest';
import { checkWhiteboard } from '../../src/core/diagrams/whiteboard-model';
import { inspectWhiteboardImage, whiteboardImageBytes, whiteboardImageRecordProblem } from '../../src/core/diagrams/whiteboard-image';
import { imageOf, jpeg, png, pngChunk } from '../fixtures/tableau-blanc/images';
import { STORED_JPEG_PASTED, STORED_PNG_PASTED, STORED_PNG_TRANSPARENT } from '../fixtures/tableau-blanc/images-rangees';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';

const stored = (bytes: Uint8Array) => inspectWhiteboardImage(bytes, 'stored');
const input = (bytes: Uint8Array) => inspectWhiteboardImage(bytes, 'input');
const PNG_OK = { ok: true, mime: 'image/png', width: 40, height: 30 };
const JPEG_OK = { ok: true, mime: 'image/jpeg', width: 40, height: 30 };
const no = (problem: string) => ({ ok: false, problem });
/** Refusé au rangement par la phrase donnée, admis à l'entrée. */
const storedOnly = (bytes: Uint8Array, problem: string, ok: object) => {
  expect(stored(bytes)).toEqual(no(problem));
  expect(input(bytes)).toEqual(ok);
};
const bytesOf = (data: string) => {
  const decoded = whiteboardImageBytes(data);
  if (!decoded.ok) throw new Error(decoded.problem);
  return decoded.bytes;
};

describe('TB-7, relance 2 — les images réellement rangées par le produit (relevé du point 0) restent admises', () => {
  it('PNG collé, PNG à points transparents, JPEG collé : admis au rangement, en-têtes égaux au relevé', () => {
    for (const data of [STORED_PNG_PASTED, STORED_PNG_TRANSPARENT]) {
      const bytes = bytesOf(data);
      expect([...bytes.subarray(24, 29)]).toEqual([8, 6, 0, 0, 0]);
      expect(stored(bytes)).toEqual({ ok: true, mime: 'image/png', width: 64, height: 48 });
      expect(whiteboardImageRecordProblem({ mime: 'image/png', data, width: 64, height: 48 })).toBeNull();
    }
    expect(stored(bytesOf(STORED_JPEG_PASTED))).toEqual({ ok: true, mime: 'image/jpeg', width: 80, height: 60 });
    expect(whiteboardImageRecordProblem({ mime: 'image/jpeg', data: STORED_JPEG_PASTED, width: 80, height: 60 })).toBeNull();
    const board = checkWhiteboard({ ...sampleWhiteboard(), schemaVersion: 3, images: [imageOf('i1', 'image/png', bytesOf(STORED_PNG_PASTED), 64, 48), imageOf('i2', 'image/png', bytesOf(STORED_PNG_TRANSPARENT), 64, 48), imageOf('i3', 'image/jpeg', bytesOf(STORED_JPEG_PASTED), 80, 60)] });
    expect(board.images).toHaveLength(3);
  });

  it('les fabriques d’essai ont la forme relevée : PNG de type 6, JPEG de 3 composantes à un `SOS` de longueur 12', () => {
    expect([...png(40, 30).subarray(24, 29)]).toEqual([8, 6, 0, 0, 0]);
    expect(stored(png(40, 30))).toEqual(PNG_OK);
    expect(stored(jpeg(40, 30))).toEqual(JPEG_OK);
  });
});

describe('TB-7, relance 2 (point 1) — PNG rangé : en-tête', () => {
  it('profondeur : 8 seulement (16, 4, 2, 1 refusés au rangement, admis à l’entrée)', () => {
    for (const depth of [16, 4, 2, 1, 0, 255]) storedOnly(png(40, 30, { ihdr: { depth } }), `PNG de profondeur ${depth} non admis au rangement (8 bits par canal seulement).`, PNG_OK);
  });

  it('type de couleur : 6 et 2 admis ; 0, 3, 4 et tout autre refusés au rangement, admis à l’entrée', () => {
    expect(stored(png(40, 30, { ihdr: { colorType: 6 } }))).toEqual(PNG_OK);
    expect(stored(png(40, 30, { ihdr: { colorType: 2 } }))).toEqual(PNG_OK);
    // Type 0 : un vrai PNG gris (un octet par point).
    storedOnly(png(40, 30, { gray: true }), 'PNG de type de couleur 0 non admis au rangement.', PNG_OK);
    for (const colorType of [3, 4, 1, 5, 7, 255]) storedOnly(png(40, 30, { ihdr: { colorType } }), `PNG de type de couleur ${colorType} non admis au rangement.`, PNG_OK);
  });

  it('entrelacement : refusé au rangement, admis à l’entrée', () => {
    for (const interlace of [1, 2, 255]) storedOnly(png(40, 30, { ihdr: { interlace } }), 'PNG entrelacé non admis au rangement.', PNG_OK);
  });

  it('compression ou filtre non nul : refusé au rangement, admis à l’entrée', () => {
    const refusal = 'PNG de compression ou de filtre inconnu, non admis au rangement.';
    storedOnly(png(40, 30, { ihdr: { compression: 1 } }), refusal, PNG_OK);
    storedOnly(png(40, 30, { ihdr: { filter: 1 } }), refusal, PNG_OK);
    storedOnly(png(40, 30, { ihdr: { compression: 255, filter: 255 } }), refusal, PNG_OK);
  });

  it('`PLTE` (vide ou non) et `tRNS` : plus admis au rangement, admis à l’entrée', () => {
    storedOnly(png(40, 30, { extra: [pngChunk('PLTE')] }), 'morceau « PLTE » non admis au rangement.', PNG_OK);
    storedOnly(png(40, 30, { extra: [pngChunk('PLTE', [0, 0, 0])] }), 'morceau « PLTE » non admis au rangement.', PNG_OK);
    storedOnly(png(40, 30, { extra: [pngChunk('tRNS', [0])] }), 'morceau « tRNS » non admis au rangement.', PNG_OK);
    storedOnly(png(40, 30, { ihdr: { colorType: 2 }, extra: [pngChunk('tRNS', [0, 0, 0, 0, 0, 0])] }), 'morceau « tRNS » non admis au rangement.', PNG_OK);
  });

  it('le modèle dit le refus avec le nom de l’image', () => {
    const board = (bytes: Uint8Array) => ({ ...sampleWhiteboard(), schemaVersion: 3, images: [imageOf('i1', 'image/png', bytes, 40, 30)] });
    expect(() => checkWhiteboard(board(png(40, 30, { ihdr: { depth: 16 } })))).toThrowError(/^Schéma refusé : Image « i1 » : PNG de profondeur 16 non admis au rangement \(8 bits par canal seulement\)\.$/);
    expect(() => checkWhiteboard(board(png(40, 30, { gray: true })))).toThrowError(/^Schéma refusé : Image « i1 » : PNG de type de couleur 0 non admis au rangement\.$/);
    expect(() => checkWhiteboard(board(png(40, 30, { ihdr: { interlace: 1 } })))).toThrowError(/^Schéma refusé : Image « i1 » : PNG entrelacé non admis au rangement\.$/);
    expect(() => checkWhiteboard(board(png(40, 30, { extra: [pngChunk('PLTE')] })))).toThrowError(/^Schéma refusé : Image « i1 » : morceau « PLTE » non admis au rangement\.$/);
  });
});
