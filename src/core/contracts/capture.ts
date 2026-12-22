/**
 * CONTRAT PARTAGÉ : noms de paramètres qui désignent un chemin du poste ou un secret, et références de fichier.
 * Le nom du fichier vient de la synchronisation entre postes, retirée (D-428) : plus rien n'est capté ni rejoué.
 */
import { z } from 'zod';
import { isPortableSegment } from '../domain/archive-paths';

/**
 * Règle de nommage des **chemins du poste** dans tout contrat : `path`, `paths`, `directory`, `destination` ou un nom
 * terminé par `Path`. Chaque méthode qui en porte un est déclarée dans `path-access.ts` (vérifié par un essai).
 */
export const LOCAL_PATH_PARAM = /^(path|paths|directory|destination)$|Path$/;

/**
 * Règle de nommage des **secrets** dans tout contrat : `secret`, `token`, `password`, `passphrase`, `apiKey` ou un nom
 * terminé par `Secret`, `Token`, `Password`, `Passphrase`. Jamais journalisé ; toujours au premier niveau.
 */
export const SECRET_PARAM = /^(secret|token|password|passphrase|apiKey)$|(Secret|Token|Password|Passphrase)$/;

/* ------------------------------------------------------------------ Fichiers désignés par leur empreinte */

/** Empreinte SHA-256 en hexadécimal minuscule (64 caractères) : clé d'un contenu du magasin de l'espace. */
export const SHA256_HEX = /^[0-9a-f]{64}$/;

/**
 * Caractères refusés dans le nom d'une référence (K14L-6) : séparateurs de chemin, caractères interdits sous Windows
 * (`<>:"|?*`, dont `:` des flux NTFS), caractères de contrôle, et caractères de sens d'écriture qui maquillent un nom
 * (U+202A à U+202E, U+2066 à U+2069, ainsi que U+200E, U+200F et U+061C).
 */
const UNSAFE_FILE_NAME = /[<>:"/\\|?*\u0000-\u001f\u007f\u200b-\u200f\u061c\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]/;

/**
 * Caractères invisibles d'un nom affiché : contrôle et sens d'écriture (`UNSAFE_FILE_NAME`, sauf les caractères visibles
 * `<>:"/\\|?*`), et points de code ignorables (Unicode `Default_Ignorable_Code_Point` : U+00AD, U+034F, U+180E, U+200C,
 * U+200D, U+2060 à U+206F, étiquettes U+E0000 à U+E0FFF…), invisibles et ignorés par certains systèmes de fichiers (revue
 * MC48-K-4). Les jointures U+200C et U+200D restent refusées, emoji composés compris (choix réversible de la
 * coordination, revue MC49-C-11).
 */
const INVISIBLE_IN_NAME = /[\u0000-\u001f\u007f\u061c\u2028\u2029\u202a-\u202e]|\p{Default_Ignorable_Code_Point}/u;
/** Moitié isolée d'une paire UTF-16 : seule, elle n'est pas un caractère (revue MC50-CO-1). */
const LONE_SURROGATE = /^[\uD800-\uDFFF]$/;
/** Sélecteur de variante (propriété Unicode `Variation_Selector` : U+180B à U+180D, U+180F, U+FE00 à U+FE0F, U+E0100 à U+E01EF). */
const VARIATION_SELECTOR = /^\p{Variation_Selector}$/u;
/** Caractère qu'un sélecteur de variante peut suivre : pictogramme (emoji), idéogramme ou lettre mongole (revue MC49-C-3). */
const VARIATION_BASE = /^(?:\p{Extended_Pictographic}|\p{Ideographic}|(?=\p{L})\p{Script=Mongolian})$/u;

/**
 * `name` sans ses caractères invisibles : un sélecteur de variante n'est gardé que juste après un pictogramme, un
 * idéogramme ou une lettre mongole, un seul à la fois. Seule source de cette règle ; les caractères visibles interdits
 * sous Windows ne sont pas retirés ici.
 */
export function withoutInvisibleChars(name: string): string {
  let out = '';
  let previous: string | undefined;
  for (const c of name) {
    if (VARIATION_SELECTOR.test(c)) {
      if (previous !== undefined && VARIATION_BASE.test(previous)) out += c;
      previous = undefined;
      continue;
    }
    if (INVISIBLE_IN_NAME.test(c) || LONE_SURROGATE.test(c)) continue;
    out += c;
    previous = c;
  }
  return out;
}

/**
 * Vrai si `name` est un nom affiché acceptable : ni espace de bord, ni caractère de `UNSAFE_FILE_NAME`, ni caractère
 * invisible, et portable sous Windows, macOS et Linux (`isPortableSegment`). Même ainsi, `fileName` n'est **jamais** un
 * segment de chemin. Règle figée : les fichiers de projet déjà écrits doivent rester lisibles.
 */
export function isSafeFileRefName(name: string): boolean {
  return (
    name.trim() === name &&
    !UNSAFE_FILE_NAME.test(name) &&
    withoutInvisibleChars(name) === name &&
    isPortableSegment(name)
  );
}

/**
 * Référence d'un fichier déjà rangé dans le magasin de l'espace (`ModuleContext.files.stage`) : **jamais un chemin
 * local**. Le module choisit lui-même où il range le fichier (`materialize`).
 */
export interface FileRef {
  /** Empreinte SHA-256 du contenu (`SHA256_HEX`). */
  sha256: string;
  size: number;
  /** Nom affiché (`isSafeFileRefName`), 1 à 255 caractères ; jamais un segment de chemin. */
  fileName: string;
  /** Type annoncé (`type/sous-type`), facultatif, jamais une preuve du format. */
  mediaType?: string;
}

/** Schéma d'une référence de fichier, à employer tel quel par tout contrat qui en porte une. */
export const fileRefSchema = z.strictObject({
  sha256: z.string().regex(SHA256_HEX, 'Empreinte SHA-256 attendue (64 caractères hexadécimaux minuscules).'),
  size: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  fileName: z
    .string()
    .min(1)
    .max(255)
    .refine(isSafeFileRefName, 'Nom de fichier portable attendu (sans dossier, caractère interdit, point final ni nom réservé).'),
  mediaType: z
    .string()
    .max(255)
    .regex(/^[A-Za-z0-9][\w.+-]*\/[A-Za-z0-9][\w.+-]*$/, 'Type de média attendu (type/sous-type).')
    .optional(),
});
