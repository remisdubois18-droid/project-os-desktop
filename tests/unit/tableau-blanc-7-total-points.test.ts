/**
 * TABLEAU-BLANC TB-7, relance 1 (B1) — la borne du total des points ne se contourne pas. Avant la correction, la lecture de
 * l'en-tête d'un JPEG s'arrêtait après 4 096 segments et l'image dont l'en-tête n'était pas lu était **sautée** de la somme :
 * vingt images de 4 096 × 4 096 précédées de tables vides passaient la borne des 32 × 1 024 × 1 024 points. Désormais la
 * lecture va au bout du texte, et une image dont l'en-tête reste illisible refuse le tableau blanc (jamais sautée).
 * Chaque essai attend la **phrase entière**.
 */
import { describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { checkDiagram } from '../../src/core/diagrams';
import { checkWhiteboard } from '../../src/core/diagrams/whiteboard-model';
import { inspectWhiteboardImage, whiteboardImageHeader } from '../../src/core/diagrams/whiteboard-image';
import { base64, concat, imageOf, jfif, jpeg, jpegSegment, pngImage } from '../fixtures/tableau-blanc/images';
import { sampleWhiteboard } from '../fixtures/tableau-blanc/models';

const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
const withImages = (images: unknown[]) => ({ ...sampleWhiteboard(), schemaVersion: 3, images });
/** Le refus, phrase entière ; les deux portes (`checkWhiteboard`, `checkDiagram`) disent la même. */
const refused = (value: unknown, message: string) => {
  let refusal: unknown;
  try {
    checkWhiteboard(value);
  } catch (error) {
    refusal = error;
  }
  expect(refusal).toBeInstanceOf(PosError);
  expect((refusal as PosError).code).toBe('VALIDATION');
  expect((refusal as PosError).message).toBe(`Schéma refusé : ${message}`);
  expect(() => checkDiagram(value)).toThrowError(`Schéma refusé : ${message}`);
};

const TOTAL = 'Tableau blanc : les images dépassent environ 33 millions de points en tout (deux images de 4 096 × 4 096).';
/** `n` tables de quantification vides (quatre octets chacune) : des segments bien formés, sans contenu. */
const emptyTables = (n: number) => Array.from({ length: n }, () => jpegSegment(0xdb));
const frame = (width: number, height: number) => jpegSegment(0xc0, [8, height >> 8, height & 0xff, width >> 8, width & 0xff, 3, 1, 0x22, 0, 2, 0x11, 0, 3, 0x11, 0]);
/** JPEG entier précédé de 4 100 tables vides. */
const stuffed = (id: string, width: number, height: number) => imageOf(id, 'image/jpeg', jpeg(width, height, { extra: emptyTables(4100) }), width, height);
/** Sonde « aucun décodage » : même en-tête, mais le contenu qui suit la trame est **altéré** (aucun segment lisible). */
const stuffedBroken = (id: string, width: number, height: number) => imageOf(id, 'image/jpeg', concat([0xff, 0xd8], jfif(), ...emptyTables(4100), frame(width, height), ascii('contenu altéré')), width, height);
/** JPEG entier dont le premier marqueur est précédé de 500 Ko d'octets de remplissage `FF`. */
const padded = (id: string, width: number, height: number) => imageOf(id, 'image/jpeg', concat([0xff, 0xd8], new Uint8Array(500_000).fill(0xff), jpeg(width, height).slice(2)), width, height);

describe('TB-7, relance 1 (B1) — le total des points est lu jusqu’au bout du texte', () => {
  it('(a) 3 JPEG de 4 096 × 3 906 précédés de 4 100 tables vides : refus du total, jamais « en-tête illisible » ; sonde : aucun décodage', () => {
    // L'en-tête se lit au-delà de 4 096 segments.
    expect(whiteboardImageHeader(base64(jpeg(4096, 3906, { extra: emptyTables(4100) })))).toEqual({ mime: 'image/jpeg', width: 4096, height: 3906 });
    refused(withImages([stuffed('i1', 4096, 3906), stuffed('i2', 4096, 3906), stuffed('i3', 4096, 3906)]), TOTAL);
    // Sonde : contenu altéré après la trame. Si une image était parcourue avant la somme, le refus dirait le défaut du
    // contenu (« JPEG mal formé ») ; il dit le total, lu dans les seuls en-têtes.
    refused(withImages([stuffedBroken('i1', 4096, 3906), stuffedBroken('i2', 4096, 3906), stuffedBroken('i3', 4096, 3906)]), TOTAL);
  });

  it('(b) 20 JPEG de 4 096 × 4 096 précédés de 4 100 tables vides : même refus', () => {
    refused(withImages(Array.from({ length: 20 }, (_v, k) => stuffed(`i${k + 1}`, 4096, 4096))), TOTAL);
    refused(withImages(Array.from({ length: 20 }, (_v, k) => stuffedBroken(`i${k + 1}`, 4096, 4096))), TOTAL);
  });

  it('(c) 3 JPEG de 4 096 × 3 906 précédés de 500 Ko d’octets `FF` : même refus (la boucle va au bout du texte)', () => {
    expect(whiteboardImageHeader(padded('i1', 4096, 3906).data)).toEqual({ mime: 'image/jpeg', width: 4096, height: 3906 });
    refused(withImages([padded('i1', 4096, 3906), padded('i2', 4096, 3906), padded('i3', 4096, 3906)]), TOTAL);
  });

  it('(e) en-tête illisible pour une raison précise : la phrase d’aujourd’hui, mot pour mot, avec le nom de l’image', () => {
    const one = (extra: Record<string, unknown>, base: Record<string, unknown> = pngImage('i1')) => withImages([{ ...base, ...extra }]);
    // JPEG tronqué avant la trame.
    refused(one({ data: base64(jpeg(40, 30).slice(0, 30)), mime: 'image/jpeg' }), 'Image « i1 » : JPEG incomplet.');
    // SVG annoncé PNG.
    refused(one({ data: base64(ascii('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')) }), 'Image « i1 » : seules les images PNG et JPEG sont reçues (type jugé par les octets du fichier).');
    // Base64 non canonique : en tête (en-tête illisible) et en fin (en-tête lisible).
    refused(one({ data: '****' }), 'Image « i1 » : contenu qui n’est pas du base64 canonique.');
    refused(one({ data: `${pngImage('i1').data.slice(0, -4)}A*==` }), 'Image « i1 » : contenu qui n’est pas du base64 canonique.');
    // Une `data` qui n'est pas un texte reste jugée par la forme.
    refused(one({ data: 42 }), 'Image : contenu attendu (base64).');
    // Une image lisible placée après une image illisible : le refus nomme la première, une seule image est lue.
    refused(withImages([pngImage('i1'), { ...pngImage('i2'), data: base64(jpeg(40, 30).slice(0, 30)), mime: 'image/jpeg' }, pngImage('i3')]), 'Image « i2 » : JPEG incomplet.');
  });
});

describe('TB-7, relance 1 (B1) — au rangement, tables et intervalle de reprise bornés', () => {
  const stored = (bytes: Uint8Array) => inspectWhiteboardImage(bytes, 'stored');
  const input = (bytes: Uint8Array) => inspectWhiteboardImage(bytes, 'input');
  const ok = { ok: true, mime: 'image/jpeg', width: 40, height: 30 };
  /** Segment dont la longueur écrite (les deux octets de longueur compris) vaut `length`. */
  const sized = (marker: number, length: number) => jpegSegment(marker, new Uint8Array(length - 2));

  it('`DQT` : 262 octets (4 × 65 + 2) admis ; un octet de plus refusé', () => {
    expect(stored(jpeg(40, 30, { extra: [sized(0xdb, 262)] }))).toEqual(ok);
    expect(stored(jpeg(40, 30, { extra: [sized(0xdb, 263)] }))).toEqual({ ok: false, problem: 'segment DQT de plus de 262 octets, non admis au rangement.' });
    expect(input(jpeg(40, 30, { extra: [sized(0xdb, 263)] }))).toEqual(ok);
  });

  it('`DHT` : 1 094 octets (4 × (1 + 16 + 256) + 2) admis ; un octet de plus refusé', () => {
    expect(stored(jpeg(40, 30, { extra: [sized(0xc4, 1094)] }))).toEqual(ok);
    expect(stored(jpeg(40, 30, { extra: [sized(0xc4, 1095)] }))).toEqual({ ok: false, problem: 'segment DHT de plus de 1 094 octets, non admis au rangement.' });
    expect(input(jpeg(40, 30, { extra: [sized(0xc4, 1095)] }))).toEqual(ok);
  });

  it('`DRI` : longueur 4 seulement', () => {
    expect(stored(jpeg(40, 30, { extra: [sized(0xdd, 4)] }))).toEqual(ok);
    for (const length of [2, 3, 5, 300]) expect(stored(jpeg(40, 30, { extra: [sized(0xdd, length)] })), String(length)).toEqual({ ok: false, problem: 'segment DRI d’une longueur autre que 4, non admis au rangement.' });
    expect(input(jpeg(40, 30, { extra: [sized(0xdd, 300)] }))).toEqual(ok);
  });
});
