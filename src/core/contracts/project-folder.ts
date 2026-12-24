/**
 * CONTRAT PARTAGÉ — dossier propre à un projet (D-485, étude « Espace de travail et projets », forme 1, lot 1).
 * Format de la fiche d'identité : `docs/formats/FICHE_DOSSIER_PROJET.md`.
 *
 * Un projet est rangé dans l'Espace de travail, ou bien dans un dossier choisi par la personne. La base reste dans l'Espace de
 * travail ; le dossier porte la documentation, lisible sans Project OS par toute personne qui y a accès. Le chemin du dossier ne
 * vaut que sur ce poste : il n'est ni dans la fiche, ni dans le fichier d'un projet, ni au Journal.
 *
 * Le dossier choisi peut déjà contenir des fichiers de l'entreprise. L'application n'écrit que la fiche et dans les quatre
 * sous-dossiers ci-dessous ; elle ne remplace, ne déplace et n'efface jamais un fichier qu'elle n'a pas posé.
 */
import { z } from 'zod';
import { UUID_PATTERN } from '../domain/ids';

/** Nom de la fiche d'identité, à la racine du dossier du projet. */
export const PROJECT_FOLDER_MARKER = 'projet-project-os.json';
export const PROJECT_FOLDER_FORMAT = 'project-os/project-folder';
/** Fiche d'un dossier qui ne sert qu'à un Espace de travail ; celle d'un dossier tenu à plusieurs (D-538) nomme en plus l'équipe. */
export const PROJECT_FOLDER_VERSION_ALONE = 1;
/** Dernière forme connue. */
export const PROJECT_FOLDER_VERSION = 2;
/** Taille au-delà de laquelle une fiche n'est pas lue. */
export const PROJECT_FOLDER_MARKER_MAX_BYTES = 16 * 1024;

/**
 * Sous-dossiers du dossier d'un projet : les trois premiers pour les personnes, le dernier pour l'application. `app` est réservé
 * aux anciennes versions et à la copie complète du projet, chiffrées (chantiers suivants) ; pour l'instant, seuls des fichiers
 * d'essai d'écriture et des fichiers provisoires y passent, retirés aussitôt.
 */
export const PROJECT_FOLDER_DIRS = {
  documents: 'Documents',
  minutes: 'Comptes rendus',
  attachments: 'Pièces jointes',
  app: '.project-os',
} as const;
export type ProjectFolderDir = keyof typeof PROJECT_FOLDER_DIRS;

const uuid = z.string().regex(UUID_PATTERN);

/** Fiche d'identité : en clair, sans nom de compte ni d'ordinateur, sans chemin. */
const markerFields = {
  format: z.literal(PROJECT_FOLDER_FORMAT),
  /** Identifiant propre au dossier ; il change quand un autre Espace de travail reprend le dossier. */
  folderId: uuid,
  projectId: uuid,
  /** Nom du projet au jour où la fiche a été écrite : pour la personne qui lit la fiche, jamais comparé. */
  projectName: z.string().min(1).max(500),
  /** Espace de travail auquel le dossier est rattaché ; dans un dossier tenu à plusieurs, celui qui y dépose la copie chiffrée du projet. */
  workspaceId: uuid,
  createdAt: z.iso.datetime(),
};
export const projectFolderMarkerSchema = z.discriminatedUnion('formatVersion', [
  z.strictObject({ ...markerFields, formatVersion: z.literal(PROJECT_FOLDER_VERSION_ALONE) }),
  /** `teamId` : tout ordinateur de cette équipe où le projet est partagé se sert du dossier. */
  z.strictObject({ ...markerFields, formatVersion: z.literal(PROJECT_FOLDER_VERSION), teamId: uuid }),
]);
export type ProjectFolderMarker = z.infer<typeof projectFolderMarkerSchema>;

/** Fiche lue : valable, écrite par une version plus récente (jamais modifiée), ou illisible. */
export type MarkerReading = { kind: 'ok'; marker: ProjectFolderMarker } | { kind: 'newer' } | { kind: 'damaged' };

export function parseProjectFolderMarker(text: string): MarkerReading {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { kind: 'damaged' };
  }
  const head = raw as { format?: unknown; formatVersion?: unknown } | null;
  if (head !== null && typeof head === 'object' && head.format === PROJECT_FOLDER_FORMAT && Number.isInteger(head.formatVersion) && (head.formatVersion as number) > PROJECT_FOLDER_VERSION) {
    return { kind: 'newer' };
  }
  const parsed = projectFolderMarkerSchema.safeParse(raw);
  return parsed.success ? { kind: 'ok', marker: parsed.data } : { kind: 'damaged' };
}

/** Équipe qui tient ce dossier à plusieurs ; `null` : il ne sert qu'à un Espace de travail. */
export const markerTeam = (marker: ProjectFolderMarker): string | null => (marker.formatVersion === PROJECT_FOLDER_VERSION ? marker.teamId : null);

export const serializeProjectFolderMarker = (marker: ProjectFolderMarker): string => `${JSON.stringify(projectFolderMarkerSchema.parse(marker), null, 2)}\n`;

/** Où en est un projet : un seul état à la fois. */
export const PROJECT_FOLDER_STATUSES = ['workspace', 'reachable', 'toConfirm', 'readOnly', 'unreachable', 'missing', 'otherProject'] as const;
export type ProjectFolderStatus = (typeof PROJECT_FOLDER_STATUSES)[number];

export const PROJECT_FOLDER_STATUS_LABELS: Readonly<Record<ProjectFolderStatus, string>> = {
  workspace: 'Rangé dans l’Espace de travail',
  reachable: 'Dossier joignable',
  toConfirm: 'Dossier à confirmer',
  readOnly: 'Dossier en lecture seule',
  unreachable: 'Dossier injoignable',
  missing: 'Dossier introuvable',
  otherProject: 'Dossier d’un autre projet',
};

/** Raison précise de chaque état autre que « rangé dans l'Espace de travail » et « joignable », avec ce que la personne peut faire. */
export const PROJECT_FOLDER_CAUSES = {
  /** Écrit dans la base, mais jamais choisi ni accepté sur ce poste : il n'est pas contacté. */
  otherStation: { status: 'toConfirm', message: 'Ce dossier a été choisi sur un autre ordinateur. Si vous le reconnaissez, choisissez « Utiliser ce dossier ». Project OS ne l’a pas contacté.' },
  noWrite: { status: 'readOnly', message: 'Vous pouvez lire ce dossier, mais pas y écrire. Demandez le droit d’écrire à la personne qui gère ce dossier.' },
  full: { status: 'readOnly', message: 'Le disque de ce dossier est plein. Libérez de la place, puis réessayez.' },
  notAFolder: { status: 'readOnly', message: 'Dans ce dossier, « .project-os » est un fichier ou un lien. Renommez-le, puis réessayez.' },
  location: { status: 'unreachable', message: 'Le lecteur ou le serveur de ce dossier est absent. Branchez-le ou rétablissez la connexion, puis réessayez.' },
  noAnswer: { status: 'unreachable', message: 'Le lecteur ou le serveur de ce dossier ne répond pas. Vérifiez la connexion, puis réessayez.' },
  notChecked: { status: 'unreachable', message: 'Ce dossier n’a pas pu être contrôlé à temps : trop de dossiers attendent une réponse. Réessayez dans une minute.' },
  noAccess: { status: 'unreachable', message: 'Votre compte n’a pas accès à ce dossier. Demandez l’accès à la personne qui le gère.' },
  markerNewer: { status: 'unreachable', message: 'Ce dossier vient d’une version plus récente de Project OS. Mettez Project OS à jour pour l’utiliser.' },
  markerDamaged: {
    status: 'unreachable',
    message: `La fiche « ${PROJECT_FOLDER_MARKER} » de ce dossier est illisible. Renommez-la, puis choisissez « Remettre la fiche ».`,
  },
  linkedDir: {
    status: 'unreachable',
    message: 'Dans ce dossier, un lien ou un fichier occupe la place de « Documents », « Comptes rendus » ou « Pièces jointes ». Remettez un dossier ordinaire, puis réessayez.',
  },
  gone: { status: 'missing', message: 'L’emplacement répond, mais le dossier n’y est plus. S’il a été déplacé ou renommé, choisissez « Retrouver le dossier… ».' },
  noMarker: {
    status: 'missing',
    message: `Ce dossier n’a plus sa fiche « ${PROJECT_FOLDER_MARKER} ». Si c’est le bon dossier, choisissez « Remettre la fiche ». Sinon, choisissez « Retrouver le dossier… ».`,
  },
  otherProject: { status: 'otherProject', message: 'Ce dossier est maintenant celui d’un autre projet. Choisissez « Retrouver le dossier… » pour montrer le bon.' },
  otherFolder: {
    status: 'otherProject',
    message: 'Ce dossier a été repris par un autre Espace de travail, ou remplacé. Choisissez « Retrouver le dossier… » pour montrer le bon.',
  },
  notShared: {
    status: 'otherProject',
    message: 'Ce projet n’est plus partagé avec vous : son dossier ne sert plus ici. Choisissez « Reprendre sans le dossier… » pour garder vos documents.',
  },
} as const satisfies Readonly<Record<string, { status: Exclude<ProjectFolderStatus, 'workspace' | 'reachable'>; message: string }>>;
export type ProjectFolderCause = keyof typeof PROJECT_FOLDER_CAUSES;

export interface ProjectFolderState {
  projectId: string;
  status: ProjectFolderStatus;
  /** Raison d'un état qui demande un geste ; `null` pour un projet rangé dans l'Espace de travail ou un dossier joignable. */
  cause: ProjectFolderCause | null;
  /** Phrase à montrer, prête ; `null` quand tout va bien. */
  message: string | null;
  /** Dossier du projet sur ce poste ; `null` : le projet est rangé dans l'Espace de travail. */
  folder: string | null;
  /** Date du choix du dossier. */
  chosenAt: string | null;
  /** Dernière fois que la personne a montré où était le dossier (« Retrouver le dossier… »). */
  locatedAt: string | null;
  /** Déplacement commencé et pas fini. */
  move: ProjectFolderMove | null;
  /** Ce projet avait son dossier quand la sauvegarde restaurée a été faite. */
  former: ProjectFolderFormer | null;
  /** Dernière sauvegarde de l'Espace de travail ; `taken` faux : les fichiers de ce dossier n'y sont pas. */
  lastBackup: { at: string; taken: boolean } | null;
  /** Des fichiers d'éléments effacés attendent encore d'être retirés du dossier (dossier absent, fichier ouvert). */
  removalsPending: boolean;
  /** Comptes rendus validés pas encore écrits dans le dossier (absent, ou en lecture seule). */
  minutesWaiting: number;
  /** Le projet est partagé avec une équipe : son dossier se tient à plusieurs. */
  shared: boolean;
  /** La fiche du dossier nomme une équipe, même si le partage s'est arrêté depuis : ramener le projet n'y retire rien. */
  teamFolder: boolean;
  /** Cet ordinateur dépose la copie chiffrée du projet dans le dossier ; faux dans un dossier tenu par un collègue. */
  keeper: boolean;
}

/** Déplacement en cours. `copying` : rien n'a basculé, il se reprend ou s'annule. `switched` : il reste d'anciens fichiers à ranger. */
export interface ProjectFolderMove {
  direction: 'out' | 'back';
  step: 'copying' | 'switched';
  folder: string;
  /** Dossier jamais accepté sur ce poste : « Utiliser ce dossier » avant de reprendre. */
  toConfirm: boolean;
  /** Un geste y travaille en ce moment. */
  running: boolean;
  /** Fichiers déjà copiés et contrôlés, sur le nombre prévu. */
  done: number;
  total: number;
}

export interface ProjectFolderFormer {
  folderName: string;
  /** Les fichiers du dossier étaient dans la sauvegarde. */
  taken: boolean;
  savedAt: string;
  /** Documents dont la copie de travail n'est pas dans l'Espace de travail restauré. */
  absent: string[];
}

/** Fichier suivi qui demande un geste. */
export interface ProjectFolderFileIssue {
  of: 'document' | 'attachment';
  /** Identifiant du document ou de la pièce jointe. */
  fileId: string;
  label: string;
  fileName: string;
  /**
   * `missing` : renommé, déplacé ou effacé hors de Project OS. `twoContents` : le dossier et la sauvegarde restaurée ne disaient pas la
   * même chose ; le dossier a été gardé, `other` dit où est l'autre contenu.
   */
  kind: 'missing' | 'twoContents';
  other: string | null;
}

/** Ce qu'une sauvegarde a pris d'un dossier de projet, ou pourquoi elle ne l'a pas pris. */
export interface ProjectFolderBackupReport {
  projectId: string;
  name: string;
  taken: boolean;
  /** Raison, prête à montrer ; `null` : tout est pris. */
  message: string | null;
  /** Fichiers suivis introuvables dans un dossier joignable. */
  missing: string[];
}

/** Fin d'un effacement définitif : ce qui reste dans un dossier de projet. */
export interface ProjectFolderRemovalReport {
  projectId: string;
  folder: string;
  /** `null` : tout ce que l'application avait posé est retiré ; sinon pourquoi ce n'est pas fait (repris à la prochaine ouverture). */
  message: string | null;
  /** Fichiers et dossiers de la personne, laissés en place. */
  others: number;
}

/** Pourquoi un dossier est refusé (`details.reason` du refus, `VALIDATION` ou `CONFLICT`). */
export const PROJECT_FOLDER_REFUSALS = [
  'notAbsolute',
  'notReachable',
  'insideWorkspace',
  'containsWorkspace',
  'documentsFolder',
  'overlapsProject',
  'subfolder',
  'otherProject',
  'ownFolder',
  'alreadyChosen',
  'markerNewer',
  'markerDamaged',
  'noMarker',
  'otherFolder',
  'otherWorkspace',
  'markerPresent',
  'tooLong',
  'moveStarted',
  'documentOpen',
  'fileMissing',
  'fileNotInFolder',
  'changing',
  'colleagueFolder',
  'unsavedFiles',
] as const;
export type ProjectFolderRefusal = (typeof PROJECT_FOLDER_REFUSALS)[number];

/** Dossier acceptable pour un projet, et ce que la personne doit savoir avant de le choisir. Rien n'a été écrit. */
export interface ProjectFolderCheck {
  folder: string;
  /** Dossier d'un serveur : signalé, jamais refusé. */
  network: boolean;
  /** Dossier synchronisé par un service en ligne (nom du service) : signalé, jamais refusé. */
  syncedBy: string | null;
  /** Le dossier contient déjà des fichiers ou des dossiers : ils ne seront ni remplacés ni effacés. */
  notEmpty: boolean;
  /** Sous-dossiers déjà présents sous un nom que l'application emploie : elle y ajoutera ses fichiers à côté des autres. */
  existingDirs: ProjectFolderDir[];
}
