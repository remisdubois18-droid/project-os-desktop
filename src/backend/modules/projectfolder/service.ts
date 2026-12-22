/**
 * Dossiers de projet (D-485) : où est rangé chaque projet, choix d'un dossier, « Retrouver le dossier… », « Remettre la fiche ».
 *
 * Tout accès au dossier est asynchrone et borné (`LocationGate`) ; la base n'est touchée qu'après, dans une transaction courte, une
 * fois l'état relu : l'Espace de travail a pu être fermé, ou le projet changer, pendant l'attente.
 *
 * Limites écrites : un dossier de projet situé **sous** le dossier choisi et inconnu de cet Espace de travail n'est pas cherché (il
 * faudrait parcourir tout le dossier) ; un dossier de l'application remplacé par un lien entre le contrôle et l'écriture est suivi ;
 * la garde des chemins (`app/path-grants.ts`) lit elle-même, sans délai, le chemin réel d'un dossier que la personne vient de
 * choisir : un lecteur qui se coupe à cet instant peut faire attendre. Deux copies du même Espace de travail faites à la main (sans
 * Project OS) ont la même identité : elles se servent toutes deux du dossier, rien ne permet de les distinguer.
 */
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, realpath, rm, stat, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { existsSync } from 'node:fs';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { PosError, type ErrorCode } from '../../../core/contracts/errors';
import { PROJECT_FOLDER_CAUSES, PROJECT_FOLDER_MARKER, PROJECT_FOLDER_DIRS, PROJECT_FOLDER_FORMAT, PROJECT_FOLDER_VERSION, type ProjectFolderCause, type ProjectFolderCheck, type ProjectFolderDir, type ProjectFolderFileIssue, type ProjectFolderFormer, type ProjectFolderMarker, type ProjectFolderRefusal, type ProjectFolderState } from '../../../core/contracts/project-folder';
import { parseProjectHolder, PROJECT_HOLDER_FILE, PROJECT_HOLDER_MAX_BYTES } from '../../../core/contracts/project-copy';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { newId } from '../../../core/domain/ids';
import { plural } from '../../../core/domain/text';
import { TEMP_SUFFIX } from '../../util/files';
import { realPathOf } from '../../util/paths';
import { refuseBroadFolder } from '../../util/system-folders';
import { documentsFolderOf, sharedDocumentPath } from '../../workspace/integrity';
import { isNetworkDirectory } from '../../workspace/network';
import type { WorkspaceSession } from '../../workspace/session';
import { detectSyncedFolder } from '../backup/synced-folder';
import { folderSourcesOf, projectFolderOverlapping, type ValidatedMinutes } from '../../workspace/project-folders';
import { relationOf } from '../../util/folder-relation';
import { MANIFEST_FILE } from '../../workspace/layout';
import { blocksReading, FolderAccess, type FolderRow } from './access';
import type { LocationGate } from './location';
import { codeOf, ensureDir, inspectDirs, isAbsent, lstatOrNull, readMarker, readSmall, temporaryIn, writeMarker } from './marker';
import { contentOf, copyChecked, within } from './files-io';
import { listed, FolderMoves, type MoveRow } from './move';
import { folderPresence, isExpected, PROBE_HOOKS, writeRefusal } from './probe';
import { freeName, nameKey } from './names';
import { trackedFiles, type TrackedFile } from './tracked';
import { SHARED_FOLDER_RULES } from './shared-folder-rules';

/** Dossier contrôlé : ce qui est rendu à l'écran, son chemin réel, et sa fiche s'il en a une. */
interface Assessed {
  check: ProjectFolderCheck;
  real: string;
  marker: ProjectFolderMarker | null;
}

/** Dossiers qui contiennent `path`, du plus proche à la racine. */
function parentsOf(path: string): string[] {
  const parents: string[] = [];
  for (let below = path, at = dirname(path); at !== below; below = at, at = dirname(at)) parents.push(at);
  return parents;
}

/** Identité d'un dossier sur son disque ; `null` si le système n'en donne pas (certains serveurs). */
async function identityOf(path: string): Promise<string | null> {
  try {
    const st = await stat(path, { bigint: true });
    return st.ino === 0n ? null : `${st.dev}:${st.ino}`;
  } catch {
    return null;
  }
}

const UNCHANGED = 'Rien n’a été écrit.';

/** Dossier prêt pour un projet, pas encore inscrit. */
export interface PreparedFolder {
  projectId: string;
  folder: string;
  real: string;
  marker: ProjectFolderMarker;
  /** Sous-dossiers qui n'existaient pas. */
  created: ProjectFolderDir[];
}

const ALL_DIRS = Object.keys(PROJECT_FOLDER_DIRS) as ProjectFolderDir[];

const refuse = (reason: ProjectFolderRefusal, message: string, details: Record<string, unknown> = {}, code: ErrorCode = 'VALIDATION') =>
  new PosError(code, `${message} ${UNCHANGED}`, { reason, ...details });

const refuseCause = (cause: ProjectFolderCause, folder: string) => new PosError('NOT_FOUND', `${PROJECT_FOLDER_CAUSES[cause].message} ${UNCHANGED}`, { reason: 'notReachable' satisfies ProjectFolderRefusal, cause, folder });

export class ProjectFolderService {
  private readonly busy = new Set<string>();

  readonly access: FolderAccess;
  private readonly moves: FolderMoves;

  constructor(
    private readonly s: WorkspaceSession,
    private readonly gate: LocationGate,
  ) {
    this.access = new FolderAccess(s, gate);
    this.moves = new FolderMoves(this.access, {
      requireOpen: () => this.requireOpen(),
      register: (row) => this.registerMove(row),
      trace: (projectId, action, summary) => this.trace(projectId, action, summary),
    });
    this.access.onMinutes = (projectId) => this.writeMinutes(projectId);
  }

  private row(projectId: string): FolderRow | null {
    return this.access.row(projectId);
  }

  /* ------------------------------------------------------------------ États */

  /** `write` : refait aussi l'essai d'écriture (ouverture, « Réessayer », avant un geste) ; sinon son dernier résultat est repris. */
  async state(projectId: string, write = false): Promise<ProjectFolderState> {
    this.s.projects.get(projectId);
    const row = this.row(projectId);
    if (row !== null) return this.probed(row, write);
    return { projectId, status: 'workspace', cause: null, message: null, folder: null, chosenAt: null, locatedAt: null, move: this.moveState(projectId), former: this.former(projectId), lastBackup: null, removalsPending: false, minutesWaiting: 0 };
  }

  list(write = false): Promise<ProjectFolderState[]> {
    return Promise.all(this.access.rows().map((row) => this.probed(row, write)));
  }

  private async probed(row: FolderRow, write: boolean): Promise<ProjectFolderState> {
    const cause = await this.access.probe(row, write);
    this.requireOpen();
    const known = cause === null ? null : PROJECT_FOLDER_CAUSES[cause];
    return {
      projectId: row.project_id,
      status: known?.status ?? 'reachable',
      cause,
      message: known?.message ?? null,
      folder: row.folder,
      chosenAt: row.chosen_at,
      locatedAt: row.located_at,
      move: this.moveState(row.project_id),
      former: null,
      lastBackup: row.last_backup_at === null ? null : { at: row.last_backup_at, taken: row.last_backup_taken === 1 },
      minutesWaiting: this.waitingMinutes(row.project_id, cause),
      removalsPending: this.s.db.all<{ id: string }>('SELECT id FROM project_folder_removals WHERE of_project = ?', row.project_id).some((r) => !this.access.placing.has(r.id)),
    };
  }

  /** Comptes rendus validés pas encore écrits dans le dossier ; s'il répond, leur écriture repart. */
  private waitingMinutes(projectId: string, cause: ProjectFolderCause | null): number {
    const waiting = this.minutesToWrite(projectId).length;
    if (waiting > 0 && !blocksReading(cause)) setImmediate(() => this.writeMinutes(projectId));
    return waiting;
  }

  private moveState(projectId: string) {
    return this.moves.state(projectId, this.busy.has(projectId));
  }

  /** Trace laissée par une sauvegarde : ce projet avait son dossier. */
  private former(projectId: string): ProjectFolderFormer | null {
    const t = this.s.db.get<{ folder_name: string; taken: number; saved_at: string }>('SELECT folder_name, taken, saved_at FROM project_folder_traces WHERE project_id = ?', projectId);
    if (t === undefined) return null;
    const absent = trackedFiles(this.s, projectId).filter((f) => !existsSync(sharedDocumentPath(this.s.db, this.s.info.directory, f.rel)));
    return { folderName: t.folder_name, taken: t.taken === 1, savedAt: t.saved_at, absent: absent.map((f) => f.label) };
  }

  /** Fichiers du dossier qui demandent un geste. */
  async issues(projectId: string): Promise<ProjectFolderFileIssue[]> {
    this.s.projects.get(projectId);
    const row = this.row(projectId);
    if (row === null) return [];
    const readable = !blocksReading(await this.access.probe(row, false));
    this.requireOpen();
    const others = new Map(this.s.db.all<{ rel: string; name: string; other: string | null }>('SELECT rel, file_name AS name, other FROM project_folder_files WHERE project_id = ?', projectId).map((f) => [f.rel, f]));
    const out: ProjectFolderFileIssue[] = [];
    for (const f of trackedFiles(this.s, projectId)) {
      // Supprimé ou archivé : il ne s'ouvre pas, et repart de sa dernière version s'il revient.
      if (f.dormant) continue;
      const known = others.get(f.rel);
      if (known === undefined) continue;
      const issue = { of: f.of, fileId: f.id, label: f.label, fileName: known.name };
      const path = this.access.placeOf(f.rel)?.path;
      if (readable && path !== undefined && (await this.absent(path))) out.push({ ...issue, kind: 'missing', other: null });
      if (known.other !== null) out.push({ ...issue, kind: 'twoContents', other: known.other });
    }
    return out;
  }

  private async absent(path: string): Promise<boolean> {
    const answer = await this.gate.run(`fichier:${path}`, () => lstatOrNull(path).then((st) => st === null, () => false), { timeoutMs: SHARED_FOLDER_RULES.probeMs });
    return 'value' in answer && answer.value;
  }

  /* ------------------------------------------------------------------ Contrôle d'un dossier montré par la personne */

  /**
   * Travail borné sur un dossier montré ; un emplacement muet devient un refus. Son emplacement réel n'est pas encore connu : le
   * travail a sa propre place, pour ne rien bloquer d'autre. `writes` : un délai dépassé ne permet plus de dire que rien n'est écrit.
   */
  private async bounded<T>(folder: string, task: (expired: () => boolean) => Promise<T>, writes = false): Promise<T> {
    const answer = await this.gate.run(
      `geste:${folder}`,
      async (expired) => {
        await PROBE_HOOKS.before?.(folder);
        return task(expired);
      },
      { timeoutMs: SHARED_FOLDER_RULES.gestureMs, own: `geste:${folder}` },
    );
    if ('value' in answer) return answer.value;
    if (!writes) throw refuseCause(answer.silent, folder);
    throw new PosError('NOT_FOUND', `${PROJECT_FOLDER_CAUSES[answer.silent].message} Le geste n’est pas confirmé : vous pourrez le recommencer.`, { reason: 'notReachable' satisfies ProjectFolderRefusal, cause: answer.silent, folder });
  }

  private requireOpen(): void {
    this.access.requireOpen();
  }

  private absolute(folderPath: string): string {
    if (!isAbsolute(folderPath) || folderPath.split(/[\\/]/).includes('..')) throw refuse('notAbsolute', 'Indiquez le chemin complet du dossier, sans « .. ».');
    const folder = resolve(folderPath);
    if (process.platform === 'win32' && folder.length > SHARED_FOLDER_RULES.maxFolderLength) {
      throw refuse('tooLong', `Le chemin de ce dossier est trop long (${folder.length} signes, ${SHARED_FOLDER_RULES.maxFolderLength} au plus). Word n’ouvrirait pas certains documents. Choisissez un dossier plus proche de la racine du disque.`, { folder });
    }
    return folder;
  }

  /** Contrôles communs au choix et à « Retrouver le dossier… ». N'écrit rien. */
  private assess(projectId: string, folder: string): Promise<Assessed> {
    return this.bounded(folder, async (expired) => {
      const absent = await folderPresence(folder);
      if (absent !== null) throw refuseCause(absent, folder);
      let real: string;
      let entries: string[];
      try {
        real = await realpath(folder);
        entries = await readdir(folder);
      } catch {
        throw refuseCause('noAccess', folder);
      }
      // Le dossier vient de répondre ; plus personne n'attend : on ne tente plus aucun relevé synchrone.
      if (expired()) throw refuseCause('noAnswer', folder);
      refuseBroadFolder(folder, 'le dossier d’un projet', UNCHANGED, { allowRoot: true });
      await this.refuseOverlap(projectId, folder, real);

      const { existing, blocked } = await inspectDirs(folder);
      if (blocked !== null) throw refuse('subfolder', `Dans ce dossier, « ${blocked} » est un fichier ou un lien. Renommez-le, ou choisissez un autre dossier.`, { folder, name: blocked });
      const reading = await readMarker(folder);
      if (reading?.kind === 'newer') throw refuse('markerNewer', PROJECT_FOLDER_CAUSES.markerNewer.message, { folder });
      if (reading?.kind === 'damaged') throw refuse('markerDamaged', `La fiche « ${PROJECT_FOLDER_MARKER} » de ce dossier est illisible. Choisissez un autre dossier.`, { folder });
      if (expired()) throw refuseCause('noAnswer', folder);
      return {
        check: {
          folder,
          // Le dossier vient de répondre : ces deux relevés synchrones ne touchent que lui ou les réglages du poste.
          network: isNetworkDirectory(real),
          syncedBy: detectSyncedFolder(folder, { resolve: (p) => (p === folder ? real : realPathOf(p)) })?.service ?? null,
          notEmpty: entries.length > 0,
          existingDirs: existing,
        },
        real,
        marker: reading?.marker ?? null,
      };
    });
  }

  /** Refuse un dossier qui recoupe l'Espace de travail, le dossier des documents ou le dossier d'un autre projet. */
  private async refuseOverlap(projectId: string, folder: string, real: string): Promise<void> {
    const relation = (...others: string[]) => {
      const found = [folder, real].flatMap((mine) => others.map((other) => relationOf(mine, other)));
      return found.find((r) => r !== 'apart') ?? 'apart';
    };
    const workspace = this.s.info.directory;
    const toWorkspace = relation(workspace, await realpath(workspace).catch(() => workspace));
    if (toWorkspace === 'contains') throw refuse('containsWorkspace', 'Ce dossier contient l’Espace de travail. Choisissez un dossier situé ailleurs.', { folder });
    if (toWorkspace !== 'apart') throw refuse('insideWorkspace', 'Ce dossier se trouve dans l’Espace de travail. Choisissez un dossier situé ailleurs.', { folder });
    // Dossier des documents commun (D-33) : il peut être sur un serveur coupé, son chemin réel est demandé à part.
    this.requireOpen();
    const documents = documentsFolderOf(this.s.db);
    if (documents !== null && relation(documents, await this.realWithin(documents)) !== 'apart') {
      throw refuse('documentsFolder', 'Ce dossier recoupe le dossier des documents de l’Espace de travail. Choisissez un dossier situé ailleurs.', { folder });
    }
    this.refuseOtherProject(projectId, [folder, real]);
    // Même dossier atteint par un autre chemin (partage de ce poste, second lecteur), ou d'un autre Espace de travail : on remonte les
    // dossiers à la recherche d'une fiche ou d'un Espace de travail, et l'on compare les dossiers eux-mêmes, pas leurs noms.
    const mine = await identityOf(real);
    for (const at of parentsOf(await realpath(workspace).catch(() => workspace))) {
      if (mine !== null && (await identityOf(at)) === mine) throw refuse('containsWorkspace', 'Ce dossier contient l’Espace de travail. Choisissez un dossier situé ailleurs.', { folder });
    }
    for (const at of [real, ...parentsOf(real)]) {
      if ((await lstatOrNull(join(at, MANIFEST_FILE)).catch(() => null)) !== null) throw refuse('insideWorkspace', 'Ce dossier se trouve dans un Espace de travail. Choisissez un dossier situé ailleurs.', { folder });
      if (at !== real && (await lstatOrNull(join(at, PROJECT_FOLDER_MARKER)).catch(() => null)) !== null) {
        throw refuse('overlapsProject', 'Ce dossier se trouve dans le dossier d’un projet. Choisissez un dossier situé ailleurs.', { folder });
      }
    }
  }

  private refuseOtherProject(projectId: string, paths: readonly string[]): void {
    this.requireOpen();
    const other = projectFolderOverlapping(this.s.db, paths, projectId);
    if (other) throw refuse('overlapsProject', `Ce dossier recoupe celui du projet « ${other.name} ». Choisissez un dossier situé ailleurs.`, { folder: paths[0], otherProjectId: other.projectId });
  }

  /** Chemin réel d'un autre dossier réglé ; son texte s'il ne répond pas vite. */
  private async realWithin(folder: string): Promise<string> {
    const answer = await this.gate.run(`reel:${folder}`, () => realpath(folder).catch(() => folder), { timeoutMs: SHARED_FOLDER_RULES.realPathMs });
    return 'value' in answer ? answer.value : folder;
  }

  async check(projectId: string, folderPath: string): Promise<ProjectFolderCheck> {
    this.s.projects.get(projectId);
    return (await this.assessChoice(projectId, this.absolute(folderPath))).check;
  }

  /** Dossier acceptable pour un projet encore rangé dans l'Espace de travail : sans aucune fiche. */
  private async assessChoice(projectId: string, folder: string): Promise<Assessed> {
    this.refuseSecondFolder(projectId);
    const assessed = await this.assess(projectId, folder);
    if (assessed.marker !== null) {
      if (assessed.marker.projectId !== projectId) {
        throw refuse('otherProject', `Ce dossier est déjà celui d’un autre projet, « ${assessed.marker.projectName} ». Choisissez un autre dossier.`, { folder });
      }
      throw refuse('ownFolder', 'Ce dossier est déjà celui de ce projet. Choisissez « Retrouver le dossier… » pour le reprendre.', { folder });
    }
    return assessed;
  }

  private refuseSecondFolder(projectId: string): void {
    if (this.row(projectId) !== null) throw refuse('alreadyChosen', 'Ce projet a déjà son dossier. Ramenez-le d’abord dans l’Espace de travail.', {}, 'CONFLICT');
  }

  /* ------------------------------------------------------------------ Gestes */

  /** Un geste à la fois par projet, jamais au milieu d'un lot (les fichiers ne s'annulent pas avec lui). */
  private async exclusive<T>(projectId: string, gesture: () => Promise<T>): Promise<T> {
    this.s.projects.get(projectId);
    if (this.s.inBatch || this.busy.has(projectId)) throw new PosError('CONFLICT', `Un autre geste est en cours sur ce projet : réessayez dans un instant. ${UNCHANGED}`);
    this.busy.add(projectId);
    try {
      await this.depositing.get(projectId);
      return await gesture();
    } finally {
      this.busy.delete(projectId);
      this.writeMinutes(projectId);
    }
  }

  /**
   * Ce que l'écran cache sur un projet clôturé, supprimé ou rendu est refusé ici aussi. Restent permis : « Retrouver le dossier… »,
   * « Remettre la fiche » et « Utiliser ce dossier » (sans eux, ses documents ne se lisent plus), et finir un déplacement commencé.
   */
  private refuseReadOnly(projectId: string): void {
    this.s.projects.assertWritable(this.s.projects.get(projectId));
  }

  /** Après une attente : l'Espace de travail est encore ouvert, et le dossier connu du projet n'a pas changé. */
  private stillSame(projectId: string, before: FolderRow | null): void {
    this.requireOpen();
    this.s.projects.get(projectId);
    const now = this.row(projectId);
    if (now?.folder_id !== before?.folder_id || now?.folder !== before?.folder) throw new PosError('CONFLICT', 'Le dossier de ce projet a changé pendant ce geste. Recommencez.');
  }

  private marker(projectId: string, folderId: string): ProjectFolderMarker {
    return {
      format: PROJECT_FOLDER_FORMAT,
      formatVersion: PROJECT_FOLDER_VERSION,
      folderId,
      projectId,
      projectName: this.s.projects.get(projectId).name.slice(0, 500) || '—',
      workspaceId: this.s.info.id,
      createdAt: this.s.now(),
    };
  }

  /** Écrit la fiche puis la relit. Le dossier peut avoir changé depuis son contrôle : `expected` est la fiche que l'on remplace. */
  private putMarker(folder: string, marker: ProjectFolderMarker, expected: ProjectFolderMarker | null, dirs: readonly ProjectFolderDir[] = ['app']): Promise<void> {
    return this.bounded(folder, async (expired) => {
      const late = () => refuseCause('noAnswer', folder);
      if (expired()) throw late();
      this.access.requireOwned();
      const denied = await writeRefusal(folder);
      if (denied !== null) throw refuseCause(denied, folder);
      try {
        for (const dir of dirs) {
          if (expired()) throw late();
          if (!(await ensureDir(folder, dir))) throw refuse('subfolder', `Dans ce dossier, « ${PROJECT_FOLDER_DIRS[dir]} » est un fichier ou un lien. Renommez-le, puis réessayez.`, { folder });
        }
        const present = await readMarker(folder);
        const same = expected === null ? present === null : present?.kind === 'ok' && present.marker.folderId === expected.folderId;
        if (!same) throw refuse('markerPresent', 'La fiche de ce dossier vient de changer. Recommencez.', { folder }, 'CONFLICT');
        this.access.requireOwned();
        await writeMarker(folder, marker, { replace: expected !== null, expired });
        if (expired()) return;
        const written = await readMarker(folder);
        if (written?.kind !== 'ok' || written.marker.folderId !== marker.folderId) throw new Error('fiche relue différente');
      } catch (e) {
        if (PosError.is(e)) throw e;
        if (codeOf(e) === 'EEXIST') throw refuse('markerPresent', 'Ce dossier vient de recevoir une fiche. Recommencez.', { folder }, 'CONFLICT');
        throw new PosError('INTERNAL', 'La fiche du dossier n’a pas pu être écrite. Vérifiez l’accès au dossier, puis recommencez.', { folder, code: codeOf(e) });
      }
    }, true);
  }

  /**
   * Prépare un dossier pour un projet : contrôles, sous-dossiers, fiche. Rien n'est encore inscrit : le projet reste rangé dans
   * l'Espace de travail jusqu'à `register`. Interne (demande B : le déplacement des documents tient déjà le projet). Un arrêt entre
   * les deux laisse une fiche au nom de ce projet, que « Retrouver le dossier… » reprend.
   */
  async prepare(projectId: string, folderPath: string): Promise<PreparedFolder> {
    const folder = this.absolute(folderPath);
    const { real, check } = await this.assessChoice(projectId, folder);
    this.stillSame(projectId, null);
    const marker = this.marker(projectId, newId());
    await this.putMarker(folder, marker, null, ALL_DIRS);
    this.stillSame(projectId, null);
    return { projectId, folder, real, marker, created: ALL_DIRS.filter((d) => !check.existingDirs.includes(d)) };
  }

  /** Inscrit le dossier d'un projet dans la transaction de la bascule : le projet y est rangé dès qu'elle est validée. */
  private registerMove(row: MoveRow): void {
    this.refuseSecondFolder(row.project_id);
    // Un autre projet a pu recevoir un dossier voisin pendant la copie.
    this.refuseOtherProject(row.project_id, [row.folder, row.real_folder]);
    const now = this.s.now();
    this.s.db.run(
      'INSERT INTO project_folders (project_id, folder_id, folder, real_folder, chosen_at, located_at, created_dirs) VALUES (?, ?, ?, ?, ?, ?, ?)',
      row.project_id, row.folder_id, row.folder, row.real_folder, now, row.rebind === 1 ? now : null, row.created_dirs,
    );
    this.trace(row.project_id, row.rebind === 1 ? 'projectfolder.relocated' : 'projectfolder.attached', row.rebind === 1 ? 'Dossier du projet repris' : 'Projet rangé dans son propre dossier');
  }

  private refuseStartedMove(projectId: string): void {
    if (this.moves.row(projectId) !== null) throw refuse('moveStarted', 'Un déplacement est déjà commencé pour ce projet. Reprenez-le ou annulez-le.', {}, 'CONFLICT');
  }

  /** « Choisir le dossier de ce projet… » : prépare le dossier, copie, contrôle, bascule. */
  move(projectId: string, folderPath: string): Promise<ProjectFolderState> {
    return this.exclusive(projectId, async () => {
      this.refuseReadOnly(projectId);
      this.refuseStartedMove(projectId);
      this.refuseSecondFolder(projectId);
      await this.moves.refuseOpened(this.moves.openable(projectId, 'out'));
      const { folder, real, marker, created } = await this.prepare(projectId, folderPath);
      this.access.accept({ folder_id: marker.folderId, folder, real_folder: real });
      this.moves.begin({ project_id: projectId, direction: 'out', rebind: 0, folder_id: marker.folderId, folder, real_folder: real, created_dirs: JSON.stringify(created) });
      await this.moves.run(projectId);
      return this.state(projectId);
    });
  }

  /** « Ramener dans l'Espace de travail ». */
  bringBack(projectId: string): Promise<ProjectFolderState> {
    return this.exclusive(projectId, async () => {
      this.refuseReadOnly(projectId);
      this.refuseStartedMove(projectId);
      const row = this.row(projectId);
      if (row === null) throw new PosError('NOT_FOUND', `Ce projet est déjà rangé dans l’Espace de travail. ${UNCHANGED}`);
      const cause = await this.access.probe(row, false);
      if (blocksReading(cause)) throw refuseCause(cause, row.folder);
      await this.moves.refuseOpened(this.moves.openable(projectId, 'back'));
      // Dit avant de commencer : un déplacement commencé empêcherait « Retrouver le fichier… ».
      const missing = (await this.issues(projectId)).filter((i) => i.kind === 'missing').map((i) => i.label);
      if (missing.length > 0) throw refuse('fileMissing', `Des fichiers sont introuvables dans le dossier : ${listed(missing)}. Retrouvez-les ou recréez-les d’abord.`, { missing });
      this.stillSame(projectId, row);
      this.moves.begin({ project_id: projectId, direction: 'back', rebind: 0, folder_id: row.folder_id, folder: row.folder, real_folder: row.real_folder, created_dirs: row.created_dirs });
      await this.moves.run(projectId);
      return this.state(projectId);
    });
  }

  /** Reprend un déplacement commencé, là où il s'est arrêté. */
  resume(projectId: string): Promise<ProjectFolderState> {
    return this.exclusive(projectId, async () => {
      if (this.moves.row(projectId) === null) throw new PosError('NOT_FOUND', 'Aucun déplacement n’est commencé pour ce projet.');
      await this.moves.run(projectId);
      return this.state(projectId);
    });
  }

  cancel(projectId: string): Promise<{ state: ProjectFolderState; message: string | null }> {
    return this.exclusive(projectId, async () => {
      const message = await this.moves.cancel(projectId);
      return { state: await this.state(projectId), message };
    });
  }

  /** À l'ouverture : états relevés, anciens fichiers rangés, retraits d'un effacement terminés. Jamais bloquant. */
  async atOpen(): Promise<void> {
    const quietly = (work: Promise<unknown>) => work.catch(() => undefined);
    await quietly(this.list(true));
    for (const { projectId } of this.s.isClosed ? [] : this.s.db.all<{ projectId: string }>("SELECT project_id AS projectId FROM project_folder_moves WHERE step = 'switched'")) {
      if (this.s.isClosed) return;
      await quietly(this.exclusive(projectId, () => this.moves.tidy(projectId)));
    }
    if (!this.s.isClosed) await quietly(this.access.finishRemovals());
  }

  /** Document ou pièce jointe rangé dans le dossier de son projet. */
  private trackedById(fileId: string): { projectId: string; rel: string; of: TrackedFile['of'] } | null {
    const found = this.s.db.get<{ projectId: string; rel: string; of: TrackedFile['of'] }>(
      `SELECT project_id AS projectId, working_path AS rel, 'document' AS "of" FROM document_details WHERE document_id = ?
       UNION ALL SELECT project_id, relative_path, 'attachment' FROM card_files WHERE id = ? UNION ALL SELECT project_id, relative_path, 'attachment' FROM meeting_attachments WHERE id = ?`,
      fileId, fileId, fileId,
    );
    return found !== undefined && this.access.placeOf(found.rel) !== null ? found : null;
  }

  /**
   * « Retrouver le fichier… » : le fichier montré, situé dans le même sous-dossier du dossier du projet, devient celui du document ou de
   * la pièce jointe. Son contenu n'est pas jugé : s'il a changé, il est dit modifié, comme toujours.
   */
  async findFile(fileId: string, filePath: string): Promise<{ fileName: string }> {
    const found = this.trackedById(fileId);
    const row = found === null ? null : this.row(found.projectId);
    const place = found === null ? null : this.access.placeOf(found.rel);
    if (found === null || row === null || place === null) throw new PosError('NOT_FOUND', 'Ce fichier n’est pas rangé dans le dossier d’un projet.');
    return this.exclusive(found.projectId, async () => {
      this.refuseReadOnly(found.projectId);
      this.refuseStartedMove(found.projectId);
      const cause = await this.access.probe(row, false);
      if (blocksReading(cause)) throw refuseCause(cause, row.folder);
      if (!(await this.absent(place.path))) throw refuse('fileMissing', 'Ce fichier est à sa place.', {}, 'CONFLICT');
      const [root, real] = await this.bounded(filePath, () => Promise.all([realpath(place.root), realpath(filePath)]));
      const rel = relative(root, real);
      if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) {
        throw refuse('fileNotInFolder', `Ce fichier n’est pas dans « ${basename(place.root)} », dans le dossier du projet. Remettez-le à cet endroit, puis montrez-le.`, { filePath });
      }
      if (extname(rel).toLowerCase() !== extname(place.path).toLowerCase()) throw refuse('fileNotInFolder', `Ce fichier n’est pas du même type que l’original (${extname(place.path)}).`, { filePath });
      const fileName = rel.split(sep).join('/');
      const taken = this.s.db.all<{ name: string }>('SELECT file_name AS name FROM project_folder_files WHERE project_id = ? AND rel <> ? AND dir = (SELECT dir FROM project_folder_files WHERE rel = ?)', found.projectId, found.rel, found.rel);
      if (taken.some((t) => nameKey(t.name) === nameKey(fileName))) throw refuse('fileNotInFolder', 'Ce fichier est déjà celui d’un autre élément de ce projet.', { filePath });
      if ((await contentOf(real).catch(() => null)) === null) throw refuse('notReachable', 'Ce fichier ne peut pas être lu.', { filePath }, 'NOT_FOUND');
      this.stillSame(found.projectId, row);
      this.s.tx(() => {
        this.s.db.run('UPDATE project_folder_files SET file_name = ? WHERE rel = ?', fileName, found.rel);
        this.s.record({ projectId: found.projectId, ...(found.of === 'document' ? { entityKind: 'document', entityId: fileId } : { entityKind: 'project', entityId: found.projectId }), action: 'projectfolder.file_found', data: { fileName, summary: 'Fichier retrouvé dans le dossier du projet' } });
      });
      return { fileName };
    });
  }

  /** « Le recréer » pour une pièce jointe effacée du dossier : son contenu d'origine est gardé dans l'Espace de travail. */
  async recreateAttachment(fileId: string): Promise<{ fileName: string }> {
    const found = this.trackedById(fileId);
    const file = found?.of === 'attachment' ? trackedFiles(this.s, found.projectId).find((f) => f.id === fileId) : undefined;
    if (!found || !file) throw new PosError('NOT_FOUND', 'Cette pièce jointe n’est pas rangée dans le dossier d’un projet.');
    return this.exclusive(found.projectId, async () => {
      this.refuseReadOnly(found.projectId);
      this.refuseStartedMove(found.projectId);
      const cause = await this.access.probe(this.row(found.projectId)!, true);
      if (cause !== null) throw refuseCause(cause, this.row(found.projectId)!.folder);
      const original = await this.originalOf(file);
      if (original === null) throw new PosError('NOT_FOUND', 'Le contenu d’origine de cette pièce jointe n’est plus dans l’Espace de travail, ou il est abîmé. Rien n’a été écrit.');
      await this.access.replace(file.rel, original);
      return { fileName: basename(this.access.placeOf(file.rel)!.path) };
    });
  }

  /** Contenu d'origine d'une pièce jointe, relu et reconnu : gardé par empreinte, sinon mis de côté par un déplacement. */
  private async originalOf(file: TrackedFile): Promise<string | null> {
    const asides = this.s.db.all<{ path: string }>('SELECT path FROM project_folder_asides WHERE rel = ?', file.rel).map((a) => a.path);
    for (const rel of [...file.versions.map((v) => v.rel), ...asides]) {
      const path = join(this.s.info.directory, ...rel.split('/'));
      if ((await contentOf(path).catch(() => null))?.sha256 === file.versions[0]!.sha256) return path;
    }
    return null;
  }

  /** La personne a comparé les deux contenus d'un fichier : la remarque disparaît, les fichiers restent. */
  settle(fileId: string): { settled: true } {
    const found = this.trackedById(fileId);
    if (found !== null) this.s.tx(() => this.s.db.run('UPDATE project_folder_files SET other = NULL WHERE rel = ?', found.rel));
    return { settled: true };
  }

  /* ------------------------------------------------------------------ Comptes rendus validés */

  /** Écritures en cours, une par projet ; un geste de la personne attend la fin de la sienne. */
  private readonly depositing = new Map<string, Promise<void>>();

  private minutesToWrite(projectId: string): ValidatedMinutes[] {
    const written = new Set(this.s.db.all<{ id: string }>('SELECT minutes_id AS id FROM project_folder_minutes WHERE project_id = ?', projectId).map((m) => m.id));
    return (folderSourcesOf(this.s.db).minutes?.(projectId) ?? []).filter((m) => !written.has(m.id));
  }

  /**
   * Écrit dans le dossier les comptes rendus validés qui n'y sont pas encore : après une validation, après un déplacement, à l'ouverture,
   * et dès que le dossier répond de nouveau. Un fichier écrit n'est ni réécrit ni recréé : la personne peut le ranger ou l'effacer.
   */
  private writeMinutes(projectId: string): void {
    if (this.s.isClosed || this.s.lockLost || this.busy.has(projectId) || this.depositing.has(projectId)) return;
    const row = this.row(projectId);
    if (row === null || this.moves.row(projectId)?.step === 'copying' || this.minutesToWrite(projectId).length === 0) return;
    const run = this.writeEach(projectId, row)
      .catch(() => false)
      .then((finished) => {
        this.depositing.delete(projectId);
        // Validé pendant cette écriture. Après un échec, on attend le prochain contrôle du dossier.
        if (finished) this.writeMinutes(projectId);
      });
    this.depositing.set(projectId, run);
  }

  /** `false` : il en reste, à réessayer plus tard. */
  private async writeEach(projectId: string, row: FolderRow): Promise<boolean> {
    // Avec l'essai d'écriture : un ancien refus (disque plein, droits) ne vaut peut-être plus.
    if ((await this.access.probe(row, true)) !== null) return false;
    const directory = await mkdtemp(join(tmpdir(), 'project-os-compte-rendu-'));
    try {
      const root = join(row.folder, PROJECT_FOLDER_DIRS.minutes);
      await within(mkdir(root, { recursive: true }));
      const present = await within(readdir(root));
      const taken = new Set(present.map(nameKey));
      let finished = true;
      const bound = new Set<string>();
      for (const { name } of this.s.db.all<{ name: string }>('SELECT file_name AS name FROM project_folder_minutes WHERE project_id = ?', projectId)) bound.add(nameKey(name));
      for (const name of bound) taken.add(name);
      for (const m of this.minutesToWrite(projectId)) {
        this.access.requireOwned();
        let bytes: Buffer;
        try {
          bytes = folderSourcesOf(this.s.db).minutesContent!(m.id);
        } catch {
          // Celui-ci ne se produit pas : les suivants n'ont pas à l'attendre.
          finished = false;
          continue;
        }
        const sha256 = createHash('sha256').update(bytes).digest('hex');
        const source = join(directory, m.id);
        await writeFile(source, bytes, { mode: 0o600 });
        // Déjà là, au même contenu (dossier repris après une restauration) : rien à écrire.
        const stem = nameKey(m.wanted.slice(0, m.wanted.length - extname(m.wanted).length));
        const already = await this.sameContent(root, present.filter((n) => nameKey(n).startsWith(stem) && !bound.has(nameKey(n))), sha256);
        const same = already !== null;
        let name = already ?? m.wanted;
        while (!same) {
          name = freeName(m.wanted, taken);
          taken.add(nameKey(name));
          this.access.requireOwned();
          try {
            await copyChecked(source, temporaryIn(row.folder), join(root, name));
            break;
          } catch (e) {
            if (codeOf(e) !== 'EEXIST') throw e;
          }
        }
        let wanted = true;
        await this.access.write(() => {
          // Réunion effacée, ou dossier changé, pendant l'écriture : ce fichier n'a plus de raison d'être.
          wanted = this.row(projectId)?.folder === row.folder && this.minutesToWrite(projectId).some((w) => w.id === m.id);
          if (wanted) this.s.db.run('INSERT OR REPLACE INTO project_folder_minutes (minutes_id, project_id, meeting_id, file_name, sha256) VALUES (?, ?, ?, ?, ?)', m.id, projectId, m.meetingId, name, sha256);
        });
        bound.add(nameKey(name));
        if (wanted) continue;
        if (!same) await within(unlink(join(root, name))).catch(() => undefined);
        return true;
      }
      return finished;
    } finally {
      await rm(directory, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  /** Premier de ces fichiers qui a ce contenu. */
  private async sameContent(root: string, names: readonly string[], sha256: string): Promise<string | null> {
    for (const name of names) if ((await contentOf(join(root, name)).catch(() => null))?.sha256 === sha256) return name;
    return null;
  }

  /** Dossier retrouvé ailleurs, peut-être une copie plus ancienne : les comptes rendus qui n'y sont sous aucun nom seront réécrits. */
  private async forgetAbsentMinutes(projectId: string): Promise<void> {
    const row = this.row(projectId);
    if (row === null) return;
    const root = join(row.folder, PROJECT_FOLDER_DIRS.minutes);
    const names = await within(readdir(root)).catch((e: unknown) => (isAbsent(e) ? [] : null));
    if (names === null) return;
    const keys = new Set(names.map(nameKey));
    for (const m of this.s.db.all<{ id: string; name: string; sha256: string }>('SELECT minutes_id AS id, file_name AS name, sha256 FROM project_folder_minutes WHERE project_id = ?', projectId)) {
      if (keys.has(nameKey(m.name)) || (await this.sameContent(root, names, m.sha256)) !== null) continue;
      await this.access.write(() => this.s.db.run('DELETE FROM project_folder_minutes WHERE minutes_id = ?', m.id));
    }
  }

  /* ------------------------------------------------------------------ Effacement définitif (dans la transaction de l'appelant) */

  /** Projet effacé : la fiche, « .project-os » et les fichiers suivis seront retirés du dossier. */
  purgeProject(projectId: string): number {
    const target = this.row(projectId) ?? this.moves.row(projectId);
    const files = this.s.db.all<{ dir: string; file_name: string; other: string | null }>('SELECT dir, file_name, other FROM project_folder_files WHERE project_id = ?', projectId);
    const planned = this.s.db.all<{ dir: string; file_name: string; other: string | null }>("SELECT dir, file_name, other FROM project_folder_move_files WHERE project_id = ? AND state <> 'planned'", projectId);
    const minutes = this.s.db.all<{ dir: string; file_name: string; other: null }>("SELECT 'minutes' AS dir, file_name, NULL AS other FROM project_folder_minutes WHERE project_id = ?", projectId);
    if (target !== null) this.access.noteRemoval(target, [...files, ...planned, ...minutes], true);
    this.access.removeAsides(this.s.db.all<{ path: string }>('SELECT path FROM project_folder_asides WHERE project_id = ?', projectId));
    let rows = 0;
    for (const table of ['project_folder_move_files', 'project_folder_moves', 'project_folder_files', 'project_folder_traces', 'project_folder_asides', 'project_folder_minutes', 'project_folders']) {
      rows += this.s.db.run(`DELETE FROM ${table} WHERE project_id = ?`, projectId).changes;
    }
    return rows;
  }

  /** Éléments effacés de la corbeille : leurs fichiers seront retirés du dossier. */
  purgeItems(projectId: string, itemIds: readonly string[]): void {
    const target = this.row(projectId);
    const files: { dir: string; file_name: string; other: string | null }[] = [];
    for (const id of itemIds) {
      const like = `files/%/${id}/%`;
      files.push(...this.s.db.all<(typeof files)[number]>('SELECT dir, file_name, other FROM project_folder_files WHERE project_id = ? AND rel LIKE ?', projectId, like));
      this.s.db.run('DELETE FROM project_folder_files WHERE project_id = ? AND rel LIKE ?', projectId, like);
      this.access.removeAsides(this.s.db.all<{ path: string }>('SELECT path FROM project_folder_asides WHERE project_id = ? AND rel LIKE ?', projectId, like));
      this.s.db.run('DELETE FROM project_folder_asides WHERE project_id = ? AND rel LIKE ?', projectId, like);
      files.push(...this.s.db.all<(typeof files)[number]>("SELECT 'minutes' AS dir, file_name, NULL AS other FROM project_folder_minutes WHERE project_id = ? AND meeting_id = ?", projectId, id));
      this.s.db.run('DELETE FROM project_folder_minutes WHERE project_id = ? AND meeting_id = ?', projectId, id);
    }
    if (target !== null && files.length > 0) this.access.noteRemoval(target, files, false);
  }

  /** Dernier compte qui y a déposé une copie, d'après un fichier en clair que chacun peut changer : un avis, jamais une preuve. */
  private async lastHolder(folder: string, folderId: string): Promise<string> {
    const bytes = await within(readSmall(join(folder, PROJECT_FOLDER_DIRS.app, PROJECT_HOLDER_FILE), PROJECT_HOLDER_MAX_BYTES), SHARED_FOLDER_RULES.probeMs).catch(() => null);
    const holder = bytes instanceof Buffer ? parseProjectHolder(bytes) : null;
    return holder?.folderId === folderId ? `« ${holder.account} » y a écrit le ${formatDateFr(toIsoDate(new Date(holder.at)))}. ` : '';
  }

  /**
   * « Retrouver le dossier… ». Même fiche que celle connue : seul le chemin change, rien n'est écrit dans le dossier. Projet revenu
   * dans l'Espace de travail (restauration), ou dossier tenu par un autre Espace de travail : le dossier est repris sous un nouvel
   * identifiant, ce qui le retire à l'autre. Un projet rangé dans l'Espace de travail y est alors déplacé : les fichiers déjà dans le
   * dossier sont rattachés, pas recopiés.
   */
  relocate(projectId: string, folderPath: string, takeOver: boolean): Promise<ProjectFolderState> {
    return this.exclusive(projectId, async () => {
      this.refuseStartedMove(projectId);
      const folder = this.absolute(folderPath);
      const before = this.row(projectId);
      if (before === null) await this.moves.refuseOpened(this.moves.openable(projectId, 'out'));
      const { marker: found, real } = await this.assess(projectId, folder);
      if (found === null) throw refuse('noMarker', `Ce dossier n’a pas de fiche « ${PROJECT_FOLDER_MARKER} » : ce n’est pas le dossier d’un projet. Montrez le dossier qui la contient.`, { folder });
      if (found.projectId !== projectId) throw refuse('otherProject', `Ce dossier est celui d’un autre projet, « ${found.projectName} ». Montrez celui de ce projet.`, { folder });
      const known = before !== null && isExpected(found, this.access.expected(before));
      if (!known && !takeOver) {
        if (found.workspaceId !== this.s.info.id) {
          throw refuse('otherWorkspace', `Ce dossier sert à un autre Espace de travail. ${await this.lastHolder(folder, found.folderId)}Si vous le reprenez, l’autre ne pourra plus s’en servir.`, { folder }, 'CONFLICT');
        }
        // Même endroit que le dossier connu : une reprise a été coupée entre la fiche et l'inscription, elle s'achève ici.
        if (before !== null && ![folder, real].some((p) => relationOf(p, before.folder) === 'same' || relationOf(p, before.real_folder) === 'same')) {
          throw refuse('otherFolder', 'Ce dossier est bien celui de ce projet, mais pas le dernier choisi. Vous pouvez le reprendre à la place du dernier.', { folder }, 'CONFLICT');
        }
      }
      this.stillSame(projectId, before);
      const marker = known ? found : this.marker(projectId, newId());
      if (!known) await this.putMarker(folder, marker, found, ALL_DIRS);
      this.stillSame(projectId, before);
      this.access.accept({ folder_id: marker.folderId, folder, real_folder: real });
      if (before === null) {
        this.moves.begin({ project_id: projectId, direction: 'out', rebind: 1, folder_id: marker.folderId, folder, real_folder: real, created_dirs: JSON.stringify(ALL_DIRS) });
        await this.moves.run(projectId);
        await this.forgetAbsentMinutes(projectId);
        return this.state(projectId);
      }
      const now = this.s.now();
      this.s.tx(() => {
        this.refuseOtherProject(projectId, [folder, real]);
        this.s.db.run('UPDATE project_folders SET folder_id = ?, folder = ?, real_folder = ?, located_at = ? WHERE project_id = ?', marker.folderId, folder, real, now, projectId);
        // Retraits en attente dans ce même dossier : ils suivent sa nouvelle place.
        if (known) this.s.db.run('UPDATE project_folder_removals SET folder = ?, real_folder = ? WHERE of_project = ? AND folder_id = ?', folder, real, projectId, marker.folderId);
        this.trace(projectId, 'projectfolder.relocated', known ? 'Dossier du projet retrouvé' : 'Dossier du projet repris');
      });
      this.access.forget(projectId);
      if (relationOf(folder, before.folder) !== 'same') await this.forgetAbsentMinutes(projectId);
      return this.state(projectId, true);
    });
  }

  /**
   * Dossier perdu (disque détruit, partage supprimé) : le projet revient dans l'Espace de travail sans lui. Chaque document repart de sa
   * dernière version enregistrée. Un dossier qui se lit encore est refusé : « Ramener » y garde aussi les dernières modifications.
   */
  recover(projectId: string): Promise<ProjectFolderState> {
    return this.exclusive(projectId, async () => {
      this.refuseReadOnly(projectId);
      this.refuseStartedMove(projectId);
      const row = this.row(projectId);
      if (row === null) throw new PosError('NOT_FOUND', `Ce projet est déjà rangé dans l’Espace de travail. ${UNCHANGED}`);
      const cause = await this.access.probe(row, false);
      // Jamais contacté : on ne sait pas s'il est perdu, et ses dernières modifications y sont peut-être.
      if (cause === 'otherStation') throw refuseCause(cause, row.folder);
      if (!blocksReading(cause)) throw new PosError('CONFLICT', 'Le dossier de ce projet répond. Choisissez « Ramener dans l’Espace de travail » : vos dernières modifications y seront gardées.');
      // Pièces jointes : leur contenu d'origine est gardé dans l'Espace de travail ; elles y reprennent leur place.
      const lost: string[] = [];
      for (const f of trackedFiles(this.s, projectId)) {
        const target = join(this.s.info.directory, ...f.rel.split('/'));
        if (f.of !== 'attachment' || existsSync(target)) continue;
        this.access.requireOwned();
        const original = await this.originalOf(f);
        if (original === null) {
          lost.push(f.label);
          continue;
        }
        await mkdir(dirname(target), { recursive: true });
        await copyChecked(original, `${target}.${newId()}${TEMP_SUFFIX}`, target);
      }
      this.stillSame(projectId, row);
      this.s.tx(() => {
        // Les noms des fichiers restent connus : un dossier qui revient est rattaché sans rien recopier.
        this.s.db.run('DELETE FROM project_folders WHERE project_id = ?', projectId);
        this.trace(projectId, 'projectfolder.recovered', 'Projet repris dans l’Espace de travail depuis les dernières versions, sans son dossier');
        if (lost.length > 0) this.trace(projectId, 'projectfolder.recovered', `${plural(lost.length, 'pièce jointe perdue avec le dossier', 'pièces jointes perdues avec le dossier')} : ${listed(lost)}`);
      });
      this.access.forget(projectId);
      return this.state(projectId);
    });
  }

  /** « Utiliser ce dossier » : la personne reconnaît, sur ce poste, le dossier écrit dans la base. Il est ensuite contrôlé comme un autre. */
  accept(projectId: string): Promise<ProjectFolderState> {
    return this.exclusive(projectId, async () => {
      const row = this.row(projectId) ?? this.moves.row(projectId);
      if (row === null) throw new PosError('NOT_FOUND', `Ce projet est rangé dans l’Espace de travail : il n’a pas de dossier à accepter. ${UNCHANGED}`);
      this.access.accept(row);
      this.access.forget(projectId);
      // Retraits demandés avant cet accord.
      void this.access.finishRemovals().catch(() => undefined);
      return this.state(projectId, true);
    });
  }

  /** « Remettre la fiche » : seulement dans le dossier connu du projet, et seulement si aucune fiche n'y est. */
  restoreMarker(projectId: string): Promise<ProjectFolderState> {
    return this.exclusive(projectId, async () => {
      const row = this.row(projectId);
      if (row === null) throw new PosError('NOT_FOUND', `Ce projet est rangé dans l’Espace de travail : il n’a pas de fiche. ${UNCHANGED}`);
      const { cause } = await this.state(projectId);
      if (cause !== 'noMarker') {
        if (cause === null || cause === 'noWrite' || cause === 'full' || cause === 'notAFolder') throw refuse('markerPresent', 'La fiche de ce dossier est déjà là.', { folder: row.folder }, 'CONFLICT');
        throw refuseCause(cause, row.folder);
      }
      await this.assess(projectId, row.folder);
      this.stillSame(projectId, row);
      await this.putMarker(row.folder, this.marker(projectId, row.folder_id), null);
      this.stillSame(projectId, row);
      this.s.tx(() => this.trace(projectId, 'projectfolder.marker_restored', 'Fiche du dossier du projet remise'));
      return this.state(projectId, true);
    });
  }

  /** Journal de l'Espace de travail : jamais le chemin (il ne vaut que sur ce poste et peut porter un nom de compte). */
  private trace(projectId: string, action: string, summary: string): void {
    this.s.record({ projectId: null, entityKind: 'workspace', entityId: this.s.info.id, action, data: { projectId, summary } });
  }
}
