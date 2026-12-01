/**
 * TABLEAU-BLANC TB-7, relance 1 (m1) — morceaux fabriqués. Une image collée est déjà ré-encodée par la fenêtre ; ces essais
 * visent un fichier **écrit à la main** (autre poste, copie modifiée) : au rangement, un morceau admis ne sert pas de
 * cachette. PNG : un seul `IHDR`, un seul `PLTE` (768 octets au plus, par groupes de 3), un seul `tRNS` (256 octets au
 * plus), tous deux avant les données d'image. JPEG : 4 `DQT`, 8 `DHT` et 1 `DRI` au plus (tailles bornées : voir
 * `tableau-blanc-7-total-points`). À l'entrée rien ne change : l'image y est redessinée avant d'être rangée.
 * Chaque essai attend la **phrase entière**.
 */
import { describe, expect, it } from 'vitest';
import { checkWhiteboard } from '../../src/core/diagrams/whiteboard-model';
import { checkPngBytes, readPngChunks } from '../../src/core/diagrams';
import { inspectWhiteboardImage } from '../../src/core/diagrams/whiteboard-image';
import { concat, imageOf, jpeg, jpegSegment, png, pngChunk } from '../fixtures/tableau-blanc/images';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';

const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
const stored = (bytes: Uint8Array) => inspectWhiteboardImage(bytes, 'stored');
const input = (bytes: Uint8Array) => inspectWhiteboardImage(bytes, 'input');
const PNG_OK = { ok: true, mime: 'image/png', width: 40, height: 30 };
const JPEG_OK = { ok: true, mime: 'image/jpeg', width: 40, height: 30 };
const no = (problem: string) => ({ ok: false, problem });
const between = (...extra: Uint8Array[]) => png(40, 30, { extra });
/** Morceaux placés **après** les données d'image, avant `IEND` (12 octets). */
const after = (...extra: Uint8Array[]) => {
  const good = png(40, 30);
  return concat(good.slice(0, good.length - 12), ...extra, pngChunk('IEND'));
};
const IHDR = pngChunk('IHDR', [0, 0, 0, 40, 0, 0, 0, 30, 8, 6, 0, 0, 0]);

describe('TB-7, relance 1 (m1) — PNG rangé : tailles', () => {
  it('`tRNS` : 256 octets admis ; 257 refusés ; un texte de 300 octets n’y tient pas', () => {
    expect(stored(between(pngChunk('tRNS', new Uint8Array(256))))).toEqual(PNG_OK);
    expect(stored(between(pngChunk('tRNS', new Uint8Array(257))))).toEqual(no('morceau « tRNS » de plus de 256 octets, non admis au rangement.'));
    const hidden = between(pngChunk('tRNS', ascii('Auteur : Bernard Lemoine. '.repeat(12).slice(0, 300))));
    expect(stored(hidden)).toEqual(no('morceau « tRNS » de plus de 256 octets, non admis au rangement.'));
    expect(input(hidden)).toEqual(PNG_OK);
  });

  it('`PLTE` : 768 octets admis ; 769 refusés ; 771 refusés ; une longueur qui n’est pas un multiple de 3 refusée', () => {
    const refusal = no('morceau « PLTE » non admis au rangement (768 octets au plus, par groupes de 3).');
    expect(stored(between(pngChunk('PLTE', new Uint8Array(768))))).toEqual(PNG_OK);
    expect(stored(between(pngChunk('PLTE', new Uint8Array(769))))).toEqual(refusal);
    expect(stored(between(pngChunk('PLTE', new Uint8Array(771))))).toEqual(refusal);
    expect(stored(between(pngChunk('PLTE', new Uint8Array(4))))).toEqual(refusal);
    expect(input(between(pngChunk('PLTE', new Uint8Array(769))))).toEqual(PNG_OK);
  });
});

describe('TB-7, relance 1 (m1) — PNG rangé : nombre et place', () => {
  it('deux `IHDR` : refusé au rangement (jugé ici ; `readPngChunks` et `checkPngBytes` ne changent pas)', () => {
    const twice = between(IHDR);
    expect(stored(twice)).toEqual(no('plus d’un morceau « IHDR », non admis au rangement.'));
    expect(input(twice)).toEqual(PNG_OK);
    // Passage CH-287 : la lecture commune des morceaux et l'export PNG d'un schéma rendent ce qu'ils rendaient.
    expect(readPngChunks(twice)).toEqual({ types: ['IHDR', 'IHDR', 'IDAT', 'IEND'], width: 40, height: 30 });
    expect(checkPngBytes(twice)).toEqual({ width: 40, height: 30 });
  });

  it('deux `tRNS` de 150 octets, deux `PLTE` : refusés', () => {
    expect(stored(between(pngChunk('tRNS', new Uint8Array(150)), pngChunk('tRNS', new Uint8Array(150))))).toEqual(no('plus d’un morceau « tRNS », non admis au rangement.'));
    expect(stored(between(pngChunk('PLTE', [0, 0, 0]), pngChunk('PLTE', [1, 1, 1])))).toEqual(no('plus d’un morceau « PLTE », non admis au rangement.'));
    expect(stored(between(pngChunk('PLTE', [0, 0, 0]), pngChunk('tRNS', [0])))).toEqual(PNG_OK);
  });

  it('`tRNS` ou `PLTE` après les données d’image : refusés', () => {
    expect(stored(after(pngChunk('tRNS', [0])))).toEqual(no('morceau « tRNS » après les données d’image, non admis au rangement.'));
    expect(stored(after(pngChunk('PLTE', [0, 0, 0])))).toEqual(no('morceau « PLTE » après les données d’image, non admis au rangement.'));
    expect(input(after(pngChunk('tRNS', [0])))).toEqual(PNG_OK);
  });
});

describe('TB-7, relance 1 (m1) — JPEG rangé : nombre de tables', () => {
  const table = () => jpegSegment(0xdb, [0, ...new Array<number>(64).fill(16)]);
  const huffman = () => jpegSegment(0xc4, [0, ...new Array<number>(16).fill(0)]);
  const restart = () => jpegSegment(0xdd, [0, 4]);
  /** `n` segments ajoutés à ceux de la fabrique (qui écrit déjà un `DQT` et un `DHT`). */
  const more = (make: () => Uint8Array, n: number) => jpeg(40, 30, { extra: Array.from({ length: n }, make) });

  it('4 `DQT` admis ; 5 refusés', () => {
    expect(stored(more(table, 3))).toEqual(JPEG_OK);
    expect(stored(more(table, 4))).toEqual(no('plus de 4 segments DQT, non admis au rangement.'));
    expect(input(more(table, 4))).toEqual(JPEG_OK);
  });

  it('8 `DHT` admis ; 9 refusés', () => {
    expect(stored(more(huffman, 7))).toEqual(JPEG_OK);
    expect(stored(more(huffman, 8))).toEqual(no('plus de 8 segments DHT, non admis au rangement.'));
    expect(input(more(huffman, 8))).toEqual(JPEG_OK);
  });

  it('1 `DRI` admis ; 2 refusés', () => {
    expect(stored(more(restart, 1))).toEqual(JPEG_OK);
    expect(stored(more(restart, 2))).toEqual(no('plus d’un segment DRI, non admis au rangement.'));
    expect(input(more(restart, 2))).toEqual(JPEG_OK);
  });
});

describe('TB-7, relance 1 (m1) — le modèle dit le refus avec le nom de l’image', () => {
  const board = (bytes: Uint8Array, mime: 'image/png' | 'image/jpeg') => ({ ...sampleWhiteboard(), schemaVersion: 3, images: [imageOf('i1', mime, bytes, 40, 30)] });

  it('fichier écrit à la main : refusé à la validation du tableau blanc', () => {
    expect(() => checkWhiteboard(board(between(pngChunk('tRNS', new Uint8Array(300))), 'image/png'))).toThrowError(/^Schéma refusé : Image « i1 » : morceau « tRNS » de plus de 256 octets, non admis au rangement\.$/);
    expect(() => checkWhiteboard(board(between(IHDR), 'image/png'))).toThrowError(/^Schéma refusé : Image « i1 » : plus d’un morceau « IHDR », non admis au rangement\.$/);
    expect(() => checkWhiteboard(board(jpeg(40, 30, { extra: Array.from({ length: 4 }, () => jpegSegment(0xdb, [0])) }), 'image/jpeg'))).toThrowError(/^Schéma refusé : Image « i1 » : plus de 4 segments DQT, non admis au rangement\.$/);
    expect(checkWhiteboard(board(between(pngChunk('PLTE', new Uint8Array(768)), pngChunk('tRNS', new Uint8Array(256))), 'image/png')).images).toHaveLength(1);
  });
});
