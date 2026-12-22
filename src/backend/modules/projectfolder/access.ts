/**
 * Accès des autres parties aux fichiers rangés dans les dossiers de projet (`ProjectFolderAccess`, D-485).
 *
 * Le dernier contrôle de chaque dossier est gardé en mémoire : les services synchrones (documents, sauvegarde) s'y fient sans toucher à
 * un serveur peut-être coupé. `ready` le refait, borné, avant chaque appel. Juste avant une écriture, `requireWritable` relit la fiche :
 * un dossier repris entre-temps par un autre Espace de travail n'est plus jamais écrit.
 *
 * Limite écrite : cette dernière lecture, et l'écriture qui suit, sont synchrones. Un serveur qui se coupe à cet instant précis fait
 * attendre la partie locale jusqu'à ce que le système abandonne.
 */
import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { PROJECT_FOLDER_CAUSES, PROJECT_FOLDER_DIRS, PROJECT_FOLDER_MARKER, PROJECT_FOLDER_MARKER_MAX_BYTES, parseProjectFolderMarker, type MarkerReading, type ProjectFolderCause } from '../../../core/contracts/project-folder';
import { acceptedFoldersOf, type FolderBackup, type FolderBackupReport, type FolderRemovalReport, type KnownFolder, type ProjectFilePlace, type ProjectFilesDir, type ProjectFolderAccess } from '../../workspace/project-folders';
import type { WorkspaceSession } from '../../workspace/session';
import { settledBackup } from './backup';
import { locationOf, type LocationGate } from './location';
import { codeOf, isAbsent } from './marker';
import { freeName, nameKey } from './names';
import { markerCause, probeProjectFolder, type Expected } from './probe';
import { finishRemovals } from './removal';
import { SHARED_FOLDER_RULES } from './shared-folder-rules';

export interface FolderRow {
  project_id: string;
  folder_id: string;
  folder: string;
  real_folder: string;
  chosen_at: string;
  located_at: string | null;
  created_dirs: string;
  last_backup_at: string | null;
  last_backup_taken: number | null;
}

/** Causes qui laissent lire le dossier. */
const READABLE: ReadonlySet<ProjectFolderCause> = new Set(['noWrite', 'full', 'notAFolder']);
export const blocksReading = (cause: ProjectFolderCause | null): cause is ProjectFolderCause => cause !== null && !READABLE.has(cause);

/** Lecture synchrone et bornée de la fiche, juste avant une écriture. Une erreur du disque est rendue telle quelle. */
function readMarkerSync(folder: string): MarkerReading | null {
  let fd: number;
  try {
    fd = openSync(join(folder, PROJECT_FOLDER_MARKER), constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  } catch (e) {
    if (isAbsent(e)) return null;
    if (codeOf(e) === 'ELOOP') return { kind: 'damaged' };
    throw e;
  }
  try {
    if (!fstatSync(fd).isFile()) return { kind: 'damaged' };
    const bytes = Buffer.alloc(PROJECT_FOLDER_MARKER_MAX_BYTES + 1);
    const count = readSync(fd, bytes, 0, bytes.length, 0);
    return count > PROJECT_FOLDER_MARKER_MAX_BYTES ? { kind: 'damaged' } : parseProjectFolderMarker(bytes.toString('utf8', 0, count));
  } finally {
    closeSync(fd);
  }
}

export class FolderAccess implements ProjectFolderAccess {
  /** Dernier contrôle de lecture de chaque projet. */
  private readonly known = new Map<string, { cause: ProjectFolderCause | null; at: number }>();
  /** Dernier essai d'écriture : fait à l'ouverture, avant un geste qui écrit et sur « Réessayer » seulement. */
  private readonly writing = new Map<string, ProjectFolderCause | null>();
  private readonly pending = new Map<string, Promise<ProjectFolderCause | null>>();

  constructor(
    readonly s: WorkspaceSession,
    readonly gate: LocationGate,
  ) {}

  requireOpen(): void {
    if (this.s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', 'L’Espace de travail a été fermé pendant ce geste. Rouvrez-le, puis recommencez.');
  }

  /** Avant chaque écriture hors transaction : l'Espace de travail est ouvert, et n'a pas été repris sur un autre poste. */
  requireOwned(): void {
    this.requireOpen();
    this.s.requireLockOwned();
  }

  /**
   * Écrit dans la base après une attente. Un travail de fond n'entre jamais dans une opération en plusieurs étapes de l'écran : si elle
   * était annulée, la base oublierait ce qui a été fait sur le disque.
   */
  async write(fn: () => void): Promise<void> {
    while (!this.s.isClosed && this.s.inBatch) await new Promise((done) => setTimeout(done, 100));
    this.requireOpen();
    this.s.tx(fn);
  }

  row(projectId: string): FolderRow | null {
    return this.s.db.get<FolderRow>('SELECT * FROM project_folders WHERE project_id = ?', projectId) ?? null;
  }

  rows(): FolderRow[] {
    return this.s.db.all<FolderRow>('SELECT * FROM project_folders ORDER BY project_id');
  }

  expected(row: Pick<FolderRow, 'project_id' | 'folder_id'>): Expected {
    return { projectId: row.project_id, folderId: row.folder_id, workspaceId: this.s.info.id };
  }

  /* ------------------------------------------------------------------ Contrôles */

  accepted(folder: KnownFolder): boolean {
    return acceptedFoldersOf(this.s.db)?.has(folder) ?? false;
  }

  /** La personne vient de montrer ou d'accepter ce dossier sur ce poste. */
  accept(folder: KnownFolder): void {
    const inUse = this.s.db.all<{ id: string }>('SELECT folder_id AS id FROM project_folders UNION SELECT folder_id FROM project_folder_moves UNION SELECT folder_id FROM project_folder_removals');
    acceptedFoldersOf(this.s.db)?.accept(folder, new Set(inUse.map((f) => f.id)));
  }

  /** Seule façon de joindre un dossier écrit dans la base : jamais s'il n'a pas été accepté sur ce poste. */
  contact(target: KnownFolder & Pick<FolderRow, 'project_id'>, write: boolean): Promise<ProjectFolderCause | null> {
    if (!this.accepted(target)) return Promise.resolve('otherStation');
    return probeProjectFolder(this.gate, { folder: target.folder, real: target.real_folder }, this.expected(target), locationOf(this.s.info.directory), write);
  }

  /** Contrôle demandé maintenant. `wanted` : avec l'essai d'écriture ; sinon le dernier essai connu reste valable. */
  async probe(row: FolderRow, wanted: boolean): Promise<ProjectFolderCause | null> {
    // Repris sur un autre poste : l'état se lit encore, sans rien essayer d'écrire.
    const write = wanted && !this.s.lockLost;
    const key = `${row.folder_id}:${row.folder}:${write}`;
    const running = this.pending.get(key);
    if (running) return running;
    const run = this.contact(row, write)
      .then((cause) => {
        const readable = !blocksReading(cause);
        this.known.set(row.project_id, { cause: readable ? null : cause, at: Date.now() });
        if (write && readable) this.writing.set(row.project_id, cause);
        return cause ?? this.writing.get(row.project_id) ?? null;
      })
      .finally(() => this.pending.delete(key));
    this.pending.set(key, run);
    return run;
  }

  /** Le dossier vient de changer (choix, reprise, retour) : l'ancien contrôle ne vaut plus. */
  forget(projectId: string, reachable = false): void {
    this.known.delete(projectId);
    this.writing.delete(projectId);
    if (reachable) this.known.set(projectId, { cause: null, at: Date.now() });
  }

  hasFolder(projectId: string): boolean {
    return this.row(projectId) !== null;
  }

  ready(projectId: string): Promise<void> | null {
    const row = this.row(projectId);
    if (row === null) return null;
    const known = this.known.get(projectId);
    const age = known === undefined ? Infinity : Date.now() - known.at;
    if (age < (known!.cause === null ? SHARED_FOLDER_RULES.reachableForMs : SHARED_FOLDER_RULES.unreachableForMs)) return Promise.resolve();
    return this.probe(row, false).then(() => undefined);
  }

  unreachable(projectId: string): PosError | null {
    const known = this.known.get(projectId);
    const cause = known === undefined ? 'notChecked' : known.cause;
    return cause === null ? null : this.refusal(projectId, cause);
  }

  private refusal(projectId: string, cause: ProjectFolderCause): PosError {
    return new PosError('NOT_FOUND', `${PROJECT_FOLDER_CAUSES[cause].message} Les documents de ce projet sont dans son dossier : rien n’a été ouvert ni écrit ailleurs.`, { projectFolder: true, cause, projectId });
  }

  requireWritable(projectId: string): void {
    const refused = this.unreachable(projectId);
    if (refused) throw refused;
    const row = this.row(projectId);
    if (row === null) return;
    let cause: ProjectFolderCause | null;
    try {
      const reading = readMarkerSync(row.folder);
      cause = reading === null ? 'noMarker' : markerCause(reading, this.expected(row));
      const dirs = [PROJECT_FOLDER_DIRS.documents, PROJECT_FOLDER_DIRS.minutes, PROJECT_FOLDER_DIRS.attachments];
      if (cause === null && dirs.some((dir) => lstatSync(join(row.folder, dir), { throwIfNoEntry: false })?.isDirectory() === false)) cause = 'linkedDir';
    } catch (e) {
      cause = ['EACCES', 'EPERM'].includes(codeOf(e)) ? 'noAccess' : 'location';
    }
    if (cause === null) return;
    this.known.set(projectId, { cause, at: Date.now() });
    throw this.refusal(projectId, cause);
  }

  /* ------------------------------------------------------------------ Fichiers */

  placeOf(rel: string): ProjectFilePlace | null {
    const r = this.s.db.get<{ project_id: string; folder: string; dir: ProjectFilesDir; file_name: string }>(
      'SELECT f.project_id, p.folder, f.dir, f.file_name FROM project_folder_files f JOIN project_folders p ON p.project_id = f.project_id WHERE f.rel = ?',
      rel,
    );
    if (r === undefined) return null;
    const root = join(r.folder, PROJECT_FOLDER_DIRS[r.dir]);
    return { projectId: r.project_id, root, path: join(root, ...r.file_name.split('/')) };
  }

  reserve(projectId: string, rel: string, dir: ProjectFilesDir, wanted: string): string {
    this.requireWritable(projectId);
    const row = this.row(projectId)!;
    const root = join(row.folder, PROJECT_FOLDER_DIRS[dir]);
    // Sous-dossier effacé dans l'Explorateur : recréé, vide. Un lien y a déjà été refusé.
    mkdirSync(root, { recursive: true });
    const taken = new Set([
      ...readdirSync(root).map(nameKey),
      // Un fichier suivi mais absent (renommé dans l'Explorateur) garde son nom : il peut revenir.
      ...this.s.db.all<{ name: string }>('SELECT file_name AS name FROM project_folder_files WHERE project_id = ? AND dir = ?', projectId, dir).map((f) => nameKey(f.name)),
    ]);
    for (;;) {
      const name = freeName(wanted, taken);
      const path = join(root, name);
      try {
        closeSync(openSync(path, 'wx'));
      } catch (e) {
        if (codeOf(e) !== 'EEXIST') throw new PosError('INTERNAL', 'Le fichier n’a pas pu être créé dans le dossier du projet. Vérifiez l’accès au dossier, puis recommencez.', { path, code: codeOf(e) });
        taken.add(nameKey(name));
        continue;
      }
      this.s.db.run('INSERT OR REPLACE INTO project_folder_files (rel, project_id, dir, file_name) VALUES (?, ?, ?, ?)', rel, projectId, dir, name);
      return path;
    }
  }

  folders(): string[] {
    return this.rows().filter((r) => this.accepted(r)).map((r) => r.folder);
  }

  /* ------------------------------------------------------------------ Sauvegarde et effacement */

  backup(): Promise<FolderBackup> | null {
    return this.rows().length === 0 ? null : settledBackup(this);
  }

  /** Dossier, fichiers suivis et versions de chaque projet qui a son dossier, d'après la base seule : change dès que l'un d'eux change. */
  backupMarks(): Map<string, string> {
    return new Map(
      this.rows().map((row) => {
        const files = this.s.db.all('SELECT rel, dir, file_name FROM project_folder_files WHERE project_id = ? ORDER BY rel', row.project_id);
        const versions = this.s.db.all('SELECT v.id FROM document_versions v JOIN document_details d ON d.document_id = v.document_id WHERE d.project_id = ? ORDER BY v.id', row.project_id);
        return [row.project_id, JSON.stringify([row.folder_id, row.folder, files, versions])];
      }),
    );
  }

  backupDone(projects: readonly FolderBackupReport[]): void {
    if (this.s.isClosed || this.s.lockLost) return;
    const now = this.s.now();
    this.s.tx(() => {
      for (const p of projects) this.s.db.run('UPDATE project_folders SET last_backup_at = ?, last_backup_taken = ? WHERE project_id = ?', now, p.taken ? 1 : 0, p.projectId);
    });
  }

  finishRemovals(): Promise<FolderRemovalReport[]> {
    return finishRemovals(this);
  }
}
