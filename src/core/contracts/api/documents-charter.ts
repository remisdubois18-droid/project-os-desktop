/**
 * Contrat du module `documents` : charte de l'Espace de travail (D-690) : couleurs, polices, logo, en-tête et pied de page, repris par les
 * nouveaux modèles, les PDF et les diaporamas. Une seule par espace ; en équipe, celle de l'équipe. Réexporté par `documents.ts`.
 */
import { z } from 'zod';
import type { NativePicture } from './documents-native';

/** Écrits dans l'en-tête ou le pied de la charte : chaque document y met les siens. */
export const CHARTER_PROJECT = '‹Nom du projet›';
export const CHARTER_CODE = '‹Code du projet›';
export const CHARTER_DATE = '‹Date du document›';

export const CHARTER_LIMITS = { font: 40, text: 160, logoAlt: 200 } as const;

const color = z.string().regex(/^[0-9A-F]{6}$/, 'Couleur invalide.');
/** Nom d'une police : jamais de signe qui sortirait d'une feuille de style ou d'un fichier Office. */
export const CHARTER_FONT_RE = /^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u;
const font = z.string().trim().min(1, 'Choisissez une police.').max(CHARTER_LIMITS.font, `Un nom de police compte au plus ${CHARTER_LIMITS.font} caractères.`).regex(CHARTER_FONT_RE, 'Ce nom de police contient un signe refusé.');
const line = z.string().max(CHARTER_LIMITS.text, `Un en-tête ou un pied de page compte au plus ${CHARTER_LIMITS.text} caractères par place.`).refine((t) => !/[\n\r\t]/.test(t), 'Un en-tête ou un pied de page tient sur une ligne.').refine((t) => !/\{\{|\}\}/.test(t), 'Un en-tête ou un pied de page ne contient pas de doubles accolades.');
const zone = z.strictObject({ left: line, center: line, right: line });

export const charterSchema = z.strictObject({
  /** Titres, en-têtes de tableau. */
  accent: color,
  /** Sous-titres, traits. */
  second: color,
  titleFont: font,
  textFont: font,
  header: zone,
  footer: zone,
  /** Où se pose le logo dans une page Word ou un PDF. */
  logoIn: z.enum(['header', 'footer']),
  /** Ce que montre le logo, pour qui ne le voit pas. */
  logoAlt: z.string().max(CHARTER_LIMITS.logoAlt),
  /** Ni en-tête ni pied de page sur la première page. */
  skipFirst: z.boolean(),
});
export type Charter = z.infer<typeof charterSchema>;
export type CharterZone = z.infer<typeof zone>;

/** `charter: null` : aucune charte, les documents gardent l'aspect de Project OS. */
export interface CharterRead {
  charter: Charter | null;
  logo: NativePicture | null;
  /** Révision lue, à renvoyer pour enregistrer ; 0 : rien n'a encore été écrit. */
  rev: number;
  updatedAt: string | null;
  updatedBy: string | null;
}
