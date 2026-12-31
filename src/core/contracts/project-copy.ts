/**
 * CONTRAT PARTAGÉ — clé d'un projet et fichiers chiffrés de son dossier (D-485 ; format : `docs/formats/CLE_ET_COPIE_DU_PROJET.md`).
 *
 * Dans `.project-os/`, un dossier de projet porte le fichier de sa clé (`cle-<dossier>.json`, des enveloppes) et des fichiers chiffrés
 * par cette clé. Le premier genre de fichier est la copie complète du projet : le contenu d'un fichier `.posprojet`, signé par le poste.
 */
import { z } from 'zod';
import { UUID_PATTERN } from '../domain/ids';
import type { AbsenceSummary } from '../domain/project-relay';
import type { ProjectFolderCause } from './project-folder';
import { PROJECT_FILE_LIMITS, type ProjectFileLimits } from './project-file';

/* ------------------------------------------------------------------ Fichier de la clé */

export const PROJECT_KEY_FORMAT = 'project-os/project-key';
/**
 * Version 2 (D-619) : même contenu qu'en version 1. Elle dit aux versions 0.9 de Project OS que les copies du dossier ne sont plus pour elles :
 * sans quoi elles proposeraient la dernière qu'elles savent lire, périmée, et prendraient le dossier. La version 1 se lit toujours.
 */
export const PROJECT_KEY_VERSION = 2;
/** Version à laquelle les enveloppes du fichier sont liées. Elle ne change pas avec le fichier : celle du mot de passe ne se refait pas sans lui. */
export const PROJECT_KEY_ENVELOPE_VERSION = 1;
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
 * Anciennes clés au plus dans un fichier plus récent que la base, repris par « Utiliser celui du dossier ». Qui connaît le mot de passe du
 * projet peut y en ajouter de fausses : il reste ainsi de quoi changer la clé, donc de quoi l'écarter.
 */
export const PROJECT_KEY_MAX_TAKEN = PROJECT_KEY_MAX_PREVIOUS - 1;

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
/** Sous-dossier de `.project-os/` où sont les anciennes versions des documents (D-500). */
export const PROJECT_VERSIONS_DIR = 'versions';
export const PROJECT_VERSION_SUFFIX = '.project-os';
/** Nom d'une ancienne version : une empreinte calculée avec la clé du projet, qui ne dit rien sans elle. */
export const isProjectVersionName = (name: string): boolean => /^[0-9a-f]{64}\.project-os$/.test(name);
/** Copies gardées dans le dossier. */
export const PROJECT_COPIES_KEPT = 3;

/* ------------------------------------------------------------------ Dernier compte passé par le dossier */

/** « Tenu par » : un avis en clair, pas une protection. Rien n'empêche un autre compte d'écrire, ni de modifier ce fichier. */
export const PROJECT_HOLDER_FILE = 'dernier-passage.json';

/** Nom que l'application peut avoir donné à un fichier de « .project-os » ; chaque usage le juge ensuite exactement. */
export const mayBeAppFile = (name: string): boolean => name === PROJECT_HOLDER_FILE || parseProjectCopyName(name) !== null || isProjectVersionName(name) || /^cle-(mise-de-cote-)?[0-9a-f-]+\.json$/i.test(name);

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
  noVault: 'Le coffre à mots de passe de cet ordinateur n’est pas utilisable, et la copie en a besoin. Ouvrez « Paramètres », puis « Protection et mots de passe ».',
  key: 'Le fichier qui sert à rouvrir les copies n’est pas le bon.',
  tooBig: 'Ce projet est trop gros pour qu’une copie en soit faite. La dernière copie reste en place.',
  unwritable: 'Une donnée de ce projet empêche d’en faire une copie lisible. La dernière copie reste en place. Exportez le journal technique depuis l’Aide, puis transmettez-le.',
  busy: 'L’Espace de travail changeait pendant la copie. Project OS réessaiera au prochain moment calme.',
  notReadBack: 'La copie écrite dans le dossier ne se relit pas. Elle n’est pas comptée. Vérifiez le disque ou le dossier partagé.',
  asideStays: 'La copie du projet est faite. Mais une copie mise de côté, d’avant une suppression définitive, n’a pas pu quitter le dossier. Project OS réessaiera.',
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
  /**
   * Partage du projet : il a un mot de passe à lui ; `waiting` : le dernier changement (mot de passe, clé, feuille) n'est pas encore dans le
   * dossier ; `dropped` : un renouvellement a retiré son mot de passe, et la personne n'a encore rien choisi.
   */
  sharing: { password: boolean; waiting: boolean; dropped: boolean };
  /** Dernier autre passage dans ce dossier ; `sameAccount` : même compte, autre ordinateur. */
  holder: { account: string; sameAccount: boolean; at: string } | null;
  /** Fichiers de clé et copies laissés par d'anciens rattachements de ce dossier à ce projet. */
  formerFiles: number;
  /**
   * Anciennes versions des documents, chiffrées, à garder aussi dans le dossier ; `left` : pas encore déposées et relues ; `unfit` : illisibles là où elles sont ;
   * `absent` : ni dans l'Espace de travail, ni dans le dossier.
   */
  versions: { total: number; left: number; unfit: number; absent: number };
  /** Une copie se fait en ce moment. */
  running: boolean;
  /**
   * Copies mises de côté qui peuvent encore être reprises. `leaves` : celles du dossier d'aujourd'hui, qu'une suppression définitive y
   * retirera ; `stays` : dossiers que cet Espace de travail ne tient plus, où rien ne les retire.
   */
  aside: { leaves: boolean; stays: string[] };
}

/* ------------------------------------------------------------------ Reprendre un projet depuis son dossier */

/**
 * Ce que la personne donne pour ouvrir un dossier que cet Espace de travail n'ouvre pas seul : l'un ou l'autre, jamais gardé ni écrit nulle
 * part. Paramètres de premier niveau, sous ces noms : c'est ce qui les tient hors de tout journal (`SECRET_PARAM`).
 */
export const folderProofShape = {
  /** Mot de passe du projet. */
  password: z.string().min(1).max(1024).optional(),
  /** Mots de la feuille de secours de l'Espace de travail qui tenait le projet. */
  passphrase: z.string().min(1).max(2048).optional(),
};
export type FolderProof = z.infer<z.ZodObject<typeof folderProofShape>>;

/** Projet d'un dossier montré, d'après sa fiche et ses fichiers en clair : rien n'est encore déchiffré. */
export interface FolderProject {
  folder: string;
  projectId: string;
  projectName: string;
  /** Le dossier est déjà à cet Espace de travail. */
  mine: boolean;
  /** Une reprise de ce dossier a commencé ici et n'est pas finie. */
  begun: boolean;
  /** Dernier compte passé par ce dossier : un avis, que chacun peut changer. */
  holder: { account: string; sameAccount: boolean; at: string } | null;
  /** `erased` : supprimé pour de bon ici, il ne peut pas y revenir. */
  here: 'absent' | 'present' | 'trash' | 'erased';
  /** S'ouvre sans rien demander. */
  opens: boolean;
  /** S'ouvre avec la clé des projets d'avant une restauration, qu'une autre personne a pu garder. */
  opensFromBefore: boolean;
  /** Ce dossier est à cet Espace de travail, qui n'en connaît plus la clé : il est revenu à un état d'avant un changement de clé. */
  keyChanged: boolean;
  /** Preuves possibles. */
  proofs: { password: boolean; recovery: boolean };
  /** La clé du dossier manque ou ne se lit pas : rien ne peut y être repris. */
  keyProblem: string | null;
}

/** Signataire d'une copie que cet Espace de travail ne connaît pas : à reconnaître avant de la lire. */
export interface FolderStranger {
  fingerprint: string;
  short: string;
  /** Nom et date écrits dans la copie. */
  name: string;
  at: string;
}

/** Suite du projet trouvée dans le dossier, relue en entier. Deux suites dont aucune ne contient l'autre sont deux entrées. */
export interface FolderContinuation {
  fileId: string;
  /** Empreinte du contenu montré : la reprise est refusée s'il a changé. */
  bodySha256: string;
  at: string;
  by: string;
  /** `new` : projet inconnu ici. `next` : la suite de ce qui est ici. `split` : les deux ont avancé chacun de leur côté. */
  relation: 'new' | 'next' | 'split';
  /** Suite d'ici, mise de côté lors d'une reprise passée. */
  setAside: boolean;
  /** Ce qu'elle contient et qui n'est pas ici ; `null` pour un projet inconnu ici. */
  brings: AbsenceSummary | null;
  /** `split` : ce qui est ici et qu'elle ne contient pas. */
  lacks: AbsenceSummary | null;
  /** Pourquoi elle ne peut pas être reprise ; vide : elle le peut. */
  problems: string[];
  warnings: string[];
  /** Ce qui ne la suit pas, en phrases. */
  notCarried: string[];
  /** Ce qui restera sur cet ordinateur sans être dans le projet, si elle est choisie. */
  staysHere: string[];
}

export interface FolderOpened {
  project: FolderProject;
  strangers: FolderStranger[];
  continuations: FolderContinuation[];
  /** Copies abîmées, ou signées par une personne que l'on a cessé de reconnaître : laissées de côté. */
  unreadable: number;
  /** Copies faites avec une version plus récente de Project OS : elles sont bonnes, mais cette version ne sait pas les lire. */
  newer: number;
  /** Copies de ce dossier que son fichier de clé n'ouvre pas : il a pu être remplacé par un plus ancien. */
  otherKey: number;
  /** Le dossier contient trop de copies : elles n'ont pas toutes été regardées. */
  more: boolean;
  /** Date du dernier changement d'ici ; `null` : projet absent. */
  hereAt: string | null;
  /** Ce projet a déjà ce dossier ici, et rien n'est à reprendre. */
  settled: boolean;
  /** Le dossier sert à un autre Espace de travail : un motif est demandé, et inscrit au Journal. */
  motiveRequired: boolean;
}

export const folderChoiceSchema = z.discriminatedUnion('kind', [
  /** `split` : la suite d'ici est d'abord gardée dans le dossier, puis remplacée. */
  z.strictObject({ kind: z.literal('copy'), fileId: uuid, bodySha256: z.string().regex(/^[0-9a-f]{64}$/), relation: z.enum(['new', 'next', 'split']) }),
  /** Le projet continue comme il est ici. */
  z.strictObject({
    kind: z.literal('here'),
    /** Signataires inconnus dont les copies ont été montrées, et que la personne laisse de côté sans les lire. */
    without: z.array(z.string().regex(/^[0-9a-f]{64}$/)).max(500).default([]),
  }),
]);
export type FolderChoice = z.infer<typeof folderChoiceSchema>;

export interface FolderTaken {
  projectId: string;
  projectName: string;
  mode: 'created' | 'updated' | 'here';
  /** Documents et pièces jointes introuvables dans le dossier. */
  missing: string[];
  /** Anciennes versions de documents qui ne sont pas dans le dossier : restées sur l'autre ordinateur. */
  versionsLeft: number;
  /** Celles que le dossier contient, et qui seront reprises en arrière-plan. */
  versionsComing: number;
  /** Celles dont on ne sait rien : le sous-dossier n'a pas pu être relevé. */
  versionsUnseen: number;
  /** La suite d'ici a été gardée dans le dossier. */
  keptApart: boolean;
  /** Le rangement des fichiers n'est pas fini : il reprendra. */
  unsettled: string | null;
  notCarried: string[];
  staysHere: string[];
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
  keyCrowded: 'Le fichier de clé de ce dossier contient trop d’anciennes clés. Il n’a pas été repris. Ramenez le projet dans l’Espace de travail, puis rangez-le de nouveau : il aura une clé neuve.',
  keyRefused: 'Le fichier de clé de ce dossier n’est pas celui de cet Espace de travail. Il n’a pas été utilisé.',
} as const;
export type ProjectCopyReason = keyof typeof PROJECT_COPY_PHRASES;

/**
 * Pourquoi le fichier de clé trouvé dans le dossier n'a pas été remplacé.
 * - `ahead` : il vient bien de cet Espace de travail, mais la base ne le connaît pas (elle a été restaurée d'une sauvegarde plus ancienne).
 * - `unknown` : ni sa clé, ni la clé des projets qui le ferme ne sont connues ici ; la base est peut-être revenue à un état d'avant un
 *   renouvellement. Aucune copie n'est faite avant un geste de la personne.
 * - `foreign` : remplacé, ajouté ou modifié hors de l'application.
 */
export const PROJECT_KEY_REFUSALS = {
  ahead: 'La clé de ce dossier est plus récente que cet Espace de travail. Elle n’a pas été remplacée.',
  unknown: 'La clé de ce dossier a changé, et cet Espace de travail ne la connaît pas. Elle n’a pas été remplacée.',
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

/** Projet nommé à l'écran ; le nom vient de la base. */
export interface NamedProject {
  projectId: string;
  projectName: string;
}

/** Clé des projets, d'après la base seule : ce qu'un renouvellement changera, et où en est le dernier. */
export interface ProjectKeysReport {
  /** Projets qui ont leur dossier et leur clé. */
  folders: number;
  /** Projets qui ont un mot de passe : un renouvellement le retire. */
  withPassword: NamedProject[];
  /** Projets qui l'ont perdu ainsi, et dont la personne n'a pas encore choisi la suite. */
  dropped: NamedProject[];
  /** Dernier renouvellement, tant qu'il n'est pas fini partout ; `null` : rien à suivre. */
  renewal: {
    /** Dossiers qui ont leur clé neuve et une copie fermée avec elle, relue. */
    done: number;
    total: number;
    /** Les autres, avec la raison. `needsYou` : le fichier de clé trouvé demande un geste ; sinon, la suite se fait toute seule. */
    left: (NamedProject & { reason: string; needsYou: boolean })[];
    /** Dossiers qu'un autre Espace de travail tient maintenant : leur clé n'a pas pu être changée d'ici. */
    elsewhere: NamedProject[];
  } | null;
}
