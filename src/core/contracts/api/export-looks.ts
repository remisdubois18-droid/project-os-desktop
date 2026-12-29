/**
 * Couleurs et totaux d'une liste emportés dans un fichier (D-1168, D-1169). L'écran envoie ses règles déjà jouées : la couleur de chaque élément et
 * ce que chaque couleur veut dire. Seuls ces mots, choisis par la personne, viennent de l'écran ; les valeurs et les totaux sont relus et refaits
 * par le serveur. Un identifiant inconnu est ignoré.
 */
import { z } from 'zod';
import { LABEL_COLORS } from '../../domain/labels';
import { COLOR_RULES_MAX, ListTotalSchema } from '../list-looks';
import { idSchema } from './common';

/** Signes au plus d'une condition dite en mots ; au-delà, l'écran la coupe. */
export const COLOR_WORDS_MAX = 2_000;
/** Éléments colorés au plus : au-dessus de ce qu'un fichier peut contenir. */
const COLOR_IDS_MAX = 200_000;
const color = z.enum(LABEL_COLORS.map((c) => c.key));

export const exportColorsSchema = z.strictObject({
  legend: z.array(z.strictObject({ color, words: z.string().max(COLOR_WORDS_MAX) })).max(COLOR_RULES_MAX),
  ids: z.array(z.strictObject({ color, ids: z.array(idSchema).max(COLOR_IDS_MAX) })).max(LABEL_COLORS.length),
});
export type ExportColors = z.infer<typeof exportColorsSchema>;

/** Calcul choisi par colonne, comme dans l'affichage d'une liste. */
export const exportTotalsSchema = z.record(z.string().min(1).max(200), ListTotalSchema).refine((t) => Object.keys(t).length <= 200, 'Trop de totaux.');
