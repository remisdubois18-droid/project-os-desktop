/**
 * Dossiers de projet (D-485), vus des autres parties : comparaison de deux dossiers, refus d'un dossier qui recoupe celui d'un projet,
 * et accès aux fichiers rangés dans un tel dossier (`ProjectFolderAccess`, rendu par le module `projectfolder` à l'ouverture).
 * Hors du module `projectfolder` (un module n'en importe pas un autre), comme `station-folder.ts`. Les fonctions de ce fichier ne
 * lisent que du texte et la base : un dossier peut être sur un serveur coupé.
 */
import { extname } from 'node:path';
import type { ProjectFolderBackupReport, ProjectFolderDir, ProjectFolderRemovalReport } from '../../core/contracts/project-folder';
import { PosError } from '../../core/contracts/errors';
import { portableFileName } from '../../core/domain/archive-paths';
import { quoteIdent, type Db } from '../db/sqlite';
import type { ShareRoot } from '../shared/view';
import { relationOf } from '../util/folder-relation';
import { markProjectsKeyDue } from './project-keys';

/** Sous-dossier où vivent des fichiers suivis. */
export type ProjectFilesDir = Exclude<ProjectFolderDir, 'app'>;

/** Place d'un fichier de l'Espace de travail (« files/… ») rangé dans le dossier de son projet. */
export interface ProjectFilePlace {
  projectId: string;
  /** Sous-dossier du dossier du projet qui le contient. */
  root: string;
  path: string;
}

export type FolderBackupReport = ProjectFolderBackupReport;
export interface FolderBackup {
  /** `kept` : empreinte d'un contenu gardé par l'application, égal au fichier du dossier ; sinon `abs`, un fichier du poste. */
  files: ({ rel: string; size: number; mtime: Date } & ({ abs: string; kept?: undefined } | { kept: string }))[];
  projects: FolderBackupReport[];
  /** Faux dès que la base ne décrit plus ces fichiers : une version enregistrée depuis demande un nouveau relevé. */
  current(): boolean;
  /** Retire les copies de travail de la sauvegarde. */
  dispose(): void;
}

/** Suivi d'une sauvegarde qui relève les dossiers de projet : posé par elle, lu pendant le relevé. */
export interface FolderBackupControl {
  signal?: AbortSignal | undefined;
  /** Projet dont le dossier va être lu. */
  onProject?: (name: string) => void;
  /** Crée, ou rend, le dossier privé du poste où recopier les fichiers modifiés ; la sauvegarde le retire, même après un arrêt brutal. */
  workDir(): string;
}
const backupControls = new WeakMap<Db, FolderBackupControl>();
export const attachBackupControl = (db: Db, control: FolderBackupControl): void => void backupControls.set(db, control);
export const backupControlOf = (db: Db): FolderBackupControl | null => backupControls.get(db) ?? null;

export type FolderRemovalReport = ProjectFolderRemovalReport;

/**
 * Fichiers rangés dans les dossiers de projet. Les réponses synchrones ne touchent pas au dossier : elles viennent du dernier contrôle,
 * que `ready` refait avant un geste. Seule exception, `requireWritable`, juste avant une écriture : elle relit la fiche.
 */
export interface ProjectFolderAccess {
  /** `null` : le fichier est dans l'Espace de travail (ou dans le dossier des documents commun). */
  placeOf(rel: string): ProjectFilePlace | null;
  hasFolder(projectId: string): boolean;
  /** Ces éléments vont être effacés pour de bon, dans la transaction de l'appelant : leurs versions sont encore dans la base. */
  versionsLeaving(projectId: string, itemIds: readonly string[]): void;
  /** Ce poste quitte le projet, dans la transaction de l'appelant : il oublie ses dossiers sans rien y retirer, d'autres s'en servent peut-être. */
  forgetProject(projectId: string): void;
  /** Refait le contrôle si le dernier est trop ancien ; `null` : ce projet n'a pas de dossier, rien à attendre. */
  ready(projectId: string): Promise<void> | null;
  /** Pour une page relue souvent : comme `ready`, mais n'attend presque pas un dossier qui ne répondait déjà pas. */
  glance(projectId: string): Promise<void> | null;
  /** Dossier tenu à plusieurs (D-538) ; `keeper` : cet ordinateur y dépose la copie du projet. `null` : dossier tenu seul, ou pas de dossier. */
  together(projectId: string): { keeper: boolean } | null;
  /** Documents du dossier ouverts dans un autre logiciel, ici ou chez un collègue ; `by` : le nom que ce logiciel a écrit. */
  openedIn(projectId: string): Promise<{ documentId: string; by: string | null }[]>;
  /** Un contrôle vient de réussir : une lecture synchrone dans le dossier est permise. */
  fresh(projectId: string): boolean;
  /** Le dossier du projet ne peut pas être lu : le refus à rendre. */
  unreachable(projectId: string): PosError | null;
  /** Dernier contrôle avant une écriture : le dossier est là et c'est toujours le nôtre. */
  requireWritable(projectId: string): void;
  /**
   * Retient, dans la transaction de l'appelant, un nom libre pour un fichier neuf et crée ce fichier, vide : il ne peut plus être pris.
   * Rend son chemin. Si la transaction échoue, l'appelant le retire.
   */
  reserve(projectId: string, rel: string, dir: ProjectFilesDir, wanted: string): string;
  /**
   * Copie une pièce jointe dans le dossier, contrôlée, sous un nom libre. L'appelant appelle `commit` dans sa transaction : le fichier y
   * devient suivi. `undo` retire la copie si cette transaction échoue.
   */
  place(projectId: string, attachment: { rel: string; wanted: string; source: string; sha256: string }): Promise<{ commit(): void; undo(): Promise<void> }>;
  /** Le même contenu est déjà dans le dossier, rangé par un autre ordinateur de l'équipe (D-538) : `commit` le suit sans le recopier. `null` : il n'y est pas. */
  adopt(projectId: string, attachment: { rel: string; wanted: string; sha256: string }): Promise<{ commit(): void; undo(): Promise<void> } | null>;
  /** Remet dans le dossier, sous le nom connu, une pièce jointe qui n'y est plus. */
  replace(rel: string, source: string): Promise<void>;
  /** Dans la transaction de l'appelant : ce fichier n'est plus suivi ; il est retiré du dossier s'il n'a pas été modifié. */
  discard(rel: string, sha256: string): void;
  /** Un compte rendu vient d'être validé : il sera écrit dans le dossier, sans faire attendre la validation. */
  minutesPublished(projectId: string): void;
  /** Fichiers des dossiers de projet pour une sauvegarde ; `null` : aucun projet n'a son dossier. */
  backup(): Promise<FolderBackup> | null;
  backupDone(projects: readonly FolderBackupReport[]): void;
  /** Termine les retraits demandés par un effacement définitif. */
  finishRemovals(): Promise<FolderRemovalReport[]>;
  /** Projet dont le dossier, accepté sur ce poste, contient ce chemin. */
  containing(path: string): { projectId: string; folder: string } | null;
  /** Les mêmes, pour un geste mené sur une vue ; `dead` : muet au dernier contrôle, ou jamais accepté ici. */
  shares(): ShareRoot[];
  /** Dossiers des projets acceptés sur ce poste (ouverture d'un fichier par le système). */
  folders(): string[];
}

/** Un dossier tel que la base le connaît : son identifiant et ses deux chemins (choisi, réel). */
export interface KnownFolder {
  folder_id: string;
  folder: string;
  real_folder: string;
}

/**
 * Dossiers acceptés sur ce poste, gardés dans ses réglages. Les autres ne sont jamais contactés : sous Windows, le seul fait de joindre un
 * serveur inconnu lui donne de quoi chercher le mot de passe du compte.
 */
export interface AcceptedFolders {
  has(folder: KnownFolder): boolean;
  /** Accepte un dossier ; oublie ceux de cet espace dont l'identifiant n'est plus dans `inUse`. */
  accept(folder: KnownFolder, inUse: ReadonlySet<string>): void;
}

const accepted = new WeakMap<Db, AcceptedFolders>();
export const attachAcceptedFolders = (db: Db, folders: AcceptedFolders): void => void accepted.set(db, folders);
/** `null` : base ouverte sans réglages de poste ; aucun dossier n'y est accepté. */
export const acceptedFoldersOf = (db: Db): AcceptedFolders | null => accepted.get(db) ?? null;

/** Compte rendu validé, à écrire dans le dossier de son projet. */
export interface ValidatedMinutes {
  id: string;
  meetingId: string;
  wanted: string;
}
/** Ce que d'autres modules savent de leurs fichiers, posé par eux à l'ouverture (un module n'en importe pas un autre). */
export interface ProjectFolderSources {
  /** Zone de Windows d'un document (D-377). */
  documentZone?: (documentId: string) => number;
  /** Comptes rendus validés d'un projet, dans l'ordre de leur validation. */
  minutes?: (projectId: string) => ValidatedMinutes[];
  minutesContent?: (id: string) => Buffer;
  /** Le même compte rendu tel qu'une version précédente l'écrivait : reconnu, jamais écrit. */
  minutesOlderContent?: (id: string) => Buffer;
  /** Dessin (SVG) d'une version d'un schéma (D-658) ; `null` : ce n'est pas un schéma lisible. */
  drawing?: (documentId: string, versionId: string) => Uint8Array | null;
  /** Dossier tenu à plusieurs : note de quelle version part chaque copie du dossier ; `refresh` : remet aussi à jour celles qu'un collègue a dépassées. */
  followCopies?: (projectId: string, refresh: boolean) => Promise<void>;
}
const sources = new WeakMap<Db, ProjectFolderSources>();
export const attachFolderSources = (db: Db, more: ProjectFolderSources): void => void sources.set(db, { ...sources.get(db), ...more });
export const folderSourcesOf = (db: Db): ProjectFolderSources => sources.get(db) ?? {};

/** Nom lisible d'une pièce jointe ou d'un compte rendu dans le dossier : à quoi il appartient, puis son propre nom. */
export function folderFileName(owner: { ref: string; title: string }, own: string): string {
  // Jamais d'extension coupée : elle pourrait devenir celle d'un programme.
  const long = extname(own).length > 12;
  const ext = long ? '.fichier' : extname(own);
  const name = portableFileName(long ? own.replaceAll('.', '_') : own.slice(0, own.length - ext.length), 'fichier', FOLDER_NAME_MAX - OWNER_NAME_MAX - 3 - ext.length);
  return `${portableFileName(`${owner.ref} ${owner.title}`, 'Projet', OWNER_NAME_MAX)} - ${name}${ext}`;
}
/** 150 signes de dossier, 16 de « Pièces jointes » : le chemin reste sous les 259 signes de Windows, « (12) » compris. */
const FOLDER_NAME_MAX = 86;
const OWNER_NAME_MAX = 44;

/**
 * Avant un appel qui touche des fichiers d'un projet, l'accès à son dossier est contrôlé, borné, hors de la boucle principale. Les services
 * synchrones se fient ensuite à ce contrôle. Un projet rangé dans l'Espace de travail n'attend rien. `projectOf` : projet visé par l'appel.
 * `only` : les seuls appels qui attendent, et comment ; sans lui, tous attendent. Les autres ne touchent pas au dossier.
 */
export function whenFolderReady<H extends object>(current: () => { db: Db; isClosed: boolean } | null, projectOf: (db: Db, params: Record<string, unknown>) => string | undefined, handlers: H, only?: Readonly<Record<string, 'ready' | 'glance'>>): H {
  const wrapped = Object.entries(handlers as Record<string, (p: unknown) => unknown>).map(([method, handler]) => {
    const how = only === undefined ? 'ready' : only[method];
    if (how === undefined) return [method, handler];
    const waited = (p: unknown) => {
      const session = current();
      const folders = session ? projectFoldersOf(session.db) : null;
      const projectId = session && folders ? projectOf(session.db, (p ?? {}) as Record<string, unknown>) : undefined;
      const waiting = projectId === undefined ? null : folders![how](projectId);
      if (waiting === null) return handler(p);
      return waiting.then(() => {
        if (session!.isClosed || current() !== session) throw new PosError('CONFLICT', 'L’Espace de travail a changé pendant la lecture du dossier du projet. Recommencez.');
        return handler(p);
      });
    };
    return [method, waited];
  });
  return Object.fromEntries(wrapped) as H;
}

const accesses = new WeakMap<Db, ProjectFolderAccess>();
export const attachProjectFolders = (db: Db, access: ProjectFolderAccess): void => void accesses.set(db, access);
/** `null` : base sans accès rattaché (sauvegarde relue, base d'essai) : tout y est rangé dans l'Espace de travail. */
export const projectFoldersOf = (db: Db): ProjectFolderAccess | null => accesses.get(db) ?? null;

/** Tables qui ne valent que sur le poste et n'ont pas de sens dans une sauvegarde. */
const STATION_STATE = ['project_folder_move_files', 'project_folder_moves', 'project_folder_removals', 'project_folder_asides', 'project_folders'] as const;

/**
 * Base d'une sauvegarde : chaque projet y est rangé dans l'Espace de travail. Sans cela, la copie et l'original se serviraient du même
 * dossier. Il reste, sans aucun chemin, que le projet avait son dossier et si ses fichiers ont été pris : après une restauration,
 * l'écran nomme ce qui manque et propose « Retrouver le dossier… ».
 */
export function detachProjectFolders(db: Db, projects: readonly FolderBackupReport[], at: string): void {
  const exists = (table: string) => db.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?", table) !== undefined;
  if (!exists('project_folders')) return;
  if (exists('project_folder_traces')) {
    for (const row of db.all<{ project_id: string; folder_id: string; folder: string }>('SELECT project_id, folder_id, folder FROM project_folders')) {
      const name = row.folder.split(/[\\/]/).filter(Boolean).pop() ?? '';
      const taken = projects.some((p) => p.projectId === row.project_id && p.taken);
      db.run('INSERT OR REPLACE INTO project_folder_traces (project_id, folder_id, folder_name, taken, saved_at) VALUES (?, ?, ?, ?, ?)', row.project_id, row.folder_id, name, taken ? 1 : 0, at);
    }
  }
  for (const table of STATION_STATE) if (exists(table)) db.run(`DELETE FROM ${quoteIdent(table)}`);
  // Restaurée après un renouvellement, elle refermerait sinon les dossiers avec une clé qu'une autre personne a pu garder.
  markProjectsKeyDue(db);
}

/** Premier projet dont le dossier recoupe l'un des chemins donnés (texte choisi et chemin réel d'un même dossier) ; `null` sinon. */
export function projectFolderOverlapping(db: Db, paths: readonly string[], exceptProjectId?: string): { projectId: string; name: string } | null {
  const rows = db.all<{ projectId: string; name: string; folder: string; real: string }>(
    'SELECT f.project_id AS projectId, p.name, f.folder, f.real_folder AS real FROM project_folders f JOIN projects p ON p.id = f.project_id',
  );
  const found = rows.find((r) => r.projectId !== exceptProjectId && paths.some((path) => relationOf(path, r.folder) !== 'apart' || relationOf(path, r.real) !== 'apart'));
  return found ? { projectId: found.projectId, name: found.name } : null;
}

/** Refuse un dossier des documents commun (D-33) qui recoupe le dossier d'un projet : les deux y rangeraient leurs fichiers. */
export function refuseProjectFolderOverlap(db: Db, paths: readonly string[]): void {
  const found = projectFolderOverlapping(db, paths);
  if (found) throw new PosError('VALIDATION', `Ce dossier recoupe celui du projet « ${found.name} ». Choisissez un dossier situé ailleurs. Le réglage n’a pas été modifié.`, { overlapsProject: found.projectId });
}
