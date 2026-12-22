/**
 * Mise à jour de l'application (audit du 2026-12-11, constat SEC-04, US-006 ; décision D-338) — règles pures, sans effet.
 *
 * Une nouvelle version est annoncée par un **avis de version** (`project-os-update.json`) déposé à côté de l'installateur,
 * dans un dossier (réseau, synchronisé, clé USB) ou à une adresse https (par exemple une page de téléchargement GitHub). L'avis
 * est une enveloppe : `payload` est le texte JSON exact qui a été signé (Ed25519) par la clé de publication du propriétaire,
 * `signature` sa signature, `keyId` l'empreinte courte de la clé publique qui doit la vérifier. Aucun serveur n'est hébergé ni
 * appelé sans réglage de la personne : sans source réglée, rien n'est lu.
 *
 * Ce fichier ne vérifie pas la signature (le noyau n'a pas de cryptographie) : `src/main/updates/verify.ts` le fait, puis
 * relit le texte signé par `parseUpdatePayload` ci-dessous. La comparaison des versions et le nom de fichier sûr sont ici.
 */
import { z } from 'zod';

/** Nom de l'avis de version, posé à côté de l'installateur. */
export const UPDATE_MANIFEST_NAME = 'project-os-update.json';
/** Seul format d'avis compris par cette version. */
export const UPDATE_MANIFEST_FORMAT = 1;
/** Produit attendu dans l'avis : un avis d'un autre logiciel signé par erreur avec la même clé est refusé. */
export const UPDATE_PRODUCT = 'project-os';
/** Plateforme de l'installateur annoncé (seul l'installateur Windows 64 bits existe). */
export const UPDATE_PLATFORMS = ['win32-x64'] as const;
export type UpdatePlatform = (typeof UPDATE_PLATFORMS)[number];

/**
 * Éditions de l'installateur (D-334, deux installateurs) : `leger` sans le modèle de transcription, `complet` avec. Un poste
 * se met à jour dans son édition : un poste « complet » garde son modèle livré, un poste « léger » ne télécharge pas 400 Mo
 * de trop. Un avis peut annoncer l'une, l'autre ou les deux.
 */
export const UPDATE_EDITIONS = ['leger', 'complet'] as const;
export type UpdateEdition = (typeof UPDATE_EDITIONS)[number];

/** Taille maximale de l'avis lu (octets) : au-delà, il est refusé sans être analysé. */
export const UPDATE_MANIFEST_MAX_BYTES = 64 * 1024;
/** Taille maximale d'un installateur annoncé (octets). */
export const UPDATE_INSTALLER_MAX_BYTES = 1536 * 1024 * 1024;
/** Longueur maximale des notes de version montrées à la personne. */
export const UPDATE_NOTES_MAX = 4000;

/**
 * Durée de validité d'un avis, en jours (SAP-14, audit du 21/12/2026) : au-delà, un poste le refuse. Sans elle, une source
 * qui resservirait toujours le même vieil avis, pourtant bien signé, cacherait les versions suivantes. L'éditeur renouvelle
 * l'avis de la version courante avant son terme (`npm run update:sign -- --renouveler`).
 */
export const UPDATE_NOTICE_VALID_DAYS = 30;

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Vrai si le jour `day` (AAAA-MM-JJ) est passé à l'heure locale du poste : le jour dit est encore valable, le lendemain non.
 * Une date illisible, ou qui n'existe pas au calendrier, vaut date passée (jamais une validité sans fin par erreur de saisie).
 */
export function dayIsOver(day: string, now: Date): boolean {
  const m = DAY_RE.exec(day);
  if (!m) return true;
  const [year, month, date] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  const last = new Date(year, month, date);
  if (last.getFullYear() !== year || last.getMonth() !== month || last.getDate() !== date) return true;
  // Fin de validité : minuit qui suit le dernier jour, heure locale.
  return now.getTime() >= new Date(year, month, date + 1).getTime();
}

/** Version « X.Y.Z » (nombres seuls, sans suffixe) : la seule forme publiée par ce projet. */
const VERSION_RE = /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/;

/** Vrai si `v` est une version « X.Y.Z » comprise par la comparaison. */
export function isUpdateVersion(v: string): boolean {
  return VERSION_RE.test(v);
}

/** Compare deux versions « X.Y.Z » : négatif si `a` est plus ancienne, 0 si égales, positif si plus récente. */
export function compareVersions(a: string, b: string): number {
  const pa = VERSION_RE.exec(a);
  const pb = VERSION_RE.exec(b);
  if (!pa || !pb) throw new Error(`Version illisible : « ${pa ? b : a} ».`);
  for (let i = 1; i <= 3; i++) {
    const d = Number(pa[i]) - Number(pb[i]);
    if (d !== 0) return d;
  }
  return 0;
}

/**
 * Nom de fichier d'installateur accepté : un nom simple (aucun dossier, aucun « .. », aucun caractère réservé de Windows),
 * terminé par `.exe`. Le fichier est toujours cherché à côté de l'avis : jamais ailleurs.
 */
export function isSafeInstallerName(name: string): boolean {
  if (name.length < 5 || name.length > 200) return false;
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._()+-]*\.exe$/.test(name)) return false;
  // Noms réservés de Windows (CON, NUL, COM1…), quelle que soit l'extension.
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)) return false;
  return !name.includes('..');
}

const sha256Hex = z.string().regex(/^[0-9a-f]{64}$/, 'empreinte sha256 attendue (64 caractères hexadécimaux en minuscules)');

/** Enveloppe de l'avis : texte signé, signature, clé qui doit la vérifier. */
export const updateEnvelopeSchema = z.strictObject({
  format: z.literal(UPDATE_MANIFEST_FORMAT),
  /** Empreinte courte de la clé publique (16 caractères hexadécimaux : début du sha256 de sa forme DER). */
  keyId: z.string().regex(/^[0-9a-f]{16}$/),
  /** Texte JSON exact qui a été signé : relu par `parseUpdatePayload` seulement après vérification de la signature. */
  payload: z.string().min(2).max(UPDATE_MANIFEST_MAX_BYTES),
  /** Signature Ed25519 du texte `payload` (UTF-8), en base64. */
  signature: z.string().regex(/^[A-Za-z0-9+/]{86}==$/, 'signature Ed25519 attendue (64 octets en base64)'),
});
export type UpdateEnvelope = z.infer<typeof updateEnvelopeSchema>;

const installerSchema = z.strictObject({
  file: z.string().refine(isSafeInstallerName, 'nom de fichier d’installateur refusé'),
  size: z.number().int().positive().max(UPDATE_INSTALLER_MAX_BYTES),
  sha256: sha256Hex,
});
export type UpdateInstaller = z.infer<typeof installerSchema>;

/** Contenu signé de l'avis. */
export const updatePayloadSchema = z.strictObject({
  product: z.literal(UPDATE_PRODUCT),
  version: z.string().refine(isUpdateVersion, 'version « X.Y.Z » attendue'),
  /** Date de publication (AAAA-MM-JJ). */
  publishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Dernier jour de validité de l'avis (AAAA-MM-JJ, SAP-14) : signé avec le reste, contrôlé par `verifyUpdateManifest`. */
  expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Nouveautés, en texte simple, montrées telles quelles (jamais interprétées comme du HTML). */
  notes: z.string().max(UPDATE_NOTES_MAX),
  platform: z.enum(UPDATE_PLATFORMS),
  /** Installateur de chaque édition publiée (au moins une). */
  installers: z
    .strictObject({ leger: installerSchema.optional(), complet: installerSchema.optional() })
    .refine((i) => i.leger !== undefined || i.complet !== undefined, 'au moins un installateur attendu'),
});
export type UpdatePayload = z.infer<typeof updatePayloadSchema>;

/** Relit le texte signé (après vérification de la signature) ; lève une erreur lisible si la forme est refusée. */
export function parseUpdatePayload(text: string): UpdatePayload {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('Le contenu signé de l’avis de version n’est pas du JSON lisible.');
  }
  const r = updatePayloadSchema.safeParse(json);
  if (!r.success) throw new Error(`Avis de version refusé : ${r.error.issues.map((i) => `${i.path.join('.') || 'avis'} : ${i.message}`).join(' ; ')}.`);
  return r.data;
}

/** Relit l'enveloppe (avant toute vérification) ; lève une erreur lisible si la forme est refusée. */
export function parseUpdateEnvelope(text: string): UpdateEnvelope {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('L’avis de version n’est pas du JSON lisible.');
  }
  const r = updateEnvelopeSchema.safeParse(json);
  if (!r.success) throw new Error(`Avis de version illisible : ${r.error.issues.map((i) => `${i.path.join('.') || 'avis'} : ${i.message}`).join(' ; ')}.`);
  return r.data;
}

/**
 * Adresse de l'avis à partir de l'adresse réglée : une adresse qui finit par `.json` est l'avis lui-même ; sinon c'est le
 * dossier qui le contient. Seul `https:` est accepté, sans identifiant ni mot de passe dans l'adresse. `null` si refusée.
 */
export function manifestUrlOf(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || !u.hostname) return null;
  u.hash = '';
  if (u.pathname.toLowerCase().endsWith('.json')) return u.toString();
  if (!u.pathname.endsWith('/')) u.pathname += '/';
  u.search = '';
  return new URL(UPDATE_MANIFEST_NAME, u).toString();
}

/** Adresse de l'installateur : le fichier nommé par l'avis, à côté de l'avis (même dossier). `null` si refusée. */
export function installerUrlOf(manifestUrl: string, file: string): string | null {
  if (!isSafeInstallerName(file)) return null;
  const u = new URL(encodeURIComponent(file), manifestUrl);
  u.search = '';
  u.hash = '';
  return u.protocol === 'https:' ? u.toString() : null;
}
