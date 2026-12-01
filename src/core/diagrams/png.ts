/**
 * Contrôle d'une image PNG reçue de la fenêtre (chantier SCHEMAS, T4). Le PNG d'un schéma est le seul export qui ne soit pas
 * produit par le service : il est dessiné dans la fenêtre depuis le SVG du noyau. Avant de l'écrire, le service vérifie que
 * les octets sont **un PNG et rien d'autre** :
 * - taille bornée (avant tout parcours) ; signature ;
 * - suite de morceaux bien formée du premier au dernier octet : `IHDR` en tête (13 octets), `IEND` en dernier, **aucun octet
 *   après** (pas de contenu ajouté à la suite), somme de contrôle de chaque morceau ;
 * - dimensions non nulles, bornées, et égales à celles du dessin attendu à un agrandissement entier près (1 à 4), ou réduites
 *   de 1/2 à 1/64 pour un dessin plus grand que les bornes (relance 1).
 * Les pixels eux-mêmes ne sont pas décodés. Fonctions pures : octets en entrée, aucun accès au poste.
 */
import { PosError } from '../contracts/errors';
import { DIAGRAM_PNG_LIMITS } from './model';
// Passage TABLEAU-BLANC TB-7 (CH-287) : la lecture des morceaux (signature, boucle, somme de contrôle, contrôle de fin) est
// l'aide `readPngChunks`, sans recopie. Elle vit dans `whiteboard-image.ts`, qui n'importe rien de ce dossier : le modèle du
// tableau blanc l'emploie aussi, et il ne peut pas charger ce fichier-ci (qui charge `model.ts`) sans cycle de chargement.
import { readPngChunks } from './whiteboard-image';

/** Facteurs d'agrandissement admis entre le dessin du noyau et l'image. */
export const PNG_SCALES = [1, 2, 3, 4] as const;

/** Refus de taille ou de dimensions : marqué, pour que l'écran renvoie au SVG ou au PDF (et seulement dans ce cas). */
const tooLarge = (detail: string) => new PosError('VALIDATION', `Image refusée : ${detail} Rien n’a été écrit.`, { reason: 'png_too_large' });

/** Vérifie les octets d'un PNG et rend ses dimensions ; lève un refus en français sinon. */
export function checkPngBytes(bytes: Uint8Array): { width: number; height: number } {
  if (bytes.byteLength > DIAGRAM_PNG_LIMITS.maxBytes) throw tooLarge(`l’image dépasse ${DIAGRAM_PNG_LIMITS.maxBytes / 1024 / 1024} Mio.`);
  const { width, height } = readPngChunks(bytes);
  if (width < 1 || height < 1 || width > DIAGRAM_PNG_LIMITS.maxSide || height > DIAGRAM_PNG_LIMITS.maxSide) {
    throw tooLarge(`dimensions hors des bornes (${DIAGRAM_PNG_LIMITS.maxSide} points de côté au plus).`);
  }
  return { width, height };
}

/**
 * Réductions admises (1/2 à 1/64) pour un dessin plus grand que les bornes de l'image : un grand schéma s'exporte réduit plutôt
 * que d'être refusé sans issue. Le SVG et le PDF, eux, gardent tout le détail.
 */
export const PNG_MAX_REDUCTION = 64;
/**
 * Surface visée au plus par l'écran (points) : au-delà, un `canvas` de la fenêtre n'est plus dessiné de façon sûre (mémoire).
 * Le service ne la contrôle pas sur l'image reçue (il contrôle le côté, `DIAGRAM_PNG_LIMITS.maxSide`, et l'accord avec le dessin) ;
 * il s'en sert, comme l'écran, pour n'admettre une réduction que si le dessin à sa taille ne tient pas.
 */
export const PNG_MAX_PIXELS = 64 * 1024 * 1024;

/** Dimensions de l'image pour un facteur donné (agrandissement entier, ou réduction 1/d arrondie au point, au moins 1). */
export function pngSize(drawing: { width: number; height: number }, scale: number): { width: number; height: number } {
  return { width: Math.max(1, Math.round(drawing.width * scale)), height: Math.max(1, Math.round(drawing.height * scale)) };
}

const same = (a: { width: number; height: number }, b: { width: number; height: number }) => a.width === b.width && a.height === b.height;

const fits = (size: { width: number; height: number }) => Math.max(size.width, size.height) <= DIAGRAM_PNG_LIMITS.maxSide && size.width * size.height <= PNG_MAX_PIXELS;

/**
 * Vrai si l'image a les dimensions du dessin attendu, à un agrandissement entier (1 à 4) près, ou — **seulement si le dessin à sa
 * taille ne tient pas dans les bornes** (côté et surface, comme l'écran) — à une réduction 1/2 à 1/64 près.
 */
export function pngMatchesDrawing(image: { width: number; height: number }, drawing: { width: number; height: number }): boolean {
  if (PNG_SCALES.some((k) => same(image, pngSize(drawing, k)))) return true;
  if (fits(pngSize(drawing, 1))) return false;
  for (let d = 2; d <= PNG_MAX_REDUCTION; d++) if (same(image, pngSize(drawing, 1 / d))) return true;
  return false;
}

/**
 * Facteur choisi par l'écran : 2 si l'image agrandie garde au plus la moitié de la borne de côté (8 192 points) ; sinon 1 si le
 * dessin tient dans les bornes (côté et surface) ; sinon la plus petite réduction 1/d qui l'y fait tenir ; `null` si aucune ne
 * suffit (l'écran renvoie alors au SVG ou au PDF).
 */
export function pngScaleFor(drawing: { width: number; height: number }): number | null {
  if (Math.max(drawing.width, drawing.height) * 2 <= DIAGRAM_PNG_LIMITS.maxSide / 2 && fits(pngSize(drawing, 2))) return 2;
  if (fits(pngSize(drawing, 1))) return 1;
  for (let d = 2; d <= PNG_MAX_REDUCTION; d++) if (fits(pngSize(drawing, 1 / d))) return 1 / d;
  return null;
}
