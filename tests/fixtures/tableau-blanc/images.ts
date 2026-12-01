/**
 * Images d'essai du chantier TABLEAU-BLANC (TB-7) : fabriques d'octets PNG et JPEG, écrites à la main (aucune bibliothèque
 * d'image). Les PNG sont de vrais PNG (pixels compressés par `zlib` de Node) ; les JPEG ont une **structure** de segments
 * exacte (le noyau ne lit que la structure, jamais les pixels) mais des données d'image factices : un vrai décodeur ne les
 * afficherait pas. L'e2e fabrique ses JPEG réels dans la fenêtre du produit.
 */

/**
 * `zlib` de Node, pris sans import : cette fixture est aussi compilée par le projet « web » (`tsconfig.web.json`, essais
 * `unit-web`), qui n'a pas les types de Node. `process.getBuiltinModule` existe depuis Node 22.3 (le dépôt exige 22.13).
 */
const { deflateSync } = (globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }).process.getBuiltinModule('node:zlib') as { deflateSync(data: Uint8Array, options?: { level?: number }): Uint8Array };

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export const concat = (...parts: (Uint8Array | number[])[]): Uint8Array => {
  const all = parts.map((p) => (p instanceof Uint8Array ? p : Uint8Array.from(p)));
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));
const u32 = (v: number) => [(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff];
const u16 = (v: number) => [(v >>> 8) & 0xff, v & 0xff];

/** Un morceau PNG : longueur, type, données, somme de contrôle (fausse si `badCrc`). */
export function pngChunk(type: string, data: Uint8Array | number[] = [], badCrc = false): Uint8Array {
  const body = concat(ascii(type), data);
  const crc = (crc32(body) ^ (badCrc ? 1 : 0)) >>> 0;
  return concat(u32(body.length - 4), body, u32(crc));
}

export interface PngOptions {
  /** Morceaux ajoutés entre `IHDR` et `IDAT`. */
  extra?: Uint8Array[];
  /** Gris sur 8 bits (type de couleur 0, un octet par point) : refusé au rangement depuis la relance 2 de TB-7 ; sinon RVBA (type 6, ce que la fenêtre écrit). */
  gray?: boolean;
  /**
   * Cinq derniers octets de l'`IHDR`, s'ils doivent **mentir** (les pixels restent ceux du type écrit sans cette option) :
   * profondeur, type de couleur, compression, filtre, entrelacement. Le noyau ne décode jamais les pixels : il ne juge que l'en-tête.
   */
  ihdr?: { depth?: number; colorType?: number; compression?: number; filter?: number; interlace?: number };
  /** Valeur de remplissage de chaque octet de pixel. */
  fill?: number;
  /** Pixels pseudo-aléatoires (suite fixe, graine donnée) : image incompressible, dont le poids suit les dimensions. */
  noise?: number;
  /** Dimensions écrites dans l'en-tête, si elles doivent mentir (les pixels restent ceux de `width` × `height`). */
  header?: { width: number; height: number };
}

/** PNG réel de `width` × `height` points, uni. */
export function png(width: number, height: number, options: PngOptions = {}): Uint8Array {
  const channels = options.gray ? 1 : 4;
  const row = new Uint8Array(1 + width * channels).fill(options.fill ?? 0x80);
  row[0] = 0;
  const raw = new Uint8Array(row.length * height);
  for (let y = 0; y < height; y++) raw.set(row, y * row.length);
  if (options.noise !== undefined) {
    let seed = (options.noise * 2654435761 + 1) >>> 0;
    for (let k = 0; k < raw.length; k++) {
      if (k % row.length === 0) continue;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      raw[k] = (k % row.length) % channels === 0 && channels === 4 ? 255 : seed >>> 24;
    }
  }
  const head = options.header ?? { width, height };
  const said = options.ihdr ?? {};
  const ihdr = pngChunk('IHDR', [...u32(head.width), ...u32(head.height), said.depth ?? 8, said.colorType ?? (options.gray ? 0 : 6), said.compression ?? 0, said.filter ?? 0, said.interlace ?? 0]);
  return concat(PNG_SIGNATURE, ihdr, ...(options.extra ?? []), pngChunk('IDAT', deflateSync(raw, { level: 9 })), pngChunk('IEND'));
}

/** PNG dont l'en-tête annonce `width` × `height` et dont les pixels sont un seul point : en-tête seul, sans le poids des pixels. */
export const pngHeaderOnly = (width: number, height: number): Uint8Array => png(1, 1, { header: { width, height } });

/** Un segment JPEG à longueur : `FF`, marqueur, longueur (deux octets, elle-même comprise), données. */
export function jpegSegment(marker: number, data: Uint8Array | number[] = []): Uint8Array {
  return concat([0xff, marker], u16(data.length + 2), data);
}

/** `APP0` JFIF de 16 octets, sans vignette (ou avec une vignette de `thumb` × `thumb` points). */
export function jfif(thumb = 0): Uint8Array {
  return jpegSegment(0xe0, concat(ascii('JFIF'), [0, 1, 1, 0, 0, 1, 0, 1, thumb, thumb], new Uint8Array(thumb * thumb * 3)));
}

/** `APP1` Exif factice portant un auteur et une position GPS en clair (ce que le ré-encodage doit retirer). */
export const EXIF_AUTHOR = 'Bernard Lemoine';
export const EXIF_GPS = 'GPS 46.3406N 2.6037E';
export function exif(): Uint8Array {
  return jpegSegment(0xe1, concat(ascii('Exif'), [0, 0], ascii(`MM\u0000*${EXIF_AUTHOR};${EXIF_GPS}`)));
}

export interface JpegOptions {
  /** Marqueur de la trame : `0xC0` (ligne de base) par défaut. */
  sof?: number;
  /** Segments placés après `APP0` (ou en tête s'il est absent). */
  extra?: Uint8Array[];
  /** `APP0` : JFIF sans vignette par défaut ; `null` pour aucun. */
  app0?: Uint8Array | null;
  /** Octets de données d'image après `SOS`. */
  scan?: number[];
  /** Nombre de balayages (`SOS`) : 1 par défaut. */
  scans?: number;
  /** Nombre de composantes de la trame (3 par défaut) ; le `SOS` par défaut en annonce autant. */
  components?: number;
  /** Octet de précision de la trame (8 par défaut). */
  precision?: number;
  /** Données de l'en-tête du `SOS` (après ses deux octets de longueur), si elles doivent être fabriquées. */
  sos?: number[];
}

/** Données de l'en-tête d'un `SOS` de `n` composantes, suivies de `more` octets libres : longueur écrite 6 + 2 × n + more. */
export const sosHeader = (n: number, more = 0, said = n): number[] => [said, ...Array.from({ length: n }, (_v, k) => [k + 1, k === 0 ? 0 : 0x11]).flat(), 0, 63, 0, ...new Array<number>(more).fill(0x41)];

/** JPEG à la structure exacte : `SOI`, `APP0`, `DQT`, trame, `DHT`, `SOS` et ses données, `EOI`. */
export function jpeg(width: number, height: number, options: JpegOptions = {}): Uint8Array {
  const app0 = options.app0 === undefined ? jfif() : options.app0;
  const dqt = jpegSegment(0xdb, [0, ...new Array<number>(64).fill(16)]);
  const components = options.components ?? 3;
  const sof = jpegSegment(options.sof ?? 0xc0, [options.precision ?? 8, ...u16(height), ...u16(width), components, ...Array.from({ length: components }, (_v, k) => [k + 1, k === 0 ? 0x22 : 0x11, k === 0 ? 0 : 1]).flat()]);
  const dht = jpegSegment(0xc4, [0, ...new Array<number>(16).fill(0)]);
  const sos = concat(jpegSegment(0xda, options.sos ?? sosHeader(components)), options.scan ?? [0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56]);
  const scans: Uint8Array[] = [];
  for (let k = 0; k < (options.scans ?? 1); k++) scans.push(sos);
  return concat([0xff, 0xd8], ...(app0 ? [app0] : []), ...(options.extra ?? []), dqt, sof, dht, ...scans, [0xff, 0xd9]);
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
/** Base64 d'une suite d'octets, écrit ici (indépendant de l'aide du noyau, qu'il sert à éprouver). */
export function base64(bytes: Uint8Array): string {
  const out: string[] = [];
  for (let k = 0; k < bytes.length; k += 3) {
    const b0 = bytes[k]!;
    const b1 = bytes[k + 1] ?? 0;
    const b2 = bytes[k + 2] ?? 0;
    out.push(B64[b0 >> 2]! + B64[((b0 & 3) << 4) | (b1 >> 4)]! + (k + 1 < bytes.length ? B64[((b1 & 15) << 2) | (b2 >> 6)]! : '=') + (k + 2 < bytes.length ? B64[b2 & 63]! : '='));
  }
  return out.join('');
}

/** Octets lus comme un texte latin (un signe par octet) : pour y chercher une chaîne en clair. */
export function latin1(bytes: Uint8Array): string {
  const out: string[] = [];
  for (let k = 0; k < bytes.length; k += 8192) out.push(String.fromCharCode(...bytes.subarray(k, k + 8192)));
  return out.join('');
}

/** Image de modèle (champ `images`) faite d'octets donnés : `mime`, `width` et `height` sont ceux que l'appelant annonce. */
export function imageOf(id: string, mime: 'image/png' | 'image/jpeg', bytes: Uint8Array, width: number, height: number, extra: Record<string, unknown> = {}) {
  return { id, mime, data: base64(bytes), width, height, x: 0, y: 0, w: Math.min(2000, Math.max(20, width)), h: Math.min(2000, Math.max(20, height)), ...extra };
}

/** Image PNG valide de `width` × `height` points (RVBA uni, type de couleur 6 : ce que la fenêtre range ; quelques dizaines de kilo-octets à 4 096 de côté). */
export const pngImage = (id: string, width = 40, height = 30, extra: Record<string, unknown> = {}) => imageOf(id, 'image/png', png(width, height), width, height, extra);
/** Image JPEG à la structure valide de `width` × `height` points. */
export const jpegImage = (id: string, width = 40, height = 30, extra: Record<string, unknown> = {}) => imageOf(id, 'image/jpeg', jpeg(width, height), width, height, extra);
