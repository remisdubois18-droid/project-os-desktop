/**
 * Contrôle d'une image PNG reçue de la fenêtre (chantier SCHEMAS, T4). Le PNG d'un schéma est le seul export qui ne soit pas
 * produit par le service : il est dessiné dans la fenêtre depuis le SVG du noyau. Avant de l'écrire, le service vérifie que
 * les octets sont **un PNG et rien d'autre** :
 * - taille bornée (avant tout parcours) ; signature ;
 * - suite de morceaux bien formée du premier au dernier octet : `IHDR` en tête (13 octets), `IEND` en dernier, **aucun octet
 *   après** (pas de contenu ajouté à la suite), somme de contrôle de chaque morceau ;
 * - dimensions non nulles, bornées, et égales à celles du dessin attendu à un facteur entier près (1 à 4).
 * Les pixels eux-mêmes ne sont pas décodés. Fonctions pures : octets en entrée, aucun accès au poste.
 */
import { PosError } from '../contracts/errors';
import { DIAGRAM_PNG_LIMITS } from './model';

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
/** Facteurs d'agrandissement admis entre le dessin du noyau et l'image. */
export const PNG_SCALES = [1, 2, 3, 4] as const;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array, from: number, to: number): number {
  let c = 0xffffffff;
  for (let k = from; k < to; k++) c = CRC_TABLE[(c ^ bytes[k]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const refuse = (detail: string) => new PosError('VALIDATION', `Image refusée : ${detail} Rien n’a été écrit.`);

/** Vérifie les octets d'un PNG et rend ses dimensions ; lève un refus en français sinon. */
export function checkPngBytes(bytes: Uint8Array): { width: number; height: number } {
  if (bytes.byteLength > DIAGRAM_PNG_LIMITS.maxBytes) throw refuse(`l’image dépasse ${DIAGRAM_PNG_LIMITS.maxBytes / 1024 / 1024} Mio.`);
  if (bytes.byteLength < SIGNATURE.length || SIGNATURE.some((b, k) => bytes[k] !== b)) throw refuse('ce n’est pas un PNG.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = SIGNATURE.length;
  let width = 0;
  let height = 0;
  let first = true;
  for (let guard = 0; ; guard++) {
    if (guard > 100_000) throw refuse('PNG mal formé (trop de morceaux).');
    // Longueur (4), type (4), données, somme de contrôle (4).
    if (at + 12 > bytes.byteLength) throw refuse('PNG incomplet.');
    const length = view.getUint32(at);
    const end = at + 12 + length;
    if (length > bytes.byteLength || end > bytes.byteLength) throw refuse('PNG incomplet.');
    const type = String.fromCharCode(bytes[at + 4]!, bytes[at + 5]!, bytes[at + 6]!, bytes[at + 7]!);
    if (crc32(bytes, at + 4, at + 8 + length) !== view.getUint32(at + 8 + length)) throw refuse('PNG altéré (somme de contrôle fausse).');
    if (first) {
      if (type !== 'IHDR' || length !== 13) throw refuse('ce n’est pas un PNG.');
      width = view.getUint32(at + 8);
      height = view.getUint32(at + 12);
      first = false;
    }
    at = end;
    if (type === 'IEND') break;
  }
  if (at !== bytes.byteLength) throw refuse('des octets suivent la fin de l’image (octets après la fin du PNG).');
  if (width < 1 || height < 1 || width > DIAGRAM_PNG_LIMITS.maxSide || height > DIAGRAM_PNG_LIMITS.maxSide) {
    throw refuse(`dimensions hors des bornes (${DIAGRAM_PNG_LIMITS.maxSide} points de côté au plus).`);
  }
  return { width, height };
}

/** Vrai si l'image a les dimensions du dessin attendu, à un facteur entier admis près. */
export function pngMatchesDrawing(image: { width: number; height: number }, drawing: { width: number; height: number }): boolean {
  return PNG_SCALES.some((k) => image.width === drawing.width * k && image.height === drawing.height * k);
}

/** Facteur d'agrandissement choisi par l'écran : 2 si l'image tient dans les bornes, sinon 1. */
export function pngScaleFor(drawing: { width: number; height: number }): number {
  return Math.max(drawing.width, drawing.height) * 2 <= DIAGRAM_PNG_LIMITS.maxSide / 2 ? 2 : 1;
}
