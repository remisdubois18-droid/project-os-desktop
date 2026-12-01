/**
 * Entrée d'une image dans un tableau blanc (chantier TABLEAU-BLANC, étape TB-7) : collage ou dépôt d'**un seul** fichier.
 *
 * Chemin unique, dans cet ordre :
 * 1. octets lus du fichier ; le nom et le type annoncés ne servent à rien ;
 * 2. contrôle « à l'entrée » du noyau (`inspectWhiteboardImage`) : type jugé par les octets, taille et dimensions de
 *    l'en-tête **avant** tout décodage ;
 * 3. décodage par le moteur de la fenêtre (`createImageBitmap`, orientation appliquée), bornes rejouées sur l'image
 *    décodée, dessin sur un `canvas` à ses dimensions, ré-encodage (PNG reste PNG ; JPEG reste JPEG, qualité fixe), image
 *    décodée libérée ; le profil de couleur que le moteur écrit dans un JPEG (segment `APP2` « ICC_PROFILE », mesuré sur
 *    le produit construit) est retiré par le noyau (`stripJpegColorProfile`) : rien d'autre n'est retiré ni admis ;
 * 4. contrôle « au rangement » du noyau sur le **résultat** : c'est lui qui est rangé, jamais les octets reçus (les
 *    métadonnées — Exif, position, auteur, profil, commentaire — n'y sont plus).
 *
 * Aucune image distante : une adresse, un `text/uri-list` ou un HTML (`<img src>`) n'apportent pas d'octets et ne sont
 * jamais suivis. Le moteur est injectable (les essais sans navigateur en passent un faux). Aucune requête, aucun `blob:`
 * rangé ou affiché : l'écran n'affiche une image que par `whiteboardImageDataUrl` du noyau.
 */
import { inspectWhiteboardImage, stripJpegColorProfile, WHITEBOARD_IMAGE_LIMITS, whiteboardImageBase64, type WhiteboardImageMime } from '../../../core/diagrams';

/** Qualité du ré-encodage JPEG (fixe ; choix réversible, écrit au journal de la fiche). */
export const WHITEBOARD_JPEG_QUALITY = 0.9;

/** Image décodée par le moteur : ses dimensions (orientation appliquée) et sa libération. */
export interface DecodedWhiteboardImage {
  width: number;
  height: number;
  close(): void;
}

/** Moteur d'image : décode des octets déjà contrôlés, puis ré-encode l'image décodée dans le type donné. */
export interface WhiteboardImageEngine {
  decode(bytes: Uint8Array, mime: WhiteboardImageMime): Promise<DecodedWhiteboardImage>;
  encode(image: DecodedWhiteboardImage, mime: WhiteboardImageMime): Promise<Uint8Array>;
}

/** Image prête à ranger : type et dimensions jugés par le noyau sur les octets ré-encodés, base64 canonique. */
export interface PreparedWhiteboardImage {
  mime: WhiteboardImageMime;
  data: string;
  width: number;
  height: number;
}
export type WhiteboardImageInputResult = { ok: true; image: PreparedWhiteboardImage } | { ok: false; problem: string };

/** Ce qui est lu d'un fichier collé ou déposé : ses octets. `name` et `type` existent, et ne sont **jamais** lus. */
export interface WhiteboardImageFile {
  readonly name?: string;
  readonly type?: string;
  readonly size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

const UNREADABLE = 'l’image n’a pas pu être lue par ce poste (fichier abîmé ou format non reconnu).';

/** Moteur de la fenêtre : `createImageBitmap` puis `canvas`. Rien n'est chargé : l'image vient des octets passés. */
export const windowImageEngine: WhiteboardImageEngine = {
  async decode(bytes, mime) {
    const bitmap = await createImageBitmap(new Blob([bytes.slice().buffer], { type: mime }), { imageOrientation: 'from-image' });
    return bitmap;
  },
  async encode(image, mime) {
    const canvas = globalThis.document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error(UNREADABLE);
    context.drawImage(image as ImageBitmap, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, mime === 'image/jpeg' ? WHITEBOARD_JPEG_QUALITY : undefined));
    // Canevas rendu à la mémoire dès que possible.
    canvas.width = 0;
    canvas.height = 0;
    if (!blob) throw new Error(UNREADABLE);
    return new Uint8Array(await blob.arrayBuffer());
  },
};

/** Défaut des dimensions d'une image décodée (bornes du noyau, rejouées), ou `null`. */
function decodedProblem(width: number, height: number): string | null {
  const { maxSide, maxPixels } = WHITEBOARD_IMAGE_LIMITS;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > maxSide || height > maxSide || width * height > maxPixels) return `dimensions hors des bornes (${maxSide} points de côté au plus).`;
  return null;
}

/** Prépare une image depuis ses octets : contrôle à l'entrée, ré-encodage, contrôle au rangement du résultat. */
export async function prepareWhiteboardImage(bytes: Uint8Array, engine: WhiteboardImageEngine = windowImageEngine): Promise<WhiteboardImageInputResult> {
  const entry = inspectWhiteboardImage(bytes, 'input');
  if (!entry.ok) return entry;
  let encoded: Uint8Array;
  let size: { width: number; height: number };
  try {
    const decoded = await engine.decode(bytes, entry.mime);
    try {
      size = { width: decoded.width, height: decoded.height };
      const problem = decodedProblem(size.width, size.height);
      if (problem) return { ok: false, problem };
      encoded = await engine.encode(decoded, entry.mime);
      if (entry.mime === 'image/jpeg') encoded = stripJpegColorProfile(encoded);
    } finally {
      decoded.close();
    }
  } catch {
    return { ok: false, problem: UNREADABLE };
  }
  const stored = inspectWhiteboardImage(encoded, 'stored');
  if (!stored.ok) return { ok: false, problem: `après ré-encodage, ${stored.problem}` };
  if (stored.mime !== entry.mime || stored.width !== size.width || stored.height !== size.height) return { ok: false, problem: UNREADABLE };
  return { ok: true, image: { mime: stored.mime, data: whiteboardImageBase64(encoded), width: stored.width, height: stored.height } };
}

/** Prépare une image depuis un fichier collé ou déposé. La taille est jugée avant la lecture des octets. */
export async function prepareWhiteboardImageFile(file: WhiteboardImageFile, engine: WhiteboardImageEngine = windowImageEngine): Promise<WhiteboardImageInputResult> {
  if (file.size > WHITEBOARD_IMAGE_LIMITS.maxBytes) return { ok: false, problem: `l’image dépasse ${WHITEBOARD_IMAGE_LIMITS.maxBytes / 1024 / 1024} Mio.` };
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return { ok: false, problem: 'le fichier n’a pas pu être lu.' };
  }
  return prepareWhiteboardImage(bytes, engine);
}

/** Ce qui est lu d'un collage ou d'un dépôt (`DataTransfer`) : ses types, ses éléments, ses fichiers. */
export interface WhiteboardTransfer {
  readonly types: ArrayLike<string> | Iterable<string>;
  readonly items?: ArrayLike<{ readonly kind: string }> | null;
  readonly files?: ArrayLike<WhiteboardImageFile> | null;
}

const typesOf = (data: WhiteboardTransfer): string[] => Array.from(data.types as ArrayLike<string>);

/**
 * Vrai si le transfert porte **un seul fichier et rien d'autre** : ni HTML, ni adresse. C'est le seul transfert que
 * l'éditeur des schémas laisse passer vers le tableau blanc, qui juge ensuite les octets. Au survol (`dragover`), les
 * fichiers ne sont pas lisibles : le prédicat juge `items` et `types`.
 */
export function isWhiteboardImageTransfer(data: WhiteboardTransfer | null | undefined): boolean {
  if (!data) return false;
  const types = typesOf(data);
  if (!types.includes('Files') || types.includes('text/html') || types.includes('text/uri-list')) return false;
  const items = data.items ? Array.from(data.items) : null;
  const files = data.files ? data.files.length : 0;
  if (items !== null && items.length > 0) return items.length === 1 && items[0]!.kind === 'file' && files <= 1;
  return files === 1;
}

/** Le fichier d'un transfert admis par `isWhiteboardImageTransfer`, ou `null` (survol : fichier pas encore lisible). */
export function transferFile(data: WhiteboardTransfer): WhiteboardImageFile | null {
  return data.files && data.files.length === 1 ? data.files[0]! : null;
}

/** Texte qui se présente comme une adresse (jamais suivie : une image distante n'est pas chargée). */
const ADDRESS = /^\s*(?:https?|ftp|file|data|blob):/i;

/**
 * Vrai si le transfert n'apporte **pas d'octets** mais une adresse : `text/uri-list`, ou un texte simple qui commence
 * comme une adresse. Un tel collage hors d'un champ de saisie est refusé avec une phrase ; rien n'est chargé.
 */
export function isAddressTransfer(data: WhiteboardTransfer & { getData?(type: string): string }): boolean {
  const types = typesOf(data);
  if (types.includes('Files')) return false;
  if (types.includes('text/uri-list')) return true;
  return types.includes('text/plain') && typeof data.getData === 'function' && ADDRESS.test(data.getData('text/plain'));
}

/** Phrases de refus de l'entrée d'une image ; elles commencent par « Collage refusé : » ou « Dépôt refusé : ». */
export const imageRefusal = (how: 'paste' | 'drop', problem: string): string => `${how === 'paste' ? 'Collage refusé' : 'Dépôt refusé'} : ${problem}`;
export const IMAGE_READ_ONLY = 'ce tableau blanc est en lecture seule.';
export const IMAGE_ADDRESS = 'une adresse d’image n’est jamais suivie. Collez ou déposez le fichier PNG ou JPEG lui-même.';
