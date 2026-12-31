/**
 * Socle des notes prises sur un téléphone (D-1131, D-1560) : une page remplie hors de Project OS rend un fichier. Il vient de l'extérieur, donc
 * bornes, forme stricte et textes propres. Une visite et un journal de chantier lisent les mêmes briques.
 */
import { z } from 'zod';
import { FILES_IN_FIELD_MAX } from './link-fields';
import { isCleanText } from './project-file';

export const FIELD_NOTES_MAX_BYTES = 80 * 1024 * 1024;
/** Photos d'un fichier, toutes places comprises. */
export const FIELD_PHOTOS_MAX = 60;
export const FIELD_PHOTO_MAX_CHARS = 2_000_000;
export const FIELD_TEXT_MAX = 20_000;

/** Contrôles (sauf tabulation et saut de ligne) et marques de sens de lecture : invisibles, ils maquillent un texte. */
const HIDDEN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u061c\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g;
export const noteText = (max: number) => z.string().max(max).refine(isCleanText).transform((t) => t.replace(HIDDEN, ''));
export const noteLine = (max: number) => noteText(max).transform((t) => t.replace(/\s+/g, ' ').trim());
/** Repère tiré au hasard par la page : ses notes, une réserve, une journée, une photo. */
export const noteId = z.string().regex(/^[0-9a-f]{32}$/);
export const noteItemId = z.string().regex(/^[0-9a-f-]{16,64}$/);
export const notePhotos = z.array(z.strictObject({ id: noteId, data: z.string().min(8).max(FIELD_PHOTO_MAX_CHARS).regex(/^[A-Za-z0-9+/]+={0,2}$/) })).max(FILES_IN_FIELD_MAX);
export type NotePhoto = z.infer<typeof notePhotos>[number];

/** `null` : ce n'est pas un fichier de cette sorte. La forme est stricte : une clé inconnue, « __proto__ » compris, est refusée. */
export function readNoteFile<T>(schema: z.ZodType<T>, content: string): T | null {
  try {
    const read = schema.safeParse(JSON.parse(content.charCodeAt(0) === 0xfeff ? content.slice(1) : content));
    return read.success ? read.data : null;
  } catch {
    return null;
  }
}

/** Nom de la pièce jointe : le même à chaque import, donc une photo déjà rangée ne l'est pas deux fois. */
export const fieldPhotoName = (id: string): string => `photo-${id.slice(0, 16)}.jpg`;

/** Empreinte courte d'un texte déjà importé : le Journal ne recopie pas ce que les notes disent. */
export function noteMark(text: string): string {
  let [a, b] = [0xdeadbeef, 0x41c6ce57];
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${(b >>> 0).toString(16).padStart(8, '0')}${(a >>> 0).toString(16).padStart(8, '0')}`;
}
