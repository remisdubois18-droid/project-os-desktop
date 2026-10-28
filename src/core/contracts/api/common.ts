/** Briques communes aux contrats d'API des modules. */
import { z } from 'zod';
import { UUID_PATTERN } from '../../domain/ids';

/** Méthode sans paramètre : accepte `undefined`, `null` ou `{}`. */
export const noParams = z.union([z.undefined(), z.null(), z.strictObject({})]).transform(() => undefined);

export const idSchema = z.string().min(1).max(64);
/**
 * Identifiant **imposé par une opération rejouée** et dont un module dérive un chemin de fichier (SEC-REPLAY-IDENTIFIANTS) :
 * la forme d'un identifiant créé par l'application (`newId()`, UUID). `idSchema` ne borne que la longueur ; un membre d'équipe
 * ne doit pas pouvoir faire bâtir à chaque poste un chemin hors du dossier prévu (`../…`, absolu, séparateur, nom réservé).
 * Réservé aux paramètres des méthodes de rejeu : `idSchema` des méthodes d'usage est inchangé.
 */
export const replayIdSchema = z.string().regex(UUID_PATTERN, 'Identifiant invalide (forme d’un identifiant créé par l’application attendue) : rien n’a été appliqué.');
export const revSchema = z.number().int().positive();

/* ------------------------------------------------------------------ Bornes résiduelles (SEC-D-7) ---------- */
/* Toutes calibrées très au-delà de l'usage réel : seule une entrée anormale ou fabriquée est refusée. */

/** Longueur maximale d'une valeur de champ texte : au-delà des descriptions (10 000) déjà bornées. */
export const FIELD_VALUE_TEXT_MAX = 100_000;
/** Nombre maximal d'options d'une valeur de champ liste. */
export const FIELD_VALUE_OPTIONS_MAX = 1000;
/** Nombre maximal de clés de champs dans un jeu de valeurs : une entité n'en porte jamais autant. */
export const FIELD_VALUES_MAX_KEYS = 500;
/** Longueur maximale d'une clé de champ (« module.champ », comme les clés de `sync.resolveConflict`). */
export const FIELD_KEY_MAX = 200;

export const fieldValueSchema = z.union([
  z.string().max(FIELD_VALUE_TEXT_MAX),
  z.number(),
  z.boolean(),
  z.array(z.string().max(FIELD_VALUE_TEXT_MAX)).max(FIELD_VALUE_OPTIONS_MAX),
  z.null(),
]);
export const fieldValuesSchema = z
  .record(z.string().max(FIELD_KEY_MAX), fieldValueSchema)
  .refine((v) => Object.keys(v).length <= FIELD_VALUES_MAX_KEYS, `Trop de champs (${FIELD_VALUES_MAX_KEYS} au plus).`);

/**
 * Taille maximale d'une définition de méthode transmise à l'API (sérialisée JSON, en octets, SEC-D-7) : borne
 * de transport, pas règle métier — une définition volumineuse reste importable et validable (le schéma métier
 * en juge la forme), seule sa conversion en pack a sa borne propre (5 Mo). Calée comme la plus grande entrée
 * d'archive d'extension (`EXTENSION_MAX_ENTRY_BYTES`) : au-delà, aucune définition ne peut de toute façon
 * voyager ; une définition réaliste tient en quelques dizaines de Kio.
 */
export const METHOD_DEFINITION_MAX_BYTES = 10 * 1024 * 1024;

const UTF8 = new TextEncoder();

/**
 * Taille sérialisée JSON d'une valeur, en octets (SEC-D-7) : `null` si non sérialisable (référence circulaire,
 * `BigInt`, fonction seule), `0` pour `undefined` — les deux restent à la charge du schéma métier en aval,
 * inchangés ; la frontière borne seulement ce qui traverse.
 */
export const jsonByteLength = (value: unknown): number | null => {
  if (value === undefined) return 0;
  try {
    const text = JSON.stringify(value);
    return text === undefined ? 0 : UTF8.encode(text).length;
  } catch {
    return null;
  }
};

/**
 * Charge utile « document JSON » transmise comme `unknown` (SEC-D-7) : la forme reste jugée par le schéma métier
 * en aval (`MethodDefinitionSchema`, validation de bloc de module) ; la frontière exige seulement un document
 * sérialisable (un graphe cyclique ne traverse pas le transport et ferait boucler l'analyse) et borné en taille.
 */
export const jsonDocumentSchema = (maxBytes: number) =>
  z.unknown().superRefine((value, ctx) => {
    const size = jsonByteLength(value);
    if (size === null) ctx.addIssue({ code: 'custom', message: 'Document illisible : valeur sérialisable en JSON attendue.' });
    else if (size > maxBytes) ctx.addIssue({ code: 'custom', message: `Document trop grand : plus de ${Math.round(maxBytes / 1024 / 1024)} Mio une fois sérialisé.` });
  });

/** Table de schémas de paramètres d'un module : nom de méthode → schéma zod. */
export type ParamSchemas = Record<string, z.ZodType>;

/**
 * Construit le type d'API d'un module à partir de ses schémas de paramètres et de ses types
 * de résultat. `params` est le type *envoyé* par l'appelant (avant valeurs par défaut).
 */
export type ModuleApi<P extends ParamSchemas, R extends { [K in keyof P]: unknown }> = {
  [M in keyof P & keyof R]: { params: z.input<P[M]>; parsed: z.output<P[M]>; result: R[M] };
};
