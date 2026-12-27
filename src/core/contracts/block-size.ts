/**
 * Taille d'un encart posé sur une page (D-698) : sa largeur en douzièmes de la page et, si la personne l'a fixée, sa hauteur en crans de
 * 40 points. Sans hauteur, l'encart prend celle de ce qu'il montre.
 */
import { z } from 'zod';

export const BLOCK_COLS = 12;
export const BLOCK_MIN_W = 3;
export const BLOCK_MIN_H = 3;
export const BLOCK_MAX_H = 30;
/** Un cran de hauteur, en points. */
export const BLOCK_STEP = 40;

export const blockSizeSchema = z.strictObject({
  w: z.number().int().min(BLOCK_MIN_W).max(BLOCK_COLS),
  h: z.number().int().min(BLOCK_MIN_H).max(BLOCK_MAX_H).optional(),
});
export type BlockSize = z.infer<typeof blockSizeSchema>;
