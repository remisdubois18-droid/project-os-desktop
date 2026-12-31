/**
 * Lieu de la prise de vue d'une photo (D-1430) : le téléphone l'écrit dans le fichier (bloc Exif « GPS », et parfois un texte XMP). Une photo
 * jointe à un projet le perd, sauf réglage contraire. Les octets sont vidés **sur place** : même taille, même image, même date, même
 * appareil ; l'image n'est ni décodée ni recompressée. Seul un texte compressé d'un PNG, qui ne se vide pas sur place, part en entier.
 *
 * Formats : JPEG (images rangées à la suite comprises), PNG, WebP, HEIC, HEIF, AVIF, TIFF. Le fichier est une entrée hostile : tout est borné,
 * et une structure qui ne se lit pas laisse le fichier tel quel. Limites : une vidéo garde son lieu ; un nom de ville écrit à la main dans la
 * légende reste. Fonctions pures : la décompression vient de l'appelant.
 */
import { crc32 } from '../diagrams/whiteboard-image';

/** Dit après l'ajout de photos dont le lieu a été retiré ; chaîne vide : aucune. */
export const photoPlaceRemoved = (n: number): string => (n === 0 ? '' : ` Le lieu de la prise de vue a été retiré ${n === 1 ? 'de la photo jointe' : `de ${n} photos jointes`}.`);

/** Octets qu'un bloc Exif d'une photo peut occuper ; au-delà, rien n'est touché. */
const EXIF_MAX = 1024 * 1024;
const IFD_ENTRIES_MAX = 1000;
/** Blocs Exif lus dans un même fichier : une photo en a un par image. */
const EXIF_BLOCKS_MAX = 64;
/** Textes lus dans un PNG : un logiciel de conversion en écrit quelques dizaines. */
const PNG_TEXTS_MAX = 500;
/** Octets compressés lus dans les textes d'un PNG, pour tout le fichier : au-delà, un fichier piégé prendrait trop de temps. */
const PNG_PACKED_MAX = 256 * 1024;
const GPS_POINTER = 0x8825;
/** Latitude et longitude : sans elles, un bloc « GPS » ne dit aucun lieu. */
const PLACE_TAGS = new Set([2, 4]);
/** Octets d'une valeur, par type TIFF. */
const TYPE_SIZE: Readonly<Record<number, number>> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };

const ascii = (text: string): number[] => [...text].map((c) => c.charCodeAt(0));
const EXIF_HEAD = ascii('Exif\0\0');
/** Texte XMP, avec ou sans son enveloppe. */
const XMP_BOUNDS = [['<x:xmpmeta', '</x:xmpmeta>'], ['<rdf:RDF', '</rdf:RDF>']].map((pair) => pair.map(ascii) as [number[], number[]]);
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
  for (const [first, last] of XMP_BOUNDS) {
    for (let at = find(bytes, first, 0); at !== -1; at = find(bytes, first, at + 1)) {
      const end = find(bytes, last, at);
      if (end === -1) break;
      if (blankXmp(bytes, at, end)) found = true;
      at = end;
    }
  }
  return found;
}

/** JPEG et HEIF : chaque bloc Exif du fichier, y compris celui d'une seconde image rangée derrière la première. */
function blankMarked(bytes: Uint8Array, kind: 'jpeg' | 'heif'): boolean {
  let found = false;
  let blocks = 0;
  for (let at = find(bytes, EXIF_HEAD, 0); at !== -1 && blocks < EXIF_BLOCKS_MAX; at = find(bytes, EXIF_HEAD, at + 1)) {
    const start = at + EXIF_HEAD.length;
    if (!isTiff(bytes, start)) continue;
    if (kind === 'jpeg' && !startsAt(bytes, at - 4, [0xff, 0xe1])) continue;
    blocks++;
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

/**
 * HEIF et AVIF : places des blocs Exif, lues dans la table du fichier (`meta` : `iinf` donne leur numéro, `iloc` leur place). Leur en-tête
 * « Exif » est facultatif, et beaucoup de logiciels ne l'écrivent pas.
 */
function heifExif(bytes: Uint8Array): { from: number; to: number }[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const boxes = (from: number, to: number): Map<string, { from: number; to: number }> => {
    const out = new Map<string, { from: number; to: number }>();
    for (let at = from, n = 0; at + 8 <= to && n < 10_000; n++) {
      let size = view.getUint32(at);
      let head = 8;
      if (size === 1 && at + 16 <= to) [size, head] = [Number(view.getBigUint64(at + 8)), 16];
      if (size === 0) size = to - at;
      if (size < head || at + size > to) break;
      const type = latin(bytes, at + 4, at + 8);
      if (!out.has(type)) out.set(type, { from: at + head, to: at + size });
      at += size;
    }
    return out;
  };
  const meta = boxes(0, bytes.length).get('meta');
  const inner = meta && boxes(meta.from + 4, meta.to);
  const [info, places, idat] = [inner?.get('iinf'), inner?.get('iloc'), inner?.get('idat')];
  if (!info || !places || info.to - info.from < 8 || places.to - places.from < 8) return [];
  const exif = new Set<number>();
  for (let at = info.from + (bytes[info.from] === 0 ? 6 : 8), n = 0; at + 20 <= info.to && n < 10_000; n++) {
    const size = view.getUint32(at);
    if (size < 20) break;
    const version = bytes[at + 8]!;
    const wide = version === 3 ? 2 : 0;
    if (version >= 2 && startsAt(bytes, at + 16 + wide, ascii('Exif'))) exif.add(wide ? view.getUint32(at + 12) : view.getUint16(at + 12));
    at += size;
  }
  if (exif.size === 0) return [];
  const version = bytes[places.from]!;
  const [sizes, more] = [bytes[places.from + 4]!, bytes[places.from + 5]!];
  const [offsetSize, lengthSize, baseSize, indexSize] = [sizes >> 4, sizes & 15, more >> 4, version > 0 ? more & 15 : 0];
  if ([offsetSize, lengthSize, baseSize, indexSize].some((s) => s !== 0 && s !== 4 && s !== 8)) return [];
  const out: { from: number; to: number }[] = [];
  let at = places.from + 6;
  /** Nombre suivant, de `size` octets ; NaN au-delà de la table. */
  const next = (size: number): number => {
    at += size;
    if (at > places.to) return NaN;
    return size === 0 ? 0 : size === 2 ? view.getUint16(at - 2) : size === 4 ? view.getUint32(at - 4) : Number(view.getBigUint64(at - 8));
  };
  for (let left = next(version < 2 ? 2 : 4); left > 0 && out.length < EXIF_BLOCKS_MAX && at < places.to; left--) {
    const id = next(version < 2 ? 2 : 4);
    const method = version > 0 ? next(2) & 15 : 0;
    next(2);
    const base = next(baseSize);
    const count = next(2);
    for (let k = 0; k < count && at < places.to; k++) {
      next(indexSize);
      const start = base + next(offsetSize) + (method === 1 ? (idat?.from ?? NaN) : 0);
      const length = next(lengthSize);
      // Un bloc coupé en morceaux ne se lit pas ici ; aucun logiciel connu n'en écrit.
      if (exif.has(id) && count === 1 && method < 2 && start + length <= bytes.length) out.push({ from: start, to: start + length });
    }
  }
  return out;
}

function blankHeif(bytes: Uint8Array): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let found = false;
  for (const { from, to } of heifExif(bytes)) {
    // Quatre octets disent où commence le bloc TIFF, derrière un en-tête facultatif.
    const start = from + 4 <= to ? from + 4 + view.getUint32(from) : to;
    if (start < to && isTiff(bytes, start) && blankGps(bytes, start, to)) found = true;
  }
  return blankMarked(bytes, 'heif') || found;
}

/** Décompresse (zlib) en `max` octets au plus ; lève une erreur au-delà, ou si le texte est illisible. */
export type Inflate = (packed: Uint8Array, max: number) => Uint8Array;
/** Ce qui reste à décompresser dans le fichier, et de quoi le faire. */
interface Packed {
  left: number;
  inflate: Inflate;
}

/** Texte compressé d'un PNG, borné ; `null` : illisible, ou plus gros que ce qui reste à lire. */
function inflated(bytes: Uint8Array, budget: Packed): Uint8Array | null {
  budget.left -= bytes.length;
  if (budget.left < 0) return null;
  try {
    return budget.inflate(bytes, 4 * EXIF_MAX);
  } catch {
    return null;
  }
}

/** Vrai si ce bloc Exif ou ce texte XMP, rangé dans un texte PNG par un logiciel de conversion, dit un lieu. */
function tellsPlace(text: Uint8Array, key: string): boolean {
  const xmp = new Uint8Array(text);
  if (blankXmp(xmp, 0, xmp.length)) return true;
  // « Raw profile type exif » : un nom, une longueur, puis les octets en chiffres hexadécimaux.
  const hex = /^\s*\w{1,20}\s+\d{1,9}\s+([\da-f\s]*)/i.exec(latin(text, 0, Math.min(text.length, 4 * EXIF_MAX)))?.[1]?.replace(/\s+/g, '');
  if (!key.startsWith('raw profile type ') || !hex) return false;
  const raw = Uint8Array.from({ length: hex.length >> 1 }, (_, k) => parseInt(hex.slice(2 * k, 2 * k + 2), 16));
  const start = startsAt(raw, 0, EXIF_HEAD) ? EXIF_HEAD.length : 0;
  return isTiff(raw, start) ? blankGps(raw, start, raw.length) : blankXmp(raw, 0, raw.length);
}

/** Texte d'un PNG (`tEXt`, `zTXt`, `iTXt`) : `blanked`, vidé sur place ; `drop`, à retirer en entier ; `null`, ne dit aucun lieu. */
function pngText(bytes: Uint8Array, type: string, data: number, end: number, budget: Packed): 'blanked' | 'drop' | null {
  const nul = bytes.indexOf(0, data);
  if (nul === -1 || nul >= end || nul - data > 79) return null;
  const key = latin(bytes, data, nul).toLowerCase();
  let from = nul + 1;
  let packed = type === 'zTXt';
  if (packed) from += 1;
  if (type === 'iTXt') {
    packed = bytes[from] === 1;
    // Langue, puis nom traduit : deux textes finis par un zéro.
    from += 2;
    for (let k = 0; k < 2; k++) {
      const stop = bytes.indexOf(0, from);
      if (stop === -1 || stop >= end) return null;
      from = stop + 1;
    }
  }
  if (from >= end) return null;
  if (/gps(?:latitude|longitude|dest|position|coord|area)/.test(key)) {
    if (packed) return 'drop';
    const said = bytes.subarray(from, end).some((b) => b !== 0x20);
    bytes.fill(0x20, from, end);
    return said ? 'blanked' : null;
  }
  if (!packed && blankXmp(bytes, from, end)) return 'blanked';
  if (!packed && !key.startsWith('raw profile type ')) return null;
  const text = packed ? inflated(bytes.subarray(from, end), budget) : bytes.subarray(from, end);
  return text !== null && tellsPlace(text, key) ? 'drop' : null;
}

function blankPng(bytes: Uint8Array, inflate: Inflate): Uint8Array | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let found = false;
  let texts = 0;
  const budget: Packed = { left: PNG_PACKED_MAX, inflate };
  const dropped: [number, number][] = [];
  for (let at = PNG_HEAD.length; at + 12 <= bytes.length; ) {
    const data = at + 8;
    const end = data + view.getUint32(at);
    if (end + 4 > bytes.length) break;
    const type = latin(bytes, at + 4, data);
    const said = ['tEXt', 'zTXt', 'iTXt'].includes(type) && texts++ < PNG_TEXTS_MAX ? pngText(bytes, type, data, end, budget) : null;
    if (said === 'drop') dropped.push([at, end + 4]);
    if (said === 'blanked' || (type === 'eXIf' && isTiff(bytes, data) && blankGps(bytes, data, end))) {
      view.setUint32(end, crc32(bytes, at + 4, end));
      found = true;
    }
    at = end + 4;
  }
  if (dropped.length === 0) return found ? bytes : null;
  const kept = [...dropped, [bytes.length, bytes.length] as const].map(([from], k) => bytes.subarray(k === 0 ? 0 : dropped[k - 1]![1], from));
  const out = new Uint8Array(kept.reduce((n, part) => n + part.length, 0));
  let to = 0;
  for (const part of kept) {
    out.set(part, to);
    to += part.length;
  }
  return out;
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
export function withoutPhotoPlace(original: Uint8Array, inflate: Inflate): Uint8Array | null {
  const kind = photoKind(original);
  if (kind === null) return null;
  // Jamais `slice` : celui d'un `Buffer` partage ses octets avec l'original.
  const bytes = new Uint8Array(original);
  if (kind === 'png') return blankPng(bytes, inflate);
  if (kind === 'webp') return blankWebp(bytes) ? bytes : null;
  const inBlocks = kind === 'tiff' ? blankGps(bytes, 0, bytes.length) : kind === 'heif' ? blankHeif(bytes) : blankMarked(bytes, kind);
  return blankAllXmp(bytes) || inBlocks ? bytes : null;
}
