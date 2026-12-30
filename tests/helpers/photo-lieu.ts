/** Photos d'essai fabriquées octet par octet, avec ou sans lieu de prise de vue (D-1430). Aucune vraie photo, aucun vrai lieu. */
import { crc32 } from '../../src/core/diagrams/whiteboard-image';

const ascii = (t: string) => Buffer.from(t, 'latin1');
export const DEVICE = 'APPAREIL-ESSAI';
/** Secondes de la latitude et de la longitude : reconnaissables dans les octets. */
export const LAT_SECONDS = 0x01020304;
export const LON_SECONDS = 0x05060708;

/** Bloc TIFF : l'appareil, le renvoi « GPS » entre deux autres lignes, puis un second bloc (vignette) vide. */
export function tiff(little: boolean, gps: 'place' | 'version' | 'none' = 'place'): Buffer {
  const out = Buffer.alloc(300);
  const u16 = (at: number, v: number) => (little ? out.writeUInt16LE(v, at) : out.writeUInt16BE(v, at));
  const u32 = (at: number, v: number) => (little ? out.writeUInt32LE(v, at) : out.writeUInt32BE(v, at));
  const entry = (at: number, tag: number, type: number, count: number, value: number) => {
    u16(at, tag);
    u16(at + 2, type);
    u32(at + 4, count);
    u32(at + 8, value);
  };
  out.write(little ? 'II' : 'MM', 0, 'latin1');
  u16(2, 42);
  u32(4, 8);
  const lines = gps === 'none' ? 2 : 3;
  u16(8, lines);
  entry(10, 0x010f, 2, DEVICE.length + 1, 200);
  if (gps !== 'none') entry(22, 0x8825, 4, 1, 80);
  entry(10 + (lines - 1) * 12, 0x9999, 4, 1, 77);
  // Second bloc, à 60 : une seule ligne.
  u32(10 + lines * 12, 60);
  u16(60, 1);
  entry(62, 0x0103, 4, 1, 6);
  out.write(`${DEVICE}\0`, 200, 'latin1');
  if (gps === 'version') {
    u16(80, 1);
    entry(82, 0, 1, 4, 2);
  }
  if (gps === 'place') {
    u16(80, 4);
    for (const [k, tag, at, seconds, letter] of [[0, 1, 240, LAT_SECONDS, 'N'], [2, 3, 264, LON_SECONDS, 'E']] as const) {
      entry(82 + k * 12, tag, 2, 2, 0);
      out.write(letter, 82 + k * 12 + 8, 'latin1');
      entry(82 + (k + 1) * 12, tag + 1, 5, 3, at);
      for (const [n, v] of [10, 20, seconds].entries()) {
        u32(at + n * 8, v);
        u32(at + n * 8 + 4, 1);
      }
    }
  }
  return out;
}

export const XMP = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:Description xmp:CreatorTool="Appareil" exif:GPSLatitude="10,20.1N" exif:GPSLongitude='11,30.2E'><exif:GPSAltitude>120/1</exif:GPSAltitude><dc:title>Chantier</dc:title></rdf:Description></x:xmpmeta>`;

const segment = (marker: number, data: Buffer) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(data.length + 2, 2);
  return Buffer.concat([head, data]);
};
/** Fin commune : une image quelconque (jamais décodée ici). */
const SCAN = Buffer.from([0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0, 4, 0xff, 0xd9]);
export const jpeg = (exif: Buffer | null, xmp: string | null = null, tail: Buffer = Buffer.alloc(0)): Buffer =>
  Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    ...(exif ? [segment(0xe1, Buffer.concat([ascii('Exif\0\0'), exif]))] : []),
    ...(xmp ? [segment(0xe1, Buffer.concat([ascii('http://ns.adobe.com/xap/1.0/\0'), ascii(xmp)]))] : []),
    SCAN,
    tail,
  ]);

const chunk = (type: string, data: Buffer) => {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out, 4, 8 + data.length), 8 + data.length);
  return out;
};
export const png = (exif: Buffer): Buffer =>
  Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0])),
    chunk('eXIf', exif),
    chunk('iTXt', Buffer.concat([ascii('XML:com.adobe.xmp\0\0\0\0\0'), ascii(XMP)])),
    chunk('IDAT', Buffer.from([1, 2, 3])),
    chunk('IEND', Buffer.alloc(0)),
  ]);

export function webp(exif: Buffer): Buffer {
  const part = (type: string, data: Buffer) => {
    const head = Buffer.alloc(8);
    head.write(type, 0, 'latin1');
    head.writeUInt32LE(data.length, 4);
    return Buffer.concat([head, data, Buffer.alloc(data.length % 2)]);
  };
  const body = Buffer.concat([ascii('WEBP'), part('VP8 ', Buffer.from([1, 2, 3])), part('EXIF', exif), part('XMP ', ascii(XMP))]);
  const head = Buffer.alloc(8);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(body.length, 4);
  return Buffer.concat([head, body]);
}

export const heic = (exif: Buffer): Buffer => Buffer.concat([Buffer.from([0, 0, 0, 24]), ascii('ftypheic'), Buffer.alloc(12), ascii('mdat'), Buffer.from([0, 0, 0, 6]), ascii('Exif\0\0'), exif, ascii(XMP), Buffer.from([9, 9, 9])]);

/** Vidéo courte derrière une photo « animée » : seul son lieu compte ici. */
export const motionTail = (): Buffer => Buffer.concat([ascii('ftypmp42'), Buffer.from([0xa9]), ascii('xyz'), Buffer.from([0, 18, 0x15, 0xc7]), ascii('+10.3456+011.5012/'), ascii('suite')]);
