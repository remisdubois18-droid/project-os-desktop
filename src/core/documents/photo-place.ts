/**
 * Lieu de la prise de vue d'une photo (D-1430) : le téléphone l'écrit dans le fichier (bloc Exif « GPS », et parfois un texte XMP). Une photo
 * jointe à un projet le perd, sauf réglage contraire. Les octets sont vidés **sur place** : même taille, même image, même date, même
 * appareil ; rien n'est décodé ni recompressé.
 *
 * Formats : JPEG (images rangées à la suite comprises), PNG, WebP, HEIC, HEIF, AVIF, TIFF. Le fichier est une entrée hostile : tout est borné,
 * et une structure qui ne se lit pas laisse le fichier tel quel. Limites : une vidéo garde son lieu ; un nom de ville écrit à la main dans la
 * légende reste. Fonctions pures.
 */
import { crc32 } from '../diagrams/whiteboard-image';

/** Dit après l'ajout de photos dont le lieu a été retiré ; chaîne vide : aucune. */
export const photoPlaceRemoved = (n: number): string => (n === 0 ? '' : ` Le lieu de la prise de vue a été retiré ${n === 1 ? 'de la photo jointe' : `de ${n} photos jointes`}.`);

/** Octets qu'un bloc Exif d'une photo peut occuper ; au-delà, rien n'est touché. */
const EXIF_MAX = 1024 * 1024;
const IFD_ENTRIES_MAX = 1000;
const GPS_POINTER = 0x8825;
/** Latitude et longitude : sans elles, un bloc « GPS » ne dit aucun lieu. */
const PLACE_TAGS = new Set([2, 4]);
/** Octets d'une valeur, par type TIFF. */
const TYPE_SIZE: Readonly<Record<number, number>> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };

const ascii = (text: string): number[] => [...text].map((c) => c.charCodeAt(0));
const EXIF_HEAD = ascii('Exif\0\0');
const XMP_START = ascii('<x:xmpmeta');
const XMP_END = ascii('</x:xmpmeta>');
const PNG_HEAD = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** Lieu d'une courte vidéo rangée derrière une photo « animée ». */
const VIDEO_PLACE = [0xa9, ...ascii('xyz')];

const startsAt = (bytes: Uint8Array, at: number, wanted: readonly number[]): boolean => at >= 0 && at + wanted.length <= bytes.length && wanted.every((b, k) => bytes[at + k] === b);

function find(bytes: Uint8Array, wanted: readonly number[], from: number): number {
  for (let at = bytes.indexOf(wanted[0]!, from); at !== -1; at = bytes.indexOf(wanted[0]!, at + 1)) if (startsAt(bytes, at, wanted)) return at;
  return -1;
}

const isTiff = (bytes: Uint8Array, at: number): boolean => startsAt(bytes, at, [0x49, 0x49, 0x2a, 0]) || startsAt(bytes, at, [0x4d, 0x4d, 0, 0x2a]);

export type PhotoKind = 'jpeg' | 'png' | 'webp' | 'heif' | 'tiff';

/** Genre d'une photo, jugé par ses premiers octets (12 suffisent) ; `null` : pas une photo que ce fichier sait lire. */
export function photoKind(head: Uint8Array): PhotoKind | null {
  if (startsAt(head, 0, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (startsAt(head, 0, PNG_HEAD)) return 'png';
  if (startsAt(head, 0, ascii('RIFF')) && startsAt(head, 8, ascii('WEBP'))) return 'webp';
  if (startsAt(head, 4, ascii('ftyp')) && ['heic', 'heix', 'heim', 'heis', 'hevc', 'mif1', 'msf1', 'avif', 'avis'].some((b) => startsAt(head, 8, ascii(b)))) return 'heif';
  return isTiff(head, 0) ? 'tiff' : null;
}

/** Vide le bloc « GPS » d'un bloc TIFF (`start` à `end`) et retire son renvoi ; vrai si un lieu y était écrit. */
function blankGps(bytes: Uint8Array, start: number, end: number): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const little = bytes[start] === 0x49;
  const inside = (at: number, size: number) => at >= start + 8 && size >= 0 && at + size <= end;
  const u16 = (at: number) => view.getUint16(at, little);
  const u32 = (at: number) => view.getUint32(at, little);
  if (start + 8 > end) return false;
  let found = false;
  const seen = new Set<number>();
  for (let ifd = start + u32(start + 4); inside(ifd, 6) && !seen.has(ifd) && seen.size < 32; ) {
    seen.add(ifd);
    const count = u16(ifd);
    const table = 2 + count * 12;
    if (count > IFD_ENTRIES_MAX || !inside(ifd, table + 4)) break;
    const next = u32(ifd + table);
    for (let n = 0; n < count; n++) {
      const entry = ifd + 2 + n * 12;
      if (u16(entry) !== GPS_POINTER) continue;
      const gps = start + u32(entry + 8);
      const tags = inside(gps, 2) ? u16(gps) : 0;
      if (gps === ifd || tags === 0 || tags > IFD_ENTRIES_MAX || !inside(gps, 2 + tags * 12)) break;
      const at = Array.from({ length: tags }, (_, k) => gps + 2 + k * 12);
      if (!at.some((e) => PLACE_TAGS.has(u16(e)) && u32(e + 4) > 0)) break;
      for (const e of at) {
        const size = (TYPE_SIZE[u16(e + 2)] ?? 0) * u32(e + 4);
        const value = start + u32(e + 8);
        if (size > 4 && size <= EXIF_MAX && inside(value, size)) bytes.fill(0, value, value + size);
      }
      bytes.fill(0, gps, gps + 2 + tags * 12);
      // Le renvoi part aussi : les lignes qui suivent, et l'adresse du bloc suivant, remontent d'un cran.
      bytes.copyWithin(entry, entry + 12, ifd + table + 4);
      bytes.fill(0, ifd + table + 4 - 12, ifd + table + 4);
      view.setUint16(ifd, count - 1, little);
      found = true;
      break;
    }
    ifd = next === 0 ? 0 : start + next;
  }
  return found;
}

const latin = (bytes: Uint8Array, from: number, to: number): string => {
  let text = '';
  for (let at = from; at < to; at += 8192) text += String.fromCharCode(...bytes.subarray(at, Math.min(at + 8192, to)));
  return text;
};
/** « exif:GPSLatitude="…" », ou la même chose entre deux balises. */
const XMP_PLACE = [/\s[\w-]{1,40}:gps\w{1,40}\s{0,8}=\s{0,8}(?:"[^"<]*"|'[^'<]*')/gi, /<([\w-]{1,40}:gps\w{1,40})(?:\s[^<>]*)?>[^<]*<\/\1\s{0,8}>/gi];

/** Remplace par des espaces les lieux d'un texte XMP. */
function blankXmp(bytes: Uint8Array, from: number, to: number): boolean {
  if (to - from > 8 * EXIF_MAX) return false;
  const text = latin(bytes, from, to);
  let found = false;
  for (const wanted of XMP_PLACE) {
    for (const m of text.matchAll(wanted)) {
      bytes.fill(0x20, from + m.index, from + m.index + m[0].length);
      found = true;
    }
  }
  return found;
}

function blankAllXmp(bytes: Uint8Array): boolean {
  let found = false;
  for (let at = find(bytes, XMP_START, 0); at !== -1; at = find(bytes, XMP_START, at + 1)) {
    const end = find(bytes, XMP_END, at);
    if (end === -1) break;
    if (blankXmp(bytes, at, end)) found = true;
    at = end;
  }
  return found;
}

/** JPEG et HEIF : chaque bloc Exif du fichier, y compris celui d'une seconde image rangée derrière la première. */
function blankMarked(bytes: Uint8Array, kind: 'jpeg' | 'heif'): boolean {
  let found = false;
  for (let at = find(bytes, EXIF_HEAD, 0); at !== -1; at = find(bytes, EXIF_HEAD, at + 1)) {
    const start = at + EXIF_HEAD.length;
    if (!isTiff(bytes, start)) continue;
    if (kind === 'jpeg' && !startsAt(bytes, at - 4, [0xff, 0xe1])) continue;
    // JPEG : la longueur du segment compte ses deux octets et part d'eux.
    const end = kind === 'jpeg' ? at - 2 + ((bytes[at - 2]! << 8) | bytes[at - 1]!) : start + EXIF_MAX;
    if (blankGps(bytes, start, Math.min(end, bytes.length))) found = true;
  }
  for (let at = find(bytes, VIDEO_PLACE, 0); at !== -1; at = find(bytes, VIDEO_PLACE, at + 1)) {
    // Longueur (2), langue (2), puis « +48.8566+002.3522/ ».
    const place = /^[+-]\d{1,6}(?:\.\d{1,10})?[+-]\d{1,7}(?:\.\d{1,10})?(?:[+-]\d{1,8}(?:\.\d{1,10})?)?\/?/.exec(latin(bytes, at + 8, Math.min(at + 80, bytes.length)));
    if (!place) continue;
    bytes.fill(0x20, at + 8, at + 8 + place[0].length);
    found = true;
  }
  return found;
}

function blankPng(bytes: Uint8Array): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let found = false;
  for (let at = PNG_HEAD.length; at + 12 <= bytes.length; ) {
    const data = at + 8;
    const end = data + view.getUint32(at);
    if (end + 4 > bytes.length) break;
    const type = latin(bytes, at + 4, data);
    const blanked = type === 'eXIf' ? isTiff(bytes, data) && blankGps(bytes, data, end) : type === 'iTXt' && startsAt(bytes, data, ascii('XML:com.adobe.xmp\0\0')) && blankXmp(bytes, data, end);
    if (blanked) {
      view.setUint32(end, crc32(bytes, at + 4, end));
      found = true;
    }
    at = end + 4;
  }
  return found;
}

function blankWebp(bytes: Uint8Array): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let found = false;
  for (let at = 12; at + 8 <= bytes.length; ) {
    const data = at + 8;
    const size = view.getUint32(at + 4, true);
    const end = data + size;
    if (end > bytes.length) break;
    const type = latin(bytes, at, at + 4);
    const tiff = startsAt(bytes, data, EXIF_HEAD) ? data + EXIF_HEAD.length : data;
    if (type === 'EXIF' ? isTiff(bytes, tiff) && blankGps(bytes, tiff, end) : type === 'XMP ' && blankXmp(bytes, data, end)) found = true;
    at = end + (size % 2);
  }
  return found;
}

/** Copie de la photo sans le lieu de la prise de vue ; `null` : ce n'est pas une photo lisible ici, ou elle ne dit aucun lieu. */
export function withoutPhotoPlace(original: Uint8Array): Uint8Array | null {
  const kind = photoKind(original);
  if (kind === null) return null;
  // Jamais `slice` : celui d'un `Buffer` partage ses octets avec l'original.
  const bytes = new Uint8Array(original);
  if (kind === 'png') return blankPng(bytes) ? bytes : null;
  if (kind === 'webp') return blankWebp(bytes) ? bytes : null;
  const inBlocks = kind === 'tiff' ? blankGps(bytes, 0, bytes.length) : blankMarked(bytes, kind);
  return blankAllXmp(bytes) || inBlocks ? bytes : null;
}
