/**
 * CONTRAT PARTAGÉ — clé d'un projet et fichiers chiffrés de son dossier (D-485 ; format : `docs/formats/CLE_ET_COPIE_DU_PROJET.md`).
 *
 * Dans `.project-os/`, un dossier de projet porte le fichier de sa clé (`cle-<dossier>.json`, des enveloppes) et des fichiers chiffrés
 * par cette clé. Le premier genre de fichier est la copie complète du projet : le contenu d'un fichier `.posprojet`, signé par le poste.
 */
import { z } from 'zod';
import { UUID_PATTERN } from '../domain/ids';
import { PROJECT_FILE_LIMITS, type ProjectFileLimits } from './project-file';

/* ------------------------------------------------------------------ Fichier de la clé */

export const PROJECT_KEY_FORMAT = 'project-os/project-key';
export const PROJECT_KEY_VERSION = 1;
/**
 * Un nom par identifiant de dossier : un autre Espace de travail qui reprend le dossier lui donne un nouvel identifiant, donc un autre
 * fichier. La clé d'avant, seule à ouvrir les copies d'avant, n'est jamais remplacée.
 */
export const projectKeyFileName = (folderId: string): string => `cle-${folderId}.json`;
/** Identifiant de dossier porté par le nom d'un fichier de clé ; `null` : ce n'en est pas un. */
export const folderIdOfKeyFile = (name: string): string | null => {
  const id = /^cle-(.{36})\.json$/.exec(name)?.[1];
  return id !== undefined && UUID_PATTERN.test(id) ? id : null;
};
/** Fichiers de clé laissés par d'anciens rattachements du dossier : au-delà, les suivants ne sont pas lus. */
export const PROJECT_KEY_MAX_FORMER = 32;
/** Au-delà, le fichier de clé n'est pas lu. */
export const PROJECT_KEY_MAX_BYTES = 64 * 1024;
/** Anciennes clés gardées après un renouvellement, pour lire ce qu'elles ont fermé. */
export const PROJECT_KEY_MAX_PREVIOUS = 64;
/**
 * Anciennes clés au plus dans un fichier repris du dossier. Qui connaît le mot de passe du projet peut y en ajouter de fausses : il reste
 * ainsi toujours de quoi changer la clé, donc de quoi l'écarter.
 */
export const PROJECT_KEY_MAX_TAKEN = 32;

/* ------------------------------------------------------------------ Fichier chiffré */

export const PROJECT_SEALED_FORMAT = 'project-os/project-sealed';
export const PROJECT_SEALED_VERSION = 1;
/** Genres de fichiers chiffrés : la copie complète du projet, l'ancienne version d'un document (chantier `magasin-chiffre`). */
export const PROJECT_SEALED_KINDS = ['state', 'version'] as const;
export type ProjectSealedKind = (typeof PROJECT_SEALED_KINDS)[number];
/** Première ligne, saut de ligne compris. */
export const PROJECT_SEALED_HEADER_MAX_BYTES = 4 * 1024;
export const PROJECT_SEALED_CHUNK_BYTES = 1024 * 1024;

const uuid = z.string().regex(UUID_PATTERN);

/** Première ligne d'un fichier chiffré, en clair : aucun nom, titre, compte ni date. Elle est couverte par le chiffrement. */
export const projectSealedHeaderSchema = z.strictObject({
  format: z.literal(PROJECT_SEALED_FORMAT),
  formatVersion: z.literal(PROJECT_SEALED_VERSION),
  kind: z.enum(PROJECT_SEALED_KINDS),
  /** Identifiant propre à ce fichier, tiré au hasard. */
  id: uuid,
  folderId: uuid,
  projectId: uuid,
  keyId: uuid,
  /** Sel de la clé propre à ce fichier : 32 octets en base64. */
  salt: z.string().regex(/^[A-Za-z0-9+/]{43}=$/),
  cipher: z.literal('aes-256-gcm'),
  chunkBytes: z.number().int().min(4 * 1024).max(4 * 1024 * 1024),
  compression: z.enum(['gzip', 'none']),
});
export type ProjectSealedHeader = z.infer<typeof projectSealedHeaderSchema>;

/**
 * Bornes de la copie complète : deux fois celles d'un fichier reçu d'autrui (`PROJECT_FILE_LIMITS`), car elle est écrite et relue par la
 * même personne. Au-delà, rien n'est déposé, la copie d'avant reste et le refus est dit : jamais de copie coupée.
 */
export const PROJECT_COPY_LIMITS: ProjectFileLimits = { ...PROJECT_FILE_LIMITS, fileBytes: 128 * 1024 * 1024, rowsTotal: 500_000, rowsPerTable: 400_000 };

/** Domaine de signature de la copie, propre à son dossier : ni un fichier d'échange, ni la copie d'un autre dossier n'y passe. */
export const projectCopySignatureDomain = (folderId: string): string => `project-os/project-copy-signature/v1\n${folderId}\n`;

/* ------------------------------------------------------------------ Refus */

/** Refus à l'ouverture d'un fichier chiffré ou de la clé : liste fermée, `details.reason`. Rien n'est jamais modifié par une lecture. */
export const PROJECT_COPY_PHRASES = {
  notSealed: 'Ce fichier n’est pas une copie de projet faite par Project OS.',
  tooNew: 'Ce fichier vient d’une version plus récente de Project OS. Mettez Project OS à jour pour l’ouvrir.',
  tooBig: 'Ce fichier dépasse la taille qu’une copie de projet peut avoir. Il n’a pas été ouvert.',
  otherFolder: 'Ce fichier vient du dossier d’un autre projet. Il n’a pas été ouvert.',
  unknownKey: 'Ce fichier a été fermé avec une clé que ce dossier ne connaît pas. Il n’a pas été ouvert.',
  altered: 'Ce fichier est abîmé, ou il a été modifié hors de Project OS. Il n’a pas été ouvert.',
  keyDamaged: 'Le fichier de clé de ce dossier est illisible.',
  keyAltered: 'Le fichier de clé de ce dossier a été modifié hors de Project OS. Il n’a pas été utilisé.',
  keyCrowded: 'Le fichier de clé de ce dossier contient trop d’anciennes clés. Il n’a pas été repris.',
  keyRefused: 'Le fichier de clé de ce dossier n’est pas celui de cet Espace de travail. Il n’a pas été utilisé.',
} as const;
export type ProjectCopyReason = keyof typeof PROJECT_COPY_PHRASES;

/**
 * Pourquoi le fichier de clé trouvé dans le dossier n'a pas été remplacé.
 * - `ahead` : il vient bien de cet Espace de travail, mais la base ne le connaît pas (elle a été restaurée d'une sauvegarde plus ancienne).
 * - `foreign` : remplacé, ajouté ou modifié hors de l'application.
 */
export const PROJECT_KEY_REFUSALS = {
  ahead: 'La clé de ce dossier est plus récente que cet Espace de travail. Elle n’a pas été remplacée.',
  foreign: 'Le fichier de clé de ce dossier a été remplacé hors de Project OS. Il n’a été ni utilisé, ni remplacé.',
  damaged: 'Le fichier de clé de ce dossier est illisible. Il n’a pas été remplacé.',
  tooNew: 'La clé de ce dossier vient d’une version plus récente de Project OS. Mettez Project OS à jour.',
} as const;
export type ProjectKeyRefusal = keyof typeof PROJECT_KEY_REFUSALS;

/** Dossier dont le fichier de clé n'est pas encore celui que l'Espace de travail veut y voir, ou qui n'a pas pu recevoir de clé. Le nom vient de la base, jamais du dossier. */
export interface PendingProjectKey {
  projectId: string;
  projectName: string;
  /** `null` : pas encore posé (dossier absent, ou geste à venir). */
  refusal: ProjectKeyRefusal | null;
}
