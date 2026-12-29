/** Couleurs et totaux d'une liste : ce que partagent les préférences de la personne (`ui/layout.ts`) et les exports (`api/export-looks.ts`). */
import { z } from 'zod';

/** Couleurs au plus pour un endroit (D-1092). */
export const COLOR_RULES_MAX = 8;
/** Calcul au pied d'une colonne de nombres (D-1093). */
export const ListTotalSchema = z.enum(['sum', 'avg', 'min', 'max']);
export type ListTotal = z.infer<typeof ListTotalSchema>;
