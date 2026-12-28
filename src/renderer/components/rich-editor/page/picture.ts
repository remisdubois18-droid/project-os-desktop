/**
 * Image ajoutée à une page (D-608) : fichier choisi, collé ou déposé. Une entrée hostile, comme une image du tableau blanc : le type se
 * juge par les octets, les dimensions se lisent avant tout décodage, et seul le résultat du ré-encodage est gardé (ni position, ni
 * auteur, ni autre métadonnée). Une grande photo est réduite. Aucune adresse n'est jamais suivie.
 */
import type { NativePicture, NativePictureInput, NativePictures } from '../../../../core/contracts/api/documents-native';
import { inspectWhiteboardImage, stripJpegColorProfile, tooHeavyImage, whiteboardImageBase64, whiteboardImageBytes, WHITEBOARD_IMAGE_LIMITS, type WhiteboardImageMime } from '../../../../core/diagrams/whiteboard-image';

/** Ce qui est reçu avant réduction : une photo de téléphone ou d'appareil entre. */
export const PICTURE_BOUNDS = { maxBytes: 20 * 1024 * 1024, maxSide: 12_000, maxPixels: 50_000_000 } as const;
/** Côté le plus long d'une image gardée, puis les essais suivants si elle dépasse encore 1 Mio. */
const SIDES = [2000, 1600, 1200] as const;
/** Largeur du texte d'une page A4 et plus grande hauteur donnée à une image nouvelle, en millimètres. */
export const PAGE_WIDTH = 160;
const FIRST_HEIGHT = 200;
const UNREADABLE = 'elle n’a pas pu être lue par ce poste (fichier abîmé ou format non reconnu).';

export type PictureFile = Pick<File, 'size' | 'arrayBuffer'>;
export interface PreparedPicture {
  picture: NativePicture;
  /** Taille imprimée proposée, en millimètres. */
  width: number;
  height: number;
}
export type PictureResult = ({ ok: true } & PreparedPicture) | { ok: false; problem: string };

/** Moteur d'image de la fenêtre ; les essais sans navigateur en passent un autre. */
export interface PictureEngine {
  decode(bytes: Uint8Array, mime: WhiteboardImageMime): Promise<{ width: number; height: number; close(): void }>;
  encode(image: { width: number; height: number }, width: number, height: number, mime: WhiteboardImageMime): Promise<Uint8Array>;
}
const windowEngine: PictureEngine = {
  decode: (bytes, mime) => createImageBitmap(new Blob([bytes.slice().buffer], { type: mime }), { imageOrientation: 'from-image' }),
  async encode(image, width, height, mime) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error(UNREADABLE);
    if (mime === 'image/jpeg') {
      // Un JPEG n'a pas de transparence : le fond est celui de la page.
      context.fillStyle = 'white';
      context.fillRect(0, 0, width, height);
    }
    context.imageSmoothingQuality = 'high';
    context.drawImage(image as ImageBitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, mime === 'image/jpeg' ? 0.88 : undefined));
    canvas.width = 0;
    canvas.height = 0;
    if (!blob) throw new Error(UNREADABLE);
    return new Uint8Array(await blob.arrayBuffer());
  },
};

const tenth = (n: number): number => Math.max(1, Math.round(n * 10) / 10);
/** Taille imprimée d'une image nouvelle : la sienne à 96 points par pouce, sans dépasser la page. */
export function firstSize(width: number, height: number): { width: number; height: number } {
  const mm = 25.4 / 96;
  const k = Math.min(1, PAGE_WIDTH / (width * mm), FIRST_HEIGHT / (height * mm));
  return { width: tenth(width * mm * k), height: tenth(height * mm * k) };
}
/** Même image à une autre largeur, proportions gardées, dans les bornes du fichier. */
export function sizedTo(b: { width: number; height: number }, width: number): { width: number; height: number } {
  const k = Math.min(width / b.width, 1000 / b.height);
  return { width: tenth(b.width * k), height: tenth(b.height * k) };
}

export async function preparePicture(file: PictureFile, engine: PictureEngine = windowEngine, sides: readonly number[] = SIDES): Promise<PictureResult> {
  if (file.size > PICTURE_BOUNDS.maxBytes) return { ok: false, problem: tooHeavyImage(PICTURE_BOUNDS.maxBytes) };
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const entry = inspectWhiteboardImage(bytes, 'input', PICTURE_BOUNDS);
    if (!entry.ok) return entry;
    const image = await engine.decode(bytes, entry.mime);
    try {
      const { width, height } = image;
      if (width < 1 || height < 1 || width * height > PICTURE_BOUNDS.maxPixels) return { ok: false, problem: UNREADABLE };
      // Une photo enregistrée en PNG reste trop lourde même réduite : elle devient un JPEG.
      const tries = [...(entry.mime === 'image/png' ? [['image/png', sides[0]!] as const] : []), ...sides.map((side) => ['image/jpeg', side] as const)];
      for (const [mime, side] of tries) {
        const k = Math.min(1, side / Math.max(width, height));
        const raw = await engine.encode(image, Math.max(1, Math.round(width * k)), Math.max(1, Math.round(height * k)), mime);
        const kept = mime === 'image/jpeg' ? stripJpegColorProfile(raw) : raw;
        if (kept.byteLength > WHITEBOARD_IMAGE_LIMITS.maxBytes) continue;
        const stored = inspectWhiteboardImage(kept, 'stored');
        if (!stored.ok) return { ok: false, problem: stored.problem };
        return { ok: true, picture: { mime: stored.mime, data: whiteboardImageBase64(kept) }, ...firstSize(width, height) };
      }
      return { ok: false, problem: tooHeavyImage(WHITEBOARD_IMAGE_LIMITS.maxBytes) };
    } finally {
      image.close();
    }
  } catch {
    return { ok: false, problem: UNREADABLE };
  }
}

const NEW = 'new-';
export const newPictureId = (): string => `${NEW}${crypto.randomUUID()}`;
/** Une image déjà lue d'un autre document peut-elle entrer telle quelle dans celui-ci ? */
export function reusable(picture: NativePicture): boolean {
  const read = whiteboardImageBytes(picture.data);
  return read.ok && inspectWhiteboardImage(read.bytes, 'stored').ok;
}
/** Images nouvelles que citent ces blocs : le fichier Word ne les a pas encore. */
export function newPictures(blocks: readonly { kind: string }[], pictures: NativePictures): NativePictureInput[] {
  const cited = new Set((blocks as readonly { kind: string; picture?: string }[]).flatMap((b) => (b.kind === 'image' && b.picture?.startsWith(NEW) ? [b.picture] : [])));
  return [...cited].flatMap((id) => (pictures[id] ? [{ id, data: pictures[id].data }] : []));
}

/** Fichiers d'image d'un collage ou d'un dépôt. Le type annoncé ne sert qu'à écarter ce qui n'en est pas ; les octets jugent ensuite. */
export function pictureFilesOf(event: unknown): File[] {
  const e = event as { clipboardData?: DataTransfer | null; dataTransfer?: DataTransfer | null } | null;
  return [...((e?.clipboardData ?? e?.dataTransfer)?.files ?? [])].filter((f) => f.type.startsWith('image/'));
}
