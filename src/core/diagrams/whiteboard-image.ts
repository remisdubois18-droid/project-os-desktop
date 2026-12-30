/**
 * Contrôle des octets d'une image d'un tableau blanc (chantier TABLEAU-BLANC, étape TB-7 ; décision D-263 : « PNG et JPEG
 * bornés »). Une image collée, déposée ou venue d'un autre poste est une **entrée hostile** :
 * - son type se juge par ses **octets** (signature puis structure complète), jamais par son nom ni par le type annoncé ;
 * - sa taille est bornée **avant** toute lecture, ses dimensions sont lues dans l'en-tête (`IHDR`, trame `SOFn`) **avant**
 *   tout décodage (garde contre les bombes de décompression) ; les pixels ne sont jamais décodés ici ;
 * - deux contrôles : **à l'entrée** (`input` : octets reçus, avant le décodage par la fenêtre) et **au rangement**
 *   (`stored` : à chaque validation du modèle), qui n'admet que ce que le ré-encodage de la fenêtre produit — aucune
 *   métadonnée (Exif, position, auteur, profil, commentaire, texte).
 *
 * PNG : la suite des morceaux est lue par `readPngChunks`, **la seule** lecture de morceaux PNG du noyau (passage CH-287) :
 * `checkPngBytes` (`png.ts`, export PNG d'un schéma) l'appelle aussi, sans recopie ni seconde somme de contrôle. L'aide vit
 * ici et non dans `png.ts` parce que le modèle du tableau blanc s'en sert et que `png.ts` importe `model.ts`, qui importe
 * ce modèle : la poser dans `png.ts` fait un cycle de chargement (plantage constaté, journal de la fiche, demande TB-7-D1).
 * Ce fichier n'importe donc **aucun** module du dossier.
 *
 * Fonctions pures : octets ou texte en entrée, aucun accès au poste, aucune adresse lue ni écrite hors `data:`.
 */
import { PosError } from '../contracts/errors';

export const WHITEBOARD_IMAGE_MIMES = ['image/png', 'image/jpeg'] as const;
export type WhiteboardImageMime = (typeof WHITEBOARD_IMAGE_MIMES)[number];

/**
 * Bornes des images d'un tableau blanc (choix réversibles). 1 Mio par image, 2 Mio pour toutes (le fichier reste sous ses
 * 4 Mio, base64 compris), 20 images, 4 096 points de côté, 16 × 1 024 × 1 024 points par image (4 096 × 4 096) et, choix de
 * la coordination (D-274), 32 × 1 024 × 1 024 points pour toutes les images d'un tableau blanc (mémoire de l'écran).
 */
export const WHITEBOARD_IMAGE_LIMITS = {
  images: 20,
  maxBytes: 1024 * 1024,
  totalBytes: 2 * 1024 * 1024,
  maxSide: 4096,
  maxPixels: 16 * 1024 * 1024,
  totalPixels: 32 * 1024 * 1024,
} as const;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array, from: number, to: number): number {
  let c = 0xffffffff;
  for (let k = from; k < to; k++) c = CRC_TABLE[(c ^ bytes[k]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Refus de la lecture des morceaux PNG : phrase de l'export PNG d'un schéma (`checkPngBytes`), inchangée. */
const pngRefusal = (detail: string) => new PosError('VALIDATION', `Image refusée : ${detail} Rien n’a été écrit.`);

/**
 * Lit la suite des morceaux d'un PNG sans les décoder (code déplacé mot pour mot de `checkPngBytes`, passage CH-287 : mêmes
 * refus, mêmes phrases, même ordre) : signature, morceaux bien formés du premier au dernier octet, somme de contrôle de
 * chacun, `IHDR` en tête, `IEND` en dernier, aucun octet après. Rend le type de chaque morceau, dans l'ordre, et les
 * dimensions de l'en-tête. Aucune borne de taille ni de dimensions ici : l'appelant pose les siennes (la taille, avant).
 */
export function readPngChunks(bytes: Uint8Array): { types: string[]; width: number; height: number } {
  if (bytes.byteLength < PNG_SIGNATURE.length || PNG_SIGNATURE.some((b, k) => bytes[k] !== b)) throw pngRefusal('ce n’est pas un PNG.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const types: string[] = [];
  let at = PNG_SIGNATURE.length;
  let width = 0;
  let height = 0;
  let first = true;
  for (let guard = 0; ; guard++) {
    if (guard > 100_000) throw pngRefusal('PNG mal formé (trop de morceaux).');
    // Longueur (4), type (4), données, somme de contrôle (4).
    if (at + 12 > bytes.byteLength) throw pngRefusal('PNG incomplet.');
    const length = view.getUint32(at);
    const end = at + 12 + length;
    if (length > bytes.byteLength || end > bytes.byteLength) throw pngRefusal('PNG incomplet.');
    const type = String.fromCharCode(bytes[at + 4]!, bytes[at + 5]!, bytes[at + 6]!, bytes[at + 7]!);
    if (crc32(bytes, at + 4, at + 8 + length) !== view.getUint32(at + 8 + length)) throw pngRefusal('PNG altéré (somme de contrôle fausse).');
    if (first) {
      if (type !== 'IHDR' || length !== 13) throw pngRefusal('ce n’est pas un PNG.');
      width = view.getUint32(at + 8);
      height = view.getUint32(at + 12);
      first = false;
    }
    types.push(type);
    at = end;
    if (type === 'IEND') break;
  }
  if (at !== bytes.byteLength) throw pngRefusal('des octets suivent la fin de l’image (octets après la fin du PNG).');
  return { types, width, height };
}

export interface WhiteboardImageInfo {
  mime: WhiteboardImageMime;
  width: number;
  height: number;
}
export type WhiteboardImageVerdict = ({ ok: true } & WhiteboardImageInfo) | { ok: false; problem: string };
/** `input` : octets collés ou déposés, avant décodage ; `stored` : octets rangés (résultat du ré-encodage). */
export type WhiteboardImageStage = 'input' | 'stored';

/** Bornes d'une image reçue ; une page Word (D-608), qui réduit l'image avant de la ranger, en reçoit de plus grandes. */
export type ImageBounds = Record<'maxBytes' | 'maxSide' | 'maxPixels', number>;
export const tooHeavyImage = (maxBytes: number): string => `l’image dépasse ${maxBytes / 1024 / 1024} Mio.`;
const NOT_AN_IMAGE = 'seules les images PNG et JPEG sont reçues (type jugé par les octets du fichier).';

/** Défaut des dimensions lues dans l'en-tête, ou `null`. */
function sizeProblem(width: number, height: number, { maxSide, maxPixels }: ImageBounds): string | null {
  if (width < 1 || height < 1 || width > maxSide || height > maxSide || width * height > maxPixels) return `dimensions hors des bornes (${width} × ${height} ; ${maxSide} points de côté au plus).`;
  return null;
}

/**
 * Morceaux PNG admis au rangement : ceux que le ré-encodage de la fenêtre écrit (relevé du produit construit, TB-7,
 * relance 2 : `IHDR, IDAT, IDAT, IEND`). Aucun texte, aucun profil, aucune date ; ni palette (`PLTE`) ni transparence à part
 * (`tRNS`) : la fenêtre n'en écrit pas, et les types de couleur admis n'en ont pas l'usage.
 */
const PNG_STORED_CHUNKS: ReadonlySet<string> = new Set(['IHDR', 'IDAT', 'IEND']);

/**
 * En-tête d'un PNG rangé (TB-7, relance 2), ou `null` : les cinq derniers octets de l'`IHDR` (octets 24 à 28 du fichier, que
 * `readPngChunks` vient de valider : `IHDR` en tête, 13 octets) n'ont que la forme que la fenêtre écrit — 8 bits par canal,
 * couleur vraie avec ou sans transparence (types 6 et 2), compression 0, filtre 0, aucun entrelacement. Un PNG de 16 bits par
 * canal écrit à la main doublerait la mémoire du décodage ; une palette ou un gris n'est jamais écrit par le produit. Les
 * nombres dits dans la phrase sont un octet de l'en-tête (0 à 255), jamais un texte libre du fichier.
 */
function pngStoredHeaderProblem(bytes: Uint8Array): string | null {
  const [depth, colorType, compression, filter, interlace] = [bytes[24]!, bytes[25]!, bytes[26]!, bytes[27]!, bytes[28]!];
  if (depth !== 8) return `PNG de profondeur ${depth} non admis au rangement (8 bits par canal seulement).`;
  if (colorType !== 6 && colorType !== 2) return `PNG de type de couleur ${colorType} non admis au rangement.`;
  if (compression !== 0 || filter !== 0) return 'PNG de compression ou de filtre inconnu, non admis au rangement.';
  if (interlace !== 0) return 'PNG entrelacé non admis au rangement.';
  return null;
}

function pngVerdict(bytes: Uint8Array, stage: WhiteboardImageStage, bounds: ImageBounds): WhiteboardImageVerdict {
  let read: { types: string[]; width: number; height: number };
  try {
    read = readPngChunks(bytes);
  } catch (e) {
    // Phrase de `readPngChunks`, sans l'enveloppe de l'export PNG (« Image refusée : … Rien n'a été écrit. »).
    return { ok: false, problem: PosError.is(e) ? e.message.replace(/^Image refusée : /, '').replace(/ Rien n’a été écrit\.$/, '') : 'PNG illisible.' };
  }
  const size = sizeProblem(read.width, read.height, bounds);
  if (size) return { ok: false, problem: size };
  if (read.types.includes('acTL')) return { ok: false, problem: 'PNG animé non admis.' };
  if (!read.types.includes('IDAT')) return { ok: false, problem: 'PNG sans données d’image.' };
  if (stage === 'stored') {
    const header = pngStoredHeaderProblem(bytes);
    if (header) return { ok: false, problem: header };
    const foreign = read.types.find((type) => !PNG_STORED_CHUNKS.has(type));
    if (foreign !== undefined) return { ok: false, problem: `morceau « ${/^[A-Za-z]{4}$/.test(foreign) ? foreign : '?'} » non admis au rangement.` };
    // Un second `IHDR` (TB-7, relance 1, m1) se juge ici et non dans `readPngChunks`, dont les refus restent ceux de
    // l'export PNG d'un schéma (passage CH-287).
    if (read.types.indexOf('IHDR', 1) !== -1) return { ok: false, problem: 'plus d’un morceau « IHDR », non admis au rangement.' };
  }
  return { ok: true, mime: 'image/png', width: read.width, height: read.height };
}

/**
 * Bornes d'un JPEG rangé : `DQT` de 4 × 65 + 2 octets, `DHT` de 4 × (1 + 16 + 256) + 2 octets, `DRI` de 4 octets ; 4 `DQT`,
 * 8 `DHT` et 1 `DRI` au plus ; et, relance 2 (ce que la fenêtre écrit, relevé du produit construit) : trame de ligne de base
 * (`FFC0`) de 8 bits de précision et de 3 composantes, jamais plus.
 */
const JPEG_STORED = { dqtBytes: 4 * 65 + 2, dhtBytes: 4 * (1 + 16 + 256) + 2, driBytes: 4, dqt: 4, dht: 8, dri: 1, precision: 8, components: 3 } as const;

const hex = (marker: number) => `FF${marker.toString(16).toUpperCase().padStart(2, '0')}`;

/**
 * Structure d'un JPEG : `SOI`, suite de segments bien formée, données d'image après chaque `SOS` lues jusqu'au marqueur
 * suivant (`FF 00` et les reprises `RST0` à `RST7` admis) **sans décodage**, `EOI`, rien après. La trame est jugée dès
 * qu'elle est lue : des dimensions hors des bornes sont refusées sans que la suite soit parcourue.
 */
function jpegVerdict(bytes: Uint8Array, stage: WhiteboardImageStage, bounds: ImageBounds): WhiteboardImageVerdict {
  const n = bytes.byteLength;
  const stored = stage === 'stored';
  let at = 2;
  let frame: { width: number; height: number; components: number } | null = null;
  let scans = 0;
  let segments = 0;
  const tables = { dqt: 0, dht: 0, dri: 0 };
  const bad = (problem: string): WhiteboardImageVerdict => ({ ok: false, problem });
  for (;;) {
    if (at + 2 > n) return bad('JPEG incomplet.');
    if (bytes[at] !== 0xff) return bad('JPEG mal formé (marqueur attendu).');
    const marker = bytes[at + 1]!;
    if (marker === 0xff) {
      // Octet de remplissage avant un marqueur : toléré à l'entrée, jamais écrit par le ré-encodage.
      if (stored) return bad('JPEG mal formé (octets de remplissage).');
      at++;
      continue;
    }
    at += 2;
    if (marker === 0xd9) break;
    // Marqueurs sans longueur, hors de leur place : octet nul, `TEM`, reprises hors des données, second `SOI`.
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) return bad(`JPEG mal formé (marqueur ${hex(marker)} inattendu).`);
    if (at + 2 > n) return bad('JPEG incomplet.');
    const length = (bytes[at]! << 8) | bytes[at + 1]!;
    if (length < 2) return bad('JPEG mal formé (longueur de segment).');
    if (at + length > n) return bad('JPEG incomplet.');
    const body = at + 2;
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) {
      if (marker > 0xc2) return bad(`trame JPEG non admise (${hex(marker)}) : ligne de base ou progressif seulement.`);
      if (marker === 0xc2 && stored) return bad('JPEG progressif non admis au rangement.');
      if (frame) return bad('JPEG à plusieurs trames.');
      if (length < 8 || length !== 8 + 3 * bytes[body + 5]!) return bad('JPEG mal formé (trame).');
      const height = (bytes[body + 1]! << 8) | bytes[body + 2]!;
      const width = (bytes[body + 3]! << 8) | bytes[body + 4]!;
      const size = sizeProblem(width, height, bounds);
      if (size) return bad(size);
      const components = bytes[body + 5]!;
      if (stored) {
        // Relance 2 : une trame de 12 ou 16 bits (pendant du PNG de 16 bits) ou d'un autre procédé, et une trame de 1, 2, 4
        // ou jusqu'à 255 composantes (773 octets), ne sont jamais écrites par la fenêtre. Le nombre dit est un octet de la trame.
        if (marker !== 0xc0 || bytes[body] !== JPEG_STORED.precision) return bad('trame JPEG non admise au rangement (ligne de base de 8 bits seulement).');
        if (components !== JPEG_STORED.components) return bad(`nombre de composantes de la trame JPEG non admis au rangement (${components}).`);
      }
      frame = { width, height, components };
    } else if (marker === 0xe0) {
      // Au rangement : un seul `APP0`, en tête, JFIF de 16 octets, vignette 0 × 0 (aucun octet libre).
      if (stored) {
        const jfif = segments === 0 && length === 16 && bytes[body] === 0x4a && bytes[body + 1] === 0x46 && bytes[body + 2] === 0x49 && bytes[body + 3] === 0x46 && bytes[body + 4] === 0 && bytes[body + 12] === 0 && bytes[body + 13] === 0;
        if (!jfif) return bad('segment APP0 inattendu au rangement (un seul, JFIF sans vignette, en tête).');
      }
    } else if (marker >= 0xe1 && marker <= 0xef) {
      if (stored) return bad(`métadonnées (segment APP${marker - 0xe0}) non admises au rangement.`);
    } else if (marker === 0xfe) {
      if (stored) return bad('commentaire (segment COM) non admis au rangement.');
    } else if (marker === 0xda) {
      if (!frame) return bad('JPEG mal formé (données avant la trame).');
      if (stored) {
        // Relance 2 : l'en-tête d'un balayage n'a que sa taille utile, 6 + 2 × n octets (n composantes, de 1 à celles de la
        // trame) ; sans cette borne il porterait jusqu'à 65 535 octets libres.
        const count = length >= 3 ? bytes[body]! : 0;
        if (count < 1 || count > frame.components) return bad('segment SOS d’une longueur inattendue, non admis au rangement.');
        if (length !== 6 + 2 * count) return bad('segment SOS d’une longueur inattendue, non admis au rangement.');
      }
      scans++;
    } else if (marker !== 0xc4 && marker !== 0xdb && marker !== 0xdd) {
      // Hors tables de Huffman (`DHT`), tables de quantification (`DQT`) et intervalle de reprise (`DRI`) : rien n'est admis.
      return bad(`segment JPEG inattendu (${hex(marker)}).`);
    } else if (stored) {
      // Au rangement, une table ne dépasse pas ce que la norme lui donne (quatre tables au plus par segment) : pas de place
      // pour des octets libres au-delà. Longueurs écrites, leurs deux octets compris.
      if (marker === 0xdb && length > JPEG_STORED.dqtBytes) return bad('segment DQT de plus de 262 octets, non admis au rangement.');
      if (marker === 0xc4 && length > JPEG_STORED.dhtBytes) return bad('segment DHT de plus de 1 094 octets, non admis au rangement.');
      if (marker === 0xdd && length !== JPEG_STORED.driBytes) return bad('segment DRI d’une longueur autre que 4, non admis au rangement.');
      // Nombre de tables (relance 1, m1) : une suite de tables vides ou redites ne sert pas de cachette.
      if (marker === 0xdb && ++tables.dqt > JPEG_STORED.dqt) return bad('plus de 4 segments DQT, non admis au rangement.');
      if (marker === 0xc4 && ++tables.dht > JPEG_STORED.dht) return bad('plus de 8 segments DHT, non admis au rangement.');
      if (marker === 0xdd && ++tables.dri > JPEG_STORED.dri) return bad('plus d’un segment DRI, non admis au rangement.');
    }
    segments++;
    at += length;
    if (marker === 0xda) {
      // Données d'image : lues jusqu'au marqueur suivant, sans décodage.
      for (;;) {
        if (at >= n) return bad('JPEG incomplet.');
        if (bytes[at] !== 0xff) {
          at++;
          continue;
        }
        if (at + 1 >= n) return bad('JPEG incomplet.');
        const next = bytes[at + 1]!;
        if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
          at += 2;
          continue;
        }
        break;
      }
    }
  }
  if (at !== n) return bad('des octets suivent la fin de l’image (octets après la fin du JPEG).');
  if (!frame) return bad('JPEG sans trame.');
  if (scans === 0) return bad('JPEG sans données d’image.');
  return { ok: true, mime: 'image/jpeg', width: frame.width, height: frame.height };
}

const ICC_NAME = [0x49, 0x43, 0x43, 0x5f, 0x50, 0x52, 0x4f, 0x46, 0x49, 0x4c, 0x45, 0x00];

/**
 * Retire d'un JPEG ses segments `APP2` de **profil de couleur** (`ICC_PROFILE`), et eux seuls : le ré-encodage de la fenêtre
 * (Chromium) en écrit un (mesuré par l'e2e de TB-7 ; un profil est une métadonnée, que la fiche fait retirer). Les segments
 * sont recopiés tels quels jusqu'au premier `SOS` ; la suite (données d'image) n'est pas touchée. Tout autre segment reste
 * en place : le contrôle « au rangement » le refuse s'il n'est pas admis — rien n'est admis ici. Rend les octets reçus si
 * aucun profil n'est trouvé ou si la suite des segments n'est pas lisible (le contrôle dira pourquoi).
 */
export function stripJpegColorProfile(bytes: Uint8Array): Uint8Array {
  const n = bytes.byteLength;
  if (n < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;
  const kept: [number, number][] = [];
  let from = 0;
  let at = 2;
  let found = false;
  for (;;) {
    if (at + 4 > n || bytes[at] !== 0xff) return bytes;
    const marker = bytes[at + 1]!;
    if (marker === 0xda) break;
    if (marker === 0xff || marker === 0xd9 || marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) return bytes;
    const length = (bytes[at + 2]! << 8) | bytes[at + 3]!;
    if (length < 2 || at + 2 + length > n) return bytes;
    if (marker === 0xe2 && length >= 2 + ICC_NAME.length && ICC_NAME.every((b, k) => bytes[at + 4 + k] === b)) {
      kept.push([from, at]);
      from = at + 2 + length;
      found = true;
    }
    at += 2 + length;
  }
  if (!found) return bytes;
  kept.push([from, n]);
  const out = new Uint8Array(kept.reduce((total, [a, b]) => total + (b - a), 0));
  let to = 0;
  for (const [a, b] of kept) {
    out.set(bytes.subarray(a, b), to);
    to += b - a;
  }
  return out;
}

/**
 * Juge les octets d'une image : type (par les octets), dimensions de l'en-tête, ou la raison du refus (phrase en français,
 * sans préfixe : l'appelant dit « Collage refusé », « Dépôt refusé » ou nomme l'image).
 */
export function inspectWhiteboardImage(bytes: Uint8Array, stage: WhiteboardImageStage, bounds: ImageBounds = WHITEBOARD_IMAGE_LIMITS): WhiteboardImageVerdict {
  if (bytes.byteLength > bounds.maxBytes) return { ok: false, problem: tooHeavyImage(bounds.maxBytes) };
  if (bytes.byteLength >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return pngVerdict(bytes, stage, bounds);
  if (bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return jpegVerdict(bytes, stage, bounds);
  return { ok: false, problem: NOT_AN_IMAGE };
}

/** Comme `inspectWhiteboardImage`, mais lève un refus (`PosError('VALIDATION')`, « Image refusée : … »). */
export function checkWhiteboardImageBytes(bytes: Uint8Array, stage: WhiteboardImageStage): WhiteboardImageInfo {
  const verdict = inspectWhiteboardImage(bytes, stage);
  if (!verdict.ok) throw new PosError('VALIDATION', `Image refusée : ${verdict.problem}`);
  return { mime: verdict.mime, width: verdict.width, height: verdict.height };
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
/** Valeur de chaque signe de l'alphabet (indice : code du signe), -1 sinon. */
const VALUE = (() => {
  const table = new Int8Array(128).fill(-1);
  for (let k = 0; k < ALPHABET.length; k++) table[ALPHABET.charCodeAt(k)] = k;
  return table;
})();
/** Valeur du signe de rang `at`, ou -1 s'il est hors de l'alphabet (bourrage compris). */
const valueAt = (data: string, at: number): number => {
  const code = data.charCodeAt(at);
  return code < 128 ? VALUE[code]! : -1;
};
/** Alphabet du base64 : une classe simple, sans groupe répété (temps linéaire) ; le bourrage n'est admis qu'en fin. */
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;
/** Longueur au plus du base64 d'une image (1 Mio d'octets). */
const MAX_BASE64 = 4 * Math.ceil(WHITEBOARD_IMAGE_LIMITS.maxBytes / 3);
const NOT_BASE64 = 'contenu qui n’est pas du base64 canonique.';

/** Poids en octets annoncé par la longueur d'un base64 (sans le lire) ; exact pour un base64 canonique. */
export function whiteboardImageBase64Bytes(data: string): number {
  const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor(data.length / 4) * 3 - padding);
}

/**
 * Octets d'un base64 **canonique** : longueur multiple de 4, alphabet seul, bourrage en fin seulement, bits inutilisés à
 * zéro (un seul texte par suite d'octets). La longueur est jugée **avant** toute lecture du texte.
 */
export function whiteboardImageBytes(data: string): { ok: true; bytes: Uint8Array } | { ok: false; problem: string } {
  if (data.length > MAX_BASE64) return { ok: false, problem: tooHeavyImage(WHITEBOARD_IMAGE_LIMITS.maxBytes) };
  if (data.length % 4 !== 0 || !BASE64.test(data)) return { ok: false, problem: NOT_BASE64 };
  const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
  const bytes = new Uint8Array((data.length / 4) * 3 - padding);
  let out = 0;
  for (let k = 0; k < data.length; k += 4) {
    const a = VALUE[data.charCodeAt(k)]!;
    const b = VALUE[data.charCodeAt(k + 1)]!;
    const last = k + 4 === data.length;
    const c = last && padding === 2 ? 0 : VALUE[data.charCodeAt(k + 2)]!;
    const d = last && padding >= 1 ? 0 : VALUE[data.charCodeAt(k + 3)]!;
    const word = (a << 18) | (b << 12) | (c << 6) | d;
    if (last && padding > 0) {
      // Bits au-delà des octets rangés : zéro, sinon deux textes diraient les mêmes octets.
      if ((padding === 2 && (b & 0x0f) !== 0) || (padding === 1 && (c & 0x03) !== 0)) return { ok: false, problem: NOT_BASE64 };
      bytes[out++] = word >> 16;
      if (padding === 1) bytes[out++] = (word >> 8) & 0xff;
    } else {
      bytes[out++] = word >> 16;
      bytes[out++] = (word >> 8) & 0xff;
      bytes[out++] = word & 0xff;
    }
  }
  return { ok: true, bytes };
}

/** Base64 canonique d'une suite d'octets (celui que `whiteboardImageBytes` relit). */
export function whiteboardImageBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  // Par tranches (multiple de 3 octets) : jamais une liste d'arguments géante.
  const STEP = 3 * 2048;
  for (let from = 0; from < bytes.length; from += STEP) {
    const to = Math.min(bytes.length, from + STEP);
    const codes: number[] = [];
    for (let k = from; k < to; k += 3) {
      const b0 = bytes[k]!;
      const b1 = k + 1 < to ? bytes[k + 1]! : 0;
      const b2 = k + 2 < to ? bytes[k + 2]! : 0;
      codes.push(ALPHABET.charCodeAt(b0 >> 2), ALPHABET.charCodeAt(((b0 & 0x03) << 4) | (b1 >> 4)), k + 1 < to ? ALPHABET.charCodeAt(((b1 & 0x0f) << 2) | (b2 >> 6)) : 61, k + 2 < to ? ALPHABET.charCodeAt(b2 & 0x3f) : 61);
    }
    parts.push(String.fromCharCode.apply(null, codes));
  }
  return parts.join('');
}

/**
 * Type et dimensions lus dans l'**en-tête** d'un base64, sans décoder le reste (les octets sont lus un à un, à la demande) :
 * PNG, les 24 premiers octets (`IHDR`) ; JPEG, les marqueurs et longueurs des segments jusqu'à la trame. `null` si
 * l'en-tête n'est pas lisible (le contrôle complet dira pourquoi). Sert à borner le total des points d'un tableau blanc
 * avant l'analyse de chaque image.
 */
export function whiteboardImageHeader(data: string): WhiteboardImageInfo | null {
  if (data.length > MAX_BASE64) return null;
  const byte = (at: number): number => {
    const q = Math.floor(at / 3) * 4;
    if (q + 3 >= data.length) return -1;
    const a = valueAt(data, q);
    const b = valueAt(data, q + 1);
    const c = valueAt(data, q + 2);
    const d = valueAt(data, q + 3);
    const rank = at % 3;
    if (a < 0 || b < 0 || (rank >= 1 && c < 0) || (rank === 2 && d < 0)) return -1;
    return rank === 0 ? ((a << 2) | (b >> 4)) & 0xff : rank === 1 ? ((b << 4) | (c >> 2)) & 0xff : ((c << 6) | d) & 0xff;
  };
  const word = (at: number, size: 2 | 4): number => {
    let value = 0;
    for (let k = 0; k < size; k++) {
      const b = byte(at + k);
      if (b < 0) return -1;
      value = value * 256 + b;
    }
    return value;
  };
  const b0 = byte(0);
  const b1 = byte(1);
  if (b0 === 0x89 && b1 === 0x50) {
    // Signature (8), longueur (4), « IHDR » (4), largeur (4), hauteur (4).
    if (word(2, 2) !== 0x4e47 || word(4, 4) !== 0x0d0a1a0a || word(12, 4) !== 0x49484452) return null;
    const width = word(16, 4);
    const height = word(20, 4);
    return width < 0 || height < 0 ? null : { mime: 'image/png', width, height };
  }
  if (b0 !== 0xff || b1 !== 0xd8) return null;
  let at = 2;
  // Aucune garde de nombre de segments : chaque tour avance d'un octet au moins, et `byte()` rend -1 en fin de texte.
  for (;;) {
    if (byte(at) !== 0xff) return null;
    const marker = byte(at + 1);
    if (marker === 0xff) {
      at++;
      continue;
    }
    if (marker < 0xc0 || marker === 0xd9 || marker === 0xda || (marker >= 0xd0 && marker <= 0xd8)) return null;
    const length = word(at + 2, 2);
    if (length < 2) return null;
    if (marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      const height = word(at + 5, 2);
      const width = word(at + 7, 2);
      return width < 0 || height < 0 ? null : { mime: 'image/jpeg', width, height };
    }
    at += 2 + length;
  }
}

/**
 * Premier défaut d'une image rangée (champ `images` du modèle), ou `null` : base64 canonique, octets admis au rangement,
 * `mime` égal au type jugé par les octets, `width` et `height` égaux à ceux de l'en-tête. Phrase sans préfixe.
 */
export function whiteboardImageRecordProblem(image: { mime: unknown; data: unknown; width: unknown; height: unknown }): string | null {
  if (typeof image.data !== 'string') return 'contenu attendu (base64).';
  const decoded = whiteboardImageBytes(image.data);
  if (!decoded.ok) return decoded.problem;
  const verdict = inspectWhiteboardImage(decoded.bytes, 'stored');
  if (!verdict.ok) return verdict.problem;
  if (image.mime !== verdict.mime) return `type annoncé (${WHITEBOARD_IMAGE_MIMES.find((m) => m === image.mime) ?? 'inconnu'}) différent du type des octets (${verdict.mime}).`;
  if (image.width !== verdict.width || image.height !== verdict.height) {
    const said = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? String(v) : '?');
    return `dimensions annoncées (${said(image.width)} × ${said(image.height)}) différentes de celles de l’en-tête (${verdict.width} × ${verdict.height}).`;
  }
  return null;
}

/**
 * Adresse `data:` d'une image, **écrite par le code** : préfixe fixe pour les deux types admis, puis le base64 si son
 * alphabet est le bon (jamais un guillemet, un chevron ni une autre adresse). `null` pour toute autre valeur : l'image
 * n'est alors ni dessinée ni affichée. Seule adresse d'image que le produit écrit pour un tableau blanc (SVG et écran).
 */
export function whiteboardImageDataUrl(image: { mime: unknown; data: unknown }): string | null {
  const mime = WHITEBOARD_IMAGE_MIMES.find((m) => m === image.mime);
  if (mime === undefined || typeof image.data !== 'string' || image.data === '' || image.data.length > MAX_BASE64 || !BASE64.test(image.data)) return null;
  return `data:${mime};base64,${image.data}`;
}
