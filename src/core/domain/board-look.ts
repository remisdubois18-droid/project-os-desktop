/**
 * Présentation d'un tableau Kanban enregistrée dans le projet (D-551, D-552, UC-16) : couleur, consigne et minimum d'une colonne, couverture
 * d'une carte, affichages gardés sous un nom. Bornes et phrases partagées par l'écran et le service. Rien ici ne change l'étape, la date ou
 * l'avancement d'une carte.
 */
import { BOARD_LIMIT_MAX, BOARD_LIMIT_MIN } from './board-limits';
import { foldText, rejectsText } from './text';

export const COLUMN_NOTE_MAX = 300;
export const VIEW_NAME_MAX = 40;
export const VIEWS_PER_BOARD_MAX = 20;
/** Taille d'une image de couverture lue pour l'écran. */
export const COVER_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const COVER_TOO_BIG = 'Cette image dépasse 5 Mo : elle ne peut pas servir de couverture.';

export const COVER_IMAGE_TYPES = ['.png', '.jpg', '.jpeg', '.webp', '.gif'] as const;
export const isCoverImage = (fileName: string): boolean => COVER_IMAGE_TYPES.some((ext) => fileName.toLowerCase().endsWith(ext));

/** Réglages d'une colonne ; une valeur absente est `null` ou vide. */
export interface ColumnLook {
  color: string | null;
  note: string;
  minCards: number | null;
}
export const NO_LOOK: ColumnLook = { color: null, note: '', minCards: null };

export const MIN_PROBLEM = `Le minimum est un nombre entier de ${BOARD_LIMIT_MIN} à ${BOARD_LIMIT_MAX}.`;
export const minOverLimit = (limit: number): string => `Le minimum ne peut pas dépasser la limite de la colonne (${limit}).`;
export const limitUnderMin = (min: number): string => `La limite ne peut pas être sous le minimum de la colonne (${min}).`;
export const NOTE_PROBLEM = 'La consigne contient un caractère invisible ou de contrôle : retapez-la.';

/** Colonne sous son minimum : un signal, jamais un refus. `counted` : cartes non terminées, comme pour la limite. */
export const underMinimum = (counted: number, min: number | null): boolean => min !== null && counted < min;

export type NameCheck = { ok: true; name: string } | { ok: false; message: string };

/** Nom d'un affichage gardé : non vide, 40 signes au plus, différent de ceux du même tableau (sans casse ni accents). */
export function validateViewName(raw: string, others: readonly { name: string }[]): NameCheck {
  const name = raw.trim().replace(/ +/g, ' ');
  if (name === '') return { ok: false, message: 'Donnez un nom à cet affichage.' };
  if (name.length > VIEW_NAME_MAX) return { ok: false, message: `Le nom compte ${VIEW_NAME_MAX} caractères au plus.` };
  if (rejectsText(name)) return { ok: false, message: 'Le nom contient un caractère invisible ou de contrôle : retapez-le.' };
  if (others.some((o) => foldText(o.name) === foldText(name))) return { ok: false, message: `Un affichage s’appelle déjà « ${name} ».` };
  return { ok: true, name };
}

export const columnLookSummary = (column: string): string => `Présentation de la colonne « ${column} » modifiée`;
export const coverSetSummary = (ref: string): string => `Couverture de ${ref} choisie`;
export const coverClearedSummary = (ref: string): string => `Couverture de ${ref} retirée`;
export const viewSavedSummary = (name: string): string => `Affichage « ${name} » enregistré`;
export const viewRemovedSummary = (name: string): string => `Affichage « ${name} » supprimé`;
export const viewDefaultSummary = (name: string | null): string => (name === null ? 'Le tableau s’ouvre avec l’affichage de départ' : `Le tableau s’ouvre avec l’affichage « ${name} »`);
