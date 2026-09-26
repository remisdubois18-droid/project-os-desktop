/** Briques communes aux contrats d'API des modules. */
import { z } from 'zod';

/** Méthode sans paramètre : accepte `undefined`, `null` ou `{}`. */
export const noParams = z.union([z.undefined(), z.null(), z.strictObject({})]).transform(() => undefined);

export const idSchema = z.string().min(1).max(64);
export const revSchema = z.number().int().positive();

export const fieldValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.array(z.string()),
  z.null(),
]);
export const fieldValuesSchema = z.record(z.string(), fieldValueSchema);

/** Table de schémas de paramètres d'un module : nom de méthode → schéma zod. */
export type ParamSchemas = Record<string, z.ZodType>;

/**
 * Construit le type d'API d'un module à partir de ses schémas de paramètres et de ses types
 * de résultat. `params` est le type *envoyé* par l'appelant (avant valeurs par défaut).
 */
export type ModuleApi<P extends ParamSchemas, R extends { [K in keyof P]: unknown }> = {
  [M in keyof P & keyof R]: { params: z.input<P[M]>; parsed: z.output<P[M]>; result: R[M] };
};
