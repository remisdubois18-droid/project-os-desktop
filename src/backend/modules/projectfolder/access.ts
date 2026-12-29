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
import { closeSync, constants, fstatSync, isMissingFact, lstatSync, mkdirSync, openSync, readdirSync, readSync } from '../../util/fs';
import { basename, dirname, join, relative, sep } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { PROJECT_FOLDER_CAUSES, PROJECT_FOLDER_DIRS, PROJECT_FOLDER_MARKER, PROJECT_FOLDER_MARKER_MAX_BYTES, parseProjectFolderMarker, type MarkerReading, type ProjectFolderCause } from '../../../core/contracts/project-folder';
import { acceptedFoldersOf, type FolderBackup, type FolderBackupReport, type FolderRemovalReport, type KnownFolder, type ProjectFilePlace, type ProjectFilesDir, type ProjectFolderAccess } from '../../workspace/project-folders';
import type { WorkspaceSession } from '../../workspace/session';
import { teamOfProject } from '../../workspace/shared-projects';
import { newId } from '../../../core/domain/ids';
import { relationOf } from '../../util/folder-relation';
import { temporaryFor } from '../../util/temp-files';
import { INTERNET_ZONE } from '../../util/zone-mark';
import { pendingWritesOf, type PendingLine, type PendingWrites, type Settled } from '../../workspace/pending-writes';
import { SET_ASIDE_DIR } from '../../workspace/orphan-files';
import { notePendingFiles, removePendingFiles } from '../trash/pending-files';
import { awayFromQueue, inBackground } from '../../shared/call-place';
import { explainCopy } from '../../shared/files-io';
import { markerCause, type Expected } from '../../shared/folder-probe';
import { unanswered, type GestureOptions, type SharedFolders } from '../../shared/folders';
import type { GestureArgs, GestureName, GestureResult } from '../../shared/gestures';
import { folderIdOf } from '../../shared/inspect';
import { locationOf } from '../../shared/location';
import { codeOf, isAbsent } from '../../shared/marker';
import { SHARED_FOLDER_RULES } from '../../shared/rules';
import type { ShareRoot } from '../../shared/view';
import { settledBackup } from './backup';
import { freeName, isVariant, nameKey } from './names';
import { finishRemovals } from './removal';

/** Ligne du carnet pour la copie d'une pièce jointe. */
export const ATTACHMENT_LINE = 'attachment';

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
  /** 1 : cet ordinateur dépose la copie chiffrée du projet. */
  kept: number;
  /** Équipe que nomme la fiche. */
  team: string | null;
}

/** Sous-dossier d'un fichier que l'application y a posé elle-même, d'après son chemin. */
const dirKind = (path: string): ProjectFilesDir => (basename(dirname(path)) === PROJECT_FOLDER_DIRS.documents ? 'documents' : 'attachments');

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
    readonly shared: SharedFolders,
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

  /** Dossier où cet ordinateur dépose la copie chiffrée du projet : celui d'un collègue n'en fait pas partie (D-538). */
  kept(projectId: string): FolderRow | null {
    const row = this.row(projectId);
    return row?.kept === 1 ? row : null;
  }
  keptRows(): FolderRow[] {
    return this.rows().filter((row) => row.kept === 1);
  }

  /** `alone` : seulement si la fiche nomme cet Espace de travail, et non toute l'équipe. */
  expected(row: Pick<FolderRow, 'project_id' | 'folder_id'>, alone = false): Expected {
    return { projectId: row.project_id, folderId: row.folder_id, workspaceId: this.s.info.id, teamId: alone ? null : teamOfProject(this.s.db, row.project_id) };
  }

  /* ------------------------------------------------------------------ Contrôles */

  accepted(folder: KnownFolder): boolean {
    return acceptedFoldersOf(this.s.db)?.has(folder) ?? false;
  }

  /** La personne vient de montrer ou d'accepter ce dossier sur ce poste. */
  accept(folder: KnownFolder): void {
    const inUse = this.s.db.all<{ id: string }>('SELECT folder_id AS id FROM project_folders UNION SELECT folder_id FROM project_folder_moves UNION SELECT folder_id FROM project_folder_removals UNION SELECT folder_id FROM project_copy_folders');
    acceptedFoldersOf(this.s.db)?.accept(folder, new Set(inUse.map((f) => f.id)));
  }

  /** Seule façon de joindre un dossier écrit dans la base : jamais s'il n'a pas été accepté sur ce poste. */
  async contact(target: KnownFolder & Pick<FolderRow, 'project_id'>, write: boolean, alone = false): Promise<ProjectFolderCause | null> {
    if (!this.accepted(target)) return 'otherStation';
    const args = { folder: target.folder, real: target.real_folder, expected: this.expected(target, alone), write };
    const answer = await this.shared.run(locationOf(target.real_folder), target.folder, 'state', args, { silenceMs: SHARED_FOLDER_RULES.probeMs });
    return 'silent' in answer ? answer.silent : answer.value;
  }

  /** Geste sur un dossier déjà contrôlé ; un silence est levé comme un refus. */
  ask<N extends GestureName>(target: Pick<FolderRow, 'folder' | 'real_folder'>, name: N, args: GestureArgs<N>, options?: GestureOptions): Promise<GestureResult<N>> {
    return this.shared.ask(locationOf(target.real_folder), target.folder, name, args, options);
  }

  /** Contrôle demandé maintenant. `wanted` : avec l'essai d'écriture ; sinon le dernier essai connu reste valable. */
  probe(row: FolderRow, wanted: boolean): Promise<ProjectFolderCause | null> {
    return awayFromQueue(() => this.probeOnce(row, wanted));
  }

  private probeOnce(row: FolderRow, wanted: boolean): Promise<ProjectFolderCause | null> {
    // Repris sur un autre poste : l'état se lit encore, sans rien essayer d'écrire.
    const write = wanted && !this.s.lockLost;
    const key = `${row.folder_id}:${row.folder}:${write}`;
    const running = this.pending.get(key);
    if (running) return running;
    const run = this.contact(row, write)
      .then(async (seen) => {
        // Espace de travail fermé pendant l'attente : sa base ne se lit plus. L'appel qui attendait le dit lui-même.
        if (this.s.isClosed) return seen;
        // Un collègue s'est chargé de la copie du projet : ce dossier sert toujours ici, mais plus rien n'y est déposé en double.
        if (seen === null && row.kept === 1 && this.expected(row).teamId !== null && (await this.contact(row, false, true)) === 'otherFolder') this.leaveKeeping(row);
        const cause = seen === 'otherFolder' && row.team !== null && this.expected(row).teamId === null ? 'notShared' : seen;
        const readable = !blocksReading(cause);
        const before = this.known.get(row.project_id)?.cause ?? null;
        this.known.set(row.project_id, { cause: readable ? null : cause, at: Date.now() });
        // Le dossier est revenu : les comptes rendus qui l'attendaient s'écrivent.
        if (readable && before !== null) {
          inBackground(() => setImmediate(() => this.onMinutes(row.project_id)));
          this.back(row.project_id);
        }
        if (write && readable) this.writing.set(row.project_id, cause);
        return cause ?? this.writing.get(row.project_id) ?? null;
      })
      .finally(() => this.pending.delete(key));
    this.pending.set(key, run);
    return run;
  }

  /** Base occupée : refait au contrôle suivant. */
  private leaveKeeping(row: FolderRow): void {
    if (this.s.isClosed || this.s.lockLost || this.s.inBatch || this.s.db.inTransaction) return;
    this.s.tx(() => {
      this.s.db.run('UPDATE project_folders SET kept = 0 WHERE project_id = ? AND folder_id = ?', row.project_id, row.folder_id);
      // Un collègue refait désormais les dessins : ce que cet ordinateur en savait ne vaut plus.
      this.s.db.run('DELETE FROM project_folder_drawings WHERE project_id = ?', row.project_id);
    });
  }

  /** Posés par le service : fichiers rangés par un collègue, à rattacher avant de s'en servir ; documents ouverts dans un autre logiciel. */
  beforeUse: (projectId: string) => Promise<void> | null = () => null;
  openedIn: (projectId: string) => Promise<{ documentId: string; by: string | null }[]> = () => Promise.resolve([]);

  together(projectId: string): { keeper: boolean } | null {
    const row = this.row(projectId);
    return row !== null && row.team !== null && teamOfProject(this.s.db, projectId) === row.team ? { keeper: row.kept === 1 } : null;
  }

  /** Le dossier vient de changer (choix, reprise, retour) : l'ancien contrôle ne vaut plus. */
  forget(projectId: string, reachable = false): void {
    this.known.delete(projectId);
    this.writing.delete(projectId);
    if (reachable) this.known.set(projectId, { cause: null, at: Date.now() });
    this.back(projectId);
  }

  /** Posés par le module « projectcopy » : le dossier est revenu ou vient de changer ; versions de documents qui vont être effacées ; retrait de la clé et des copies d'un dossier rendu. */
  onFolder: (projectId: string) => void = () => undefined;
  onErase: (projectId: string, itemIds: readonly string[]) => void = () => undefined;
  versionsLeaving(projectId: string, itemIds: readonly string[]): void {
    this.onErase(projectId, itemIds);
  }
  clearCopies: ((target: Pick<FolderRow, 'project_id' | 'folder_id' | 'folder' | 'real_folder'>) => Promise<{ left: string[]; others: number }>) | null = null;
  private back(projectId: string): void {
    inBackground(() => setImmediate(() => this.onFolder(projectId)));
  }

  hasFolder(projectId: string): boolean {
    return this.row(projectId) !== null;
  }

  ready(projectId: string): Promise<void> | null {
    const row = this.row(projectId);
    if (row === null) return null;
    const known = this.known.get(projectId);
    const recent = known !== undefined && Date.now() - known.at < (known.cause === null ? SHARED_FOLDER_RULES.reachableForMs : SHARED_FOLDER_RULES.unreachableForMs);
    return (recent ? Promise.resolve() : this.probe(row, false)).then(() => (!this.s.isClosed && this.unreachable(projectId) === null ? (this.beforeUse(projectId) ?? undefined) : undefined));
  }

  glance(projectId: string): Promise<void> | null {
    if ((this.known.get(projectId)?.cause ?? null) === null) return this.ready(projectId);
    // Course menée hors de la file, en entier : l'appel y reprend sa place avant de continuer, que le dossier ait répondu ou non.
    return awayFromQueue(() => Promise.race([this.ready(projectId) ?? Promise.resolve(), new Promise<void>((done) => setTimeout(done, SHARED_FOLDER_RULES.glanceMs))]));
  }

  fresh(projectId: string): boolean {
    const known = this.known.get(projectId);
    return known !== undefined && known.cause === null && Date.now() - known.at < SHARED_FOLDER_RULES.reachableForMs + SHARED_FOLDER_RULES.callMs;
  }

  unreachable(projectId: string): PosError | null {
    const known = this.known.get(projectId);
    const cause = known === undefined ? 'notChecked' : known.cause;
    return cause === null ? null : this.refusal(projectId, cause);
  }

  private refusal(projectId: string, cause: ProjectFolderCause): PosError {
    return new PosError('NOT_FOUND', `${PROJECT_FOLDER_CAUSES[cause].message} Les documents de ce projet sont dans son dossier : rien n’a été ouvert ni écrit ailleurs.`, { projectFolder: true, cause, projectId });
  }

  shares(): ShareRoot[] {
    return this.rows().map((row) => ({
      root: row.folder,
      location: locationOf(row.real_folder),
      projectFolder: row.folder_id,
      dead: !this.accepted(row) ? 'EACCES' : this.unreachable(row.project_id) !== null ? 'ETIMEDOUT' : null,
      silent: (cause) => void this.known.set(row.project_id, { cause, at: Date.now() }),
    }));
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
      if (isMissingFact(e)) throw e;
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

  /** Copie d'un fichier jamais enregistrée : retirée, sauf si son nom est devenu celui d'un fichier suivi. */
  async settleCopy(line: PendingLine, writes: PendingWrites): Promise<Settled> {
    const used = this.s.db.get("SELECT 1 AS x FROM project_folder_files f JOIN project_folders p ON p.project_id = f.project_id WHERE p.folder_id = ? AND f.dir = ? AND f.file_name = ?", line.projectFolder!, dirKind(line.files[0]!.path), basename(line.files[0]!.path));
    return used === undefined ? writes.undoFiles(line) : 'settled';
  }

  /** Avant d'y copier un fichier : le programme à part contrôle le dossier, essai d'écriture compris. */
  private async requireReady(projectId: string): Promise<FolderRow> {
    const row = this.row(projectId);
    if (row === null) throw new PosError('NOT_FOUND', 'Ce projet n’a plus de dossier. Recommencez.');
    const cause = await this.probe(row, true);
    if (cause !== null) throw this.refusal(projectId, cause);
    return row;
  }

  place(projectId: string, a: { rel: string; wanted: string; source: string; sha256: string }): Promise<{ commit(): void; undo(): Promise<void> }> {
    return this.placeIn(projectId, 'attachments', { ...a, zone: INTERNET_ZONE });
  }

  /** Copie un fichier dans un sous-dossier du dossier, sous un nom libre. */
  async placeIn(projectId: string, kind: ProjectFilesDir, a: { rel: string; wanted: string; source: string; sha256: string; zone: number }): Promise<{ commit(): void; undo(): Promise<void> }> {
    const row = await this.requireReady(projectId);
    const dir = PROJECT_FOLDER_DIRS[kind];
    const root = join(row.folder, dir);
    const writes = pendingWritesOf(this.s);
    try {
      const levels = await this.ask(row, 'lookAtLevels', { root: row.folder, names: [dir] });
      const top = levels['']!;
      if ('code' in top) throw this.refusal(projectId, 'location');
      const dirs = 'stat' in levels[dir]! ? [root] : [];
      // Un nom encore tenu au carnet n'est jamais repris : le retrait de l'ancienne copie emporterait la nouvelle.
      const taken = new Set([...((await this.ask(row, 'names', { dir: root })) ?? []), ...writes.namesIn(root)].map(nameKey));
      for (const f of this.s.db.all<{ name: string }>("SELECT file_name AS name FROM project_folder_files WHERE project_id = ? AND dir = ?", projectId, kind)) taken.add(nameKey(f.name));
      for (;;) {
        const name = freeName(a.wanted, taken);
        this.requireOwned();
        // Notée au carnet avant la copie : coupée, ou jamais enregistrée (opération annulée, application fermée), elle ne reste pas dans le dossier.
        const path = join(root, name);
        const file = { op: 'put', path, temp: temporaryFor(path), sha256: a.sha256, mark: 'name', old: null, made: null, dirs } as const;
        const line = writes.begin({ kind: ATTACHMENT_LINE, location: locationOf(row.real_folder), folder: row.folder, root: folderIdOf(top.stat), projectFolder: row.folder_id, files: [file], about: { projects: [projectId], items: [] } });
        try {
          const copied = await this.ask(row, 'copyIn', { source: a.source, folder: row.folder, to: { root, name }, zone: a.zone });
          if (copied === null) throw new PosError('NOT_FOUND', 'Le contenu de ce fichier n’est plus dans l’Espace de travail.');
          return {
            commit: () => {
              // Ramené, ou dossier changé, pendant la copie : ce fichier n'irait nulle part.
              if (this.row(projectId)?.folder !== row.folder) throw new PosError('CONFLICT', 'Le dossier de ce projet a changé pendant la copie. Recommencez.');
              this.s.db.run("INSERT OR REPLACE INTO project_folder_files (rel, project_id, dir, file_name) VALUES (?, ?, ?, ?)", a.rel, projectId, kind, name);
              writes.prove(line);
              // Une fois la transaction finie : retenue, la ligne est retirée ; annulée, la copie l'est.
              this.afterwards(() => void writes.release(line).catch(() => undefined));
            },
            undo: () => writes.release(line),
          };
        } catch (e) {
          if (codeOf(e) !== 'EEXIST') {
            await writes.release(line, { later: unanswered(e) });
            throw e;
          }
          // Nom pris entre-temps par quelqu'un d'autre : ce fichier n'est pas à retirer.
          writes.forget(line);
          taken.add(nameKey(name));
        }
      }
    } catch (e) {
      throw explainCopy(e);
    }
  }

  async adopt(projectId: string, a: { rel: string; wanted: string; sha256: string }): Promise<{ commit(): void; undo(): Promise<void> } | null> {
    const row = await this.requireReady(projectId);
    const root = join(row.folder, PROJECT_FOLDER_DIRS.attachments);
    const held = () => new Set(this.s.db.all<{ name: string }>("SELECT file_name AS name FROM project_folder_files WHERE project_id = ? AND dir = 'attachments'", projectId).map((f) => nameKey(f.name)));
    const taken = held();
    // Le nom voulu, à un « (2) » près : le même sur tous les ordinateurs. Un fichier renommé dans l'Explorateur se retrouve à la main.
    const among = ((await this.ask(row, 'names', { dir: root })) ?? []).filter((n) => !taken.has(nameKey(n)) && isVariant(n, a.wanted));
    const name = among.length === 0 ? null : await this.ask(row, 'sameContent', { root, among, sha256: a.sha256 });
    if (name === null) return null;
    return {
      commit: () => {
        if (this.row(projectId)?.folder !== row.folder || held().has(nameKey(name))) throw new PosError('CONFLICT', 'Le dossier de ce projet a changé pendant la recherche. Recommencez.');
        this.s.db.run("INSERT OR REPLACE INTO project_folder_files (rel, project_id, dir, file_name) VALUES (?, ?, 'attachments', ?)", a.rel, projectId, name);
      },
      undo: () => Promise.resolve(),
    };
  }

  async replace(rel: string, source: string): Promise<void> {
    const place = this.placeOf(rel);
    if (place === null) throw new PosError('NOT_FOUND', 'Ce fichier n’est pas dans le dossier d’un projet.');
    const row = await this.requireReady(place.projectId);
    this.requireOwned();
    try {
      const to = { root: place.root, name: relative(place.root, place.path).split(sep).join('/') };
      if ((await this.ask(row, 'copyIn', { source, folder: row.folder, to, zone: INTERNET_ZONE })) === null) throw new PosError('NOT_FOUND', 'Le contenu de cette pièce jointe n’est plus dans l’Espace de travail.');
    } catch (e) {
      if (codeOf(e) === 'EEXIST') throw new PosError('CONFLICT', 'Le fichier est de nouveau à sa place : rien n’a été recréé.');
      throw explainCopy(e);
    }
  }

  discard(rel: string, sha256: string): void {
    const file = this.s.db.get<{ project_id: string; dir: string; file_name: string; other: string | null }>('SELECT project_id, dir, file_name, other FROM project_folder_files WHERE rel = ?', rel);
    this.removeAsides(this.s.db.all<{ path: string }>('SELECT path FROM project_folder_asides WHERE rel = ?', rel));
    this.s.db.run('DELETE FROM project_folder_asides WHERE rel = ?', rel);
    if (file === undefined) return;
    this.s.db.run('DELETE FROM project_folder_files WHERE rel = ?', rel);
    const row = this.row(file.project_id);
    if (row !== null) this.noteRemoval(row, [{ dir: file.dir, file_name: file.file_name, other: null, sha256 }], false);
  }

  /** Posé par le service, qui tient les gestes de chaque projet. */
  onMinutes: (projectId: string) => void = () => undefined;
  minutesPublished(projectId: string): void {
    // Une fois la validation écrite pour de bon : annulée, il n'y a rien à écrire.
    if (this.hasFolder(projectId)) inBackground(() => setImmediate(() => this.onMinutes(projectId)));
  }

  /** Sur le texte des chemins seulement : aucun dossier n'est touché. */
  containing(path: string): { projectId: string; folder: string } | null {
    const row = this.rows().find((r) => this.accepted(r) && relationOf(path, r.folder) === 'inside');
    return row === undefined ? null : { projectId: row.project_id, folder: row.folder };
  }

  folders(): string[] {
    return this.rows().filter((r) => this.accepted(r)).map((r) => r.folder);
  }

  /* ------------------------------------------------------------------ Sauvegarde et effacement */

  forgetProject(projectId: string): void {
    this.dropRows(projectId);
    this.s.db.run('DELETE FROM project_copy_folders WHERE of_project = ?', projectId);
  }

  dropRows(projectId: string): number {
    this.removeAsides(this.s.db.all<{ path: string }>('SELECT path FROM project_folder_asides WHERE project_id = ?', projectId));
    pendingWritesOf(this.s).eraseSoon();
    let rows = 0;
    for (const table of ['project_folder_move_files', 'project_folder_moves', 'project_folder_files', 'project_folder_traces', 'project_folder_asides', 'project_folder_minutes', 'project_folder_drawings', 'project_folders']) {
      rows += this.s.db.run(`DELETE FROM ${table} WHERE project_id = ?`, projectId).changes;
    }
    return rows;
  }

  noteRemoval(target: Pick<FolderRow, 'project_id' | 'folder_id' | 'folder' | 'real_folder' | 'created_dirs'>, files: readonly { dir: string; file_name: string; other: string | null; sha256?: string }[], whole: boolean): void {
    const placed = files.flatMap((f) => [f.file_name, ...(f.other?.startsWith('file:') ? [f.other.slice('file:'.length)] : [])].map((file_name) => ({ dir: f.dir, file_name, sha256: f.sha256 ?? null })));
    this.insertRemoval(newId(), target, placed, whole);
    this.removeSoon();
  }

  private removeSoon(): void {
    this.afterwards(() => void this.finishRemovals().catch(() => undefined));
  }

  /** Une fois la transaction, ou l'opération en plusieurs étapes, de l'appelant finie ; annulée, `work` ne trouve rien à faire. */
  private afterwards(work: () => void): void {
    const start = () => {
      if (this.s.isClosed) return;
      if (this.s.inBatch) setTimeout(start, 100);
      else work();
    };
    inBackground(() => setImmediate(start));
  }

  private insertRemoval(id: string, target: Pick<FolderRow, 'project_id' | 'folder_id' | 'folder' | 'real_folder' | 'created_dirs'>, files: readonly { dir: string; file_name: string; sha256: string | null }[], whole: boolean): void {
    this.s.tx(() =>
      this.s.db.run(
        'INSERT INTO project_folder_removals (id, of_project, folder_id, folder, real_folder, files, whole, created_dirs) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        id, target.project_id, target.folder_id, target.folder, target.real_folder, JSON.stringify(files), whole ? 1 : 0, target.created_dirs,
      ),
    );
  }

  /** Ce nom est aujourd'hui celui d'un fichier suivi ou d'un compte rendu écrit dans ce même dossier. */
  uses(target: Pick<FolderRow, 'project_id' | 'folder_id'>, file: { dir: string; file_name: string }): boolean {
    if (this.row(target.project_id)?.folder_id !== target.folder_id) return false;
    const names = file.dir === 'minutes'
      ? this.s.db.all<{ name: string }>('SELECT file_name AS name FROM project_folder_minutes WHERE project_id = ?', target.project_id)
      : this.s.db.all<{ name: string }>('SELECT file_name AS name FROM project_folder_files WHERE project_id = ? AND dir = ?', target.project_id, file.dir);
    if (file.dir === 'documents') names.push(...this.s.db.all<{ name: string }>('SELECT file_name AS name FROM project_folder_drawings WHERE project_id = ?', target.project_id));
    return names.some((n) => nameKey(n.name) === nameKey(file.file_name));
  }

  /**
   * Anciens fichiers mis de côté par un déplacement : ils contiennent ce qui est effacé, ils partent avec, une fois l'effacement validé. Notés
   * avec lui (D-841) : un arrêt, ou un fichier retenu, se reprend à l'ouverture suivante ; un effacement annulé n'a rien noté.
   */
  removeAsides(paths: readonly { path: string }[]): void {
    const own = paths.filter(({ path }) => path.startsWith(`${SET_ASIDE_DIR}/`) && !path.split('/').includes('..'));
    if (own.length === 0) return;
    const purgeId = newId();
    this.s.tx(() => notePendingFiles(this.s, purgeId, purgeId, own.map(({ path }) => ({ kind: 'file', path }))));
    this.afterwards(() => {
      try {
        if (!this.s.lockLost) removePendingFiles(this.s, purgeId);
      } catch {
        /* base occupée ou disque plein : la liste reste, reprise à l'ouverture suivante */
      }
    });
  }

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
