/**
 * CONTRAT PARTAGÉ — clé d'un projet et fichiers chiffrés de son dossier (D-485 ; format : `docs/formats/CLE_ET_COPIE_DU_PROJET.md`).
 *
 * Dans `.project-os/`, un dossier de projet porte le fichier de sa clé (`cle-<dossier>.json`, des enveloppes) et des fichiers chiffrés
 * par cette clé. Le premier genre de fichier est la copie complète du projet : le contenu d'un fichier `.posprojet`, signé par le poste.
 */
import { z } from 'zod';
import { UUID_PATTERN } from '../domain/ids';
import type { ProjectFolderCause } from './project-folder';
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

/** Fichier de clé que l'application n'a pas reconnu, mis de côté quand la personne remet le bon. */
export const setAsideKeyName = (folderId: string, id: string): string => `cle-mise-de-cote-${folderId}-${id}.json`;
export const isSetAsideKey = (name: string, folderId: string): boolean => {
  const [, folder, id] = /^cle-mise-de-cote-(.{36})-(.{36})\.json$/.exec(name) ?? [];
  return folder === folderId && id !== undefined && UUID_PATTERN.test(id);
};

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

/**
 * Nom d'une copie complète : `copie-<poste>-<identifiant du fichier>.project-os`. Le poste n'y est qu'une empreinte courte, propre au
 * dossier. Seul ce nom exact est lu ou retiré : une copie en double faite par un service en ligne (« … (1) ») n'est jamais touchée.
 */
export const projectCopyFileName = (stationTag: string, fileId: string): string => `copie-${stationTag}-${fileId}.project-os`;
export const parseProjectCopyName = (name: string): { stationTag: string; fileId: string } | null => {
  const [, stationTag, fileId] = /^copie-([0-9a-f]{12})-(.{36})\.project-os$/.exec(name) ?? [];
  return stationTag !== undefined && fileId !== undefined && UUID_PATTERN.test(fileId) ? { stationTag, fileId } : null;
};
/** Copies gardées dans le dossier. */
export const PROJECT_COPIES_KEPT = 3;

/* ------------------------------------------------------------------ Dernier compte passé par le dossier */

/** « Tenu par » : un avis en clair, pas une protection. Rien n'empêche un autre compte d'écrire, ni de modifier ce fichier. */
export const PROJECT_HOLDER_FILE = 'dernier-passage.json';

/** Nom que l'application peut avoir donné à un fichier de « .project-os » ; chaque usage le juge ensuite exactement. */
export const mayBeAppFile = (name: string): boolean => name === PROJECT_HOLDER_FILE || parseProjectCopyName(name) !== null || /^cle-(mise-de-cote-)?[0-9a-f-]+\.json$/i.test(name);

export const PROJECT_HOLDER_FORMAT = 'project-os/project-holder';
export const PROJECT_HOLDER_MAX_BYTES = 4 * 1024;
export const projectHolderSchema = z.strictObject({
  format: z.literal(PROJECT_HOLDER_FORMAT),
  formatVersion: z.literal(1),
  folderId: uuid,
  /** Compte du système (session Windows). Jamais le nom de l'ordinateur (D-471). */
  account: z.string().min(1).max(256),
  /** Même empreinte que dans le nom des copies : distingue deux postes sans en nommer aucun. */
  stationTag: z.string().regex(/^[0-9a-f]{12}$/),
  at: z.iso.datetime(),
});
export type ProjectHolder = z.infer<typeof projectHolderSchema>;

export function parseProjectHolder(bytes: Uint8Array): ProjectHolder | null {
  try {
    const { data } = projectHolderSchema.safeParse(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
    // Le fichier est en clair : un nom fait pour tromper l'écran (retours à la ligne, sens d'écriture) n'est pas montré.
    return data && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(data.account) ? data : null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ État montré à l'écran */

/** Pourquoi la copie attend. Une cause du dossier (`ProjectFolderCause`) a déjà sa phrase ; celles-ci s'y ajoutent. */
export const PROJECT_COPY_WAITS = {
  signature: 'Le coffre à mots de passe de cet ordinateur est fermé, et la copie en a besoin. Choisissez « Mettre à jour la copie maintenant » pour l’ouvrir.',
  noVault: 'Le coffre à mots de passe de cet ordinateur n’est pas utilisable, et la copie en a besoin. Ouvrez « Paramètres », puis « Coffre à mots de passe ».',
  key: 'Le fichier qui sert à rouvrir les copies n’est pas le bon.',
  tooBig: 'Ce projet est trop gros pour qu’une copie en soit faite. La dernière copie reste en place.',
  busy: 'L’Espace de travail changeait pendant la copie. Project OS réessaiera au prochain moment calme.',
  notReadBack: 'La copie écrite dans le dossier ne se relit pas. Elle n’est pas comptée. Vérifiez le disque ou le dossier partagé.',
  failed: 'La copie n’a pas pu se faire. Project OS réessaiera.',
} as const;
export type ProjectCopyWait = keyof typeof PROJECT_COPY_WAITS;

/** Copie trouvée dans le dossier, dont cet Espace de travail ne connaît pas l'état : aucune des deux n'est la suite de l'autre. */
export interface OtherProjectCopy {
  fileId: string;
  /** Date et auteur écrits dans la copie, une fois déchiffrée et sa signature contrôlée. */
  at: string;
  by: string;
}

export interface ProjectCopyState {
  projectId: string;
  /**
   * `none` : ce projet n'a pas de dossier. `never` : aucune copie encore. `behind` : des changements ne sont pas encore copiés.
   * `waiting` : un essai a échoué, `waiting` dit pourquoi.
   */
  status: 'none' | 'never' | 'upToDate' | 'behind' | 'waiting';
  /** Date de la dernière copie **relue et déchiffrée** dans le dossier. */
  copyAt: string | null;
  waiting: { cause: ProjectFolderCause | ProjectCopyWait; message: string; since: string } | null;
  /** Rien n'a pu être copié depuis plusieurs jours alors que le projet a changé. */
  late: boolean;
  /** Copies d'un état du projet que cet Espace de travail ne connaît pas. */
  others: OtherProjectCopy[];
  /** La dernière copie avait disparu du dossier, ou une plus ancienne y avait été remise ; date du constat. */
  lostAt: string | null;
  /** Fichier de clé étranger, abîmé ou plus récent à la place du bon. */
  keyRefusal: ProjectKeyRefusal | null;
  /** Dernier autre passage dans ce dossier ; `sameAccount` : même compte, autre ordinateur. */
  holder: { account: string; sameAccount: boolean; at: string } | null;
  /** Fichiers de clé et copies laissés par d'anciens rattachements de ce dossier à ce projet. */
  formerFiles: number;
  /** Une copie se fait en ce moment. */
  running: boolean;
}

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
