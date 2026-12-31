/**
 * Dossiers de projet (D-485) : où est rangé chaque projet, choix d'un dossier, « Retrouver le dossier… », « Remettre la fiche ».
 *
 * Tout accès au dossier passe par le programme à part (`shared/folders.ts`) ; la base n'est touchée qu'après, dans une transaction courte, une
 * fois l'état relu : l'Espace de travail a pu être fermé, ou le projet changer, pendant l'attente.
 *
 * Limites écrites : un dossier de projet situé **sous** le dossier choisi et inconnu de cet Espace de travail n'est pas cherché (il
 * faudrait parcourir tout le dossier) ; un dossier de l'application remplacé par un lien entre le contrôle et l'écriture est suivi ;
 * la garde des chemins (`app/path-grants.ts`) lit elle-même, sans délai, le chemin réel d'un dossier que la personne vient de
 * choisir : un lecteur qui se coupe à cet instant peut faire attendre. Deux copies du même Espace de travail faites à la main (sans
 * Project OS) ont la même identité : elles se servent toutes deux du dossier, rien ne permet de les distinguer.
 */
import { createHash } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from '../../util/fs';
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { PosError, type ErrorCode } from '../../../core/contracts/errors';
import { markerTeam, PROJECT_FOLDER_CAUSES, PROJECT_FOLDER_MARKER, PROJECT_FOLDER_DIRS, PROJECT_FOLDER_FORMAT, PROJECT_FOLDER_VERSION, PROJECT_FOLDER_VERSION_ALONE, type ProjectFolderCause, type ProjectFolderCheck, type ProjectFolderDir, type ProjectFolderFileIssue, type ProjectFolderFormer, type ProjectFolderMarker, type ProjectFolderRefusal, type ProjectFolderState } from '../../../core/contracts/project-folder';
import { parseProjectHolder, PROJECT_HOLDER_FILE, PROJECT_HOLDER_MAX_BYTES } from '../../../core/contracts/project-copy';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { newId } from '../../../core/domain/ids';
import { plural } from '../../../core/domain/text';
import { awayFromQueue, inBackground } from '../../shared/call-place';
import { contentOf, copyChecked } from '../../shared/files-io';
import { isExpected } from '../../shared/folder-probe';
import type { SharedFolders } from '../../shared/folders';
import type { FolderLook, GestureArgs, GestureName, GestureResult } from '../../shared/gestures';
import { locationOf } from '../../shared/location';
import { codeOf } from '../../shared/marker';
import { SHARED_FOLDER_RULES } from '../../shared/rules';
import { temporaryFolder } from '../../util/private-dir';
import { presentSync, temporaryFor } from '../../util/temp-files';
import { realPathOf } from '../../util/paths';
import { refuseBroadFolder } from '../../util/system-folders';
import { isUnproven } from '../../workspace/awaited-contents';
import { documentsFolderOf, sharedDocumentPath } from '../../workspace/integrity';
import type { WorkspaceSession } from '../../workspace/session';
import { detectSyncedFolder } from '../backup/synced-folder';
import { isMadeBy } from '../team/changes/register';
import { myRights } from '../team/rights/gate';
import { pendingWritesOf } from '../../workspace/pending-writes';
import { folderSourcesOf, projectFolderOverlapping, type ValidatedMinutes } from '../../workspace/project-folders';
import { teamOfProject } from '../../workspace/shared-projects';
import { relationOf } from '../../util/folder-relation';
import { blocksReading, FolderAccess, type FolderRow } from './access';
import { bindFiles, type BoundFile } from './bind';
import { listed, FolderMoves, type MoveRow } from './move';
import { freeName, nameKey } from './names';
import { isAltered, keptContentsOf } from '../../workspace/kept-contents';
import { FolderDrawings } from './drawings';
import { FolderTogether, TOGETHER_TIMES } from './together';
import { trackedFiles, type TrackedFile } from './tracked';

/** Dossier contrôlé : ce qui est rendu à l'écran, son chemin réel, et sa fiche s'il en a une. */
interface Assessed {
  check: ProjectFolderCheck;
  real: string;
  marker: ProjectFolderMarker | null;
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

const refuseNoMarker = (folder: string) => refuse('noMarker', `Ce dossier n’a pas de fiche « ${PROJECT_FOLDER_MARKER} » : ce n’est pas le dossier d’un projet. Montrez le dossier qui la contient.`, { folder });

/** Dossier d'un projet montré par la personne, tel que sa fiche le décrit. */
export interface ShownFolder {
  folder: string;
  real: string;
  marker: ProjectFolderMarker;
}

export class ProjectFolderService {
  private readonly busy = new Set<string>();

  readonly access: FolderAccess;
  private readonly moves: FolderMoves;
  private readonly together: FolderTogether;
  private readonly drawings: FolderDrawings;

  constructor(
    private readonly s: WorkspaceSession,
    private readonly shared: SharedFolders,
  ) {
    this.access = new FolderAccess(s, shared);
    this.drawings = new FolderDrawings(this.access);
    this.moves = new FolderMoves(this.access, this.drawings, {
      requireOpen: () => this.requireOpen(),
      register: (row) => this.registerMove(row),
      trace: (projectId, action, summary) => this.trace(projectId, action, summary),
    });
    this.together = new FolderTogether(this.access, {
      isBusy: (projectId) => this.busy.has(projectId) || this.moves.row(projectId) !== null,
      nameTeam: async (row) => {
        const marker = this.marker(row.project_id, row.folder_id);
        await this.putMarker(row.folder, marker, marker);
        return marker;
      },
    });
    this.access.onMinutes = (projectId) => {
      this.writeMinutes(projectId);
      this.together.soon(projectId);
    };
    this.access.beforeUse = (projectId) => this.together.beforeUse(projectId);
    this.access.openedIn = (projectId) => this.together.openedIn(projectId);
    s.onChange((notices) => {
      for (const projectId of new Set(notices.map((n) => n.projectId))) {
        if (projectId === null) continue;
        this.together.soon(projectId);
        if (this.access.hasFolder(projectId) && this.drawings.mayTry(projectId) && this.drawings.due(projectId).length > 0) this.writeSoon(projectId);
      }
    });
  }

  /** Dit de qui est la copie chiffrée du projet, et si une équipe se sert du dossier. */
  private holding(row: FolderRow | null, projectId: string): Pick<ProjectFolderState, 'shared' | 'teamFolder' | 'keeper'> {
    return { shared: teamOfProject(this.s.db, projectId) !== null, teamFolder: row !== null && row.team !== null, keeper: row === null || row.kept === 1 };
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
    return { projectId, status: 'workspace', cause: null, message: null, folder: null, chosenAt: null, locatedAt: null, move: this.moveState(projectId), former: this.former(projectId), lastBackup: null, removalsPending: false, minutesWaiting: 0, ...this.holding(null, projectId) };
  }

  list(write = false): Promise<ProjectFolderState[]> {
    const rows = this.access.rows();
    // Tous les contrôles ensemble, hors de la file : la base n'est relue qu'une fois le dernier rendu.
    return awayFromQueue(() => Promise.all(rows.map((row) => this.access.probe(row, write)))).then((causes) => {
      this.requireOpen();
      return rows.map((row, i) => this.described(row, causes[i]!));
    });
  }

  private async probed(row: FolderRow, write: boolean): Promise<ProjectFolderState> {
    const cause = await this.access.probe(row, write);
    this.requireOpen();
    // Ce contrôle a pu apprendre qu'un collègue se charge de la copie, et le noter.
    return this.described(this.row(row.project_id) ?? row, cause);
  }

  private described(row: FolderRow, cause: ProjectFolderCause | null): ProjectFolderState {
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
      removalsPending: this.s.db.all<{ id: string }>('SELECT id FROM project_folder_removals WHERE of_project = ?', row.project_id).length > 0,
      ...this.holding(row, row.project_id),
    };
  }

  /** Comptes rendus validés pas encore écrits dans le dossier ; s'il répond, leur écriture repart. */
  private waitingMinutes(projectId: string, cause: ProjectFolderCause | null): number {
    const waiting = this.minutesToWrite(projectId).length;
    if ((waiting > 0 || this.drawings.due(projectId).length > 0) && !blocksReading(cause)) this.writeSoon(projectId);
    return waiting;
  }

  private writeSoon(projectId: string): void {
    inBackground(() => setImmediate(() => this.writeMinutes(projectId)));
  }

  private moveState(projectId: string) {
    return this.moves.state(projectId, this.busy.has(projectId));
  }

  /** Trace laissée par une sauvegarde : ce projet avait son dossier. */
  private former(projectId: string): ProjectFolderFormer | null {
    const t = this.s.db.get<{ folder_name: string; taken: number; saved_at: string }>('SELECT folder_name, taken, saved_at FROM project_folder_traces WHERE project_id = ?', projectId);
    if (t === undefined) return null;
    const absent = trackedFiles(this.s, projectId).filter((f) => {
      try {
        return !presentSync(sharedDocumentPath(this.s.db, this.s.info.directory, f.rel));
      } catch {
        return false; // l'emplacement ne répond pas : rien ne dit que le fichier manque
      }
    });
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
      if (readable && path !== undefined && (await this.absent(row, path))) out.push({ ...issue, kind: 'missing', other: null });
      if (known.other !== null) out.push({ ...issue, kind: 'twoContents', other: known.other });
    }
    return out;
  }

  private async absent(row: FolderRow, path: string): Promise<boolean> {
    const file = { root: dirname(path), name: basename(path) };
    const answer = await this.shared.run(locationOf(row.real_folder), row.folder, 'present', file, { silenceMs: SHARED_FOLDER_RULES.probeMs }).catch(() => null);
    return answer !== null && 'value' in answer && !answer.value;
  }

  /* ------------------------------------------------------------------ Contrôle d'un dossier montré par la personne */

  /**
   * Geste sur un dossier montré ; un emplacement muet devient un refus. Son emplacement réel n'est pas encore connu : le geste a son
   * propre programme, pour ne rien bloquer d'autre. `writes` : un silence ne permet plus de dire que rien n'est écrit.
   */
  private async shown<N extends GestureName>(folder: string, name: N, args: GestureArgs<N>, writes = false): Promise<GestureResult<N>> {
    const answer = await this.shared.run(`montre:${folder}`, folder, name, args, { silenceMs: SHARED_FOLDER_RULES.gestureMs });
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

  /** Contrôles communs au choix, à « Retrouver le dossier… » et à la reprise (`of` nul : le projet est celui de la fiche). N'écrit rien. */
  private async assess(of: string | null, folder: string): Promise<Assessed> {
    const seen = await this.shown(folder, 'look', { folder, workspace: this.s.info.directory });
    if ('absent' in seen) throw refuseCause(seen.absent, folder);
    const { real, dirs, marker } = seen;
    refuseBroadFolder(folder, 'le dossier d’un projet', UNCHANGED, { allowRoot: true, real });
    const projectId = of ?? (marker?.kind === 'ok' ? marker.marker.projectId : null);
    if (projectId === null && marker === null) throw refuseNoMarker(folder);
    if (projectId !== null) await this.refuseOverlap(projectId, folder, seen);
    if (dirs.blocked !== null) throw refuse('subfolder', `Dans ce dossier, « ${dirs.blocked} » est un fichier ou un lien. Renommez-le, ou choisissez un autre dossier.`, { folder, name: dirs.blocked });
    if (marker?.kind === 'newer') throw refuse('markerNewer', PROJECT_FOLDER_CAUSES.markerNewer.message, { folder });
    if (marker?.kind === 'damaged') throw refuse('markerDamaged', `La fiche « ${PROJECT_FOLDER_MARKER} » de ce dossier est illisible. Choisissez un autre dossier.`, { folder });
    return {
      check: {
        folder,
        network: seen.network,
        // Le chemin réel est déjà connu : ce relevé ne lit que les réglages du poste.
        syncedBy: detectSyncedFolder(folder, { resolve: (p) => (p === folder ? real : realPathOf(p)) })?.service ?? null,
        notEmpty: !seen.empty,
        existingDirs: dirs.existing,
      },
      real,
      marker: marker?.marker ?? null,
    };
  }

  /** Refuse un dossier qui recoupe l'Espace de travail, le dossier des documents ou le dossier d'un autre projet. */
  private async refuseOverlap(projectId: string, folder: string, { real, workspaceReal, aroundWorkspace, inside }: Exclude<FolderLook, { absent: unknown }>): Promise<void> {
    const relation = (...others: string[]) => {
      const found = [folder, real].flatMap((mine) => others.map((other) => relationOf(mine, other)));
      return found.find((r) => r !== 'apart') ?? 'apart';
    };
    const toWorkspace = relation(this.s.info.directory, workspaceReal);
    if (toWorkspace === 'contains') throw refuse('containsWorkspace', 'Ce dossier contient l’Espace de travail. Choisissez un dossier situé ailleurs.', { folder });
    if (toWorkspace !== 'apart') throw refuse('insideWorkspace', 'Ce dossier se trouve dans l’Espace de travail. Choisissez un dossier situé ailleurs.', { folder });
    // Dossier des documents commun (D-33) : il peut être sur un serveur coupé, son chemin réel est demandé à part.
    this.requireOpen();
    const documents = documentsFolderOf(this.s.db);
    if (documents !== null && relation(documents, await this.realWithin(documents)) !== 'apart') {
      throw refuse('documentsFolder', 'Ce dossier recoupe le dossier des documents de l’Espace de travail. Choisissez un dossier situé ailleurs.', { folder });
    }
    this.refuseOtherProject(projectId, [folder, real]);
    // Même dossier atteint par un autre chemin (partage de ce poste, second lecteur), ou d'un autre Espace de travail : les dossiers
    // au-dessus ont été regardés à la recherche d'une fiche ou d'un Espace de travail, et comparés eux-mêmes, pas par leurs noms.
    if (aroundWorkspace) throw refuse('containsWorkspace', 'Ce dossier contient l’Espace de travail. Choisissez un dossier situé ailleurs.', { folder });
    if (inside === 'workspace') throw refuse('insideWorkspace', 'Ce dossier se trouve dans un Espace de travail. Choisissez un dossier situé ailleurs.', { folder });
    if (inside === 'project') throw refuse('overlapsProject', 'Ce dossier se trouve dans le dossier d’un projet. Choisissez un dossier situé ailleurs.', { folder });
  }

  private refuseOtherProject(projectId: string, paths: readonly string[]): void {
    this.requireOpen();
    const other = projectFolderOverlapping(this.s.db, paths, projectId);
    if (other) throw refuse('overlapsProject', `Ce dossier recoupe celui du projet « ${other.name} ». Choisissez un dossier situé ailleurs.`, { folder: paths[0], otherProjectId: other.projectId });
  }

  /** Chemin réel d'un autre dossier réglé ; son texte s'il ne répond pas vite. */
  private async realWithin(folder: string): Promise<string> {
    const answer = await this.shared.run(`montre:${folder}`, folder, 'realPaths', { paths: [folder] }, { silenceMs: SHARED_FOLDER_RULES.realPathMs }).catch(() => null);
    return answer !== null && 'value' in answer ? answer.value[0]! : folder;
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
  private exclusive<T>(projectId: string, gesture: () => Promise<T>): Promise<T> {
    this.s.projects.get(projectId);
    return this.alone(projectId, gesture);
  }

  private async alone<T>(projectId: string, gesture: () => Promise<T>): Promise<T> {
    if (this.s.inBatch || this.busy.has(projectId)) throw new PosError('CONFLICT', `Un autre geste est en cours sur ce projet : réessayez dans un instant. ${UNCHANGED}`);
    this.busy.add(projectId);
    try {
      await awayFromQueue(() => Promise.all([this.depositing.get(projectId), this.together.finished(projectId)]));
      return await gesture();
    } finally {
      this.busy.delete(projectId);
      this.writeMinutes(projectId);
      this.together.soon(projectId);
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

  private marker(projectId: string, folderId: string, teamId = teamOfProject(this.s.db, projectId)): ProjectFolderMarker {
    return {
      format: PROJECT_FOLDER_FORMAT,
      ...(teamId === null ? { formatVersion: PROJECT_FOLDER_VERSION_ALONE } : { formatVersion: PROJECT_FOLDER_VERSION, teamId }),
      folderId,
      projectId,
      projectName: this.s.projects.get(projectId).name.slice(0, 500) || '—',
      workspaceId: this.s.info.id,
      createdAt: this.s.now(),
    };
  }

  /** Écrit la fiche puis la relit. Le dossier peut avoir changé depuis son contrôle : `expected` est la fiche que l'on remplace. */
  private async putMarker(folder: string, marker: ProjectFolderMarker, expected: ProjectFolderMarker | null, dirs: readonly ProjectFolderDir[] = ['app']): Promise<void> {
    try {
      this.access.requireOwned();
      const refused = await this.shown(folder, 'prepareDirs', { folder, dirs }, true);
      if (refused !== null && 'refused' in refused) throw refuseCause(refused.refused, folder);
      if (refused !== null) throw refuse('subfolder', `Dans ce dossier, « ${refused.blocked} » est un fichier ou un lien. Renommez-le, puis réessayez.`, { folder });
      this.access.requireOwned();
      const put = await this.shown(folder, 'putMarker', { folder, marker, replacing: expected && { folderId: expected.folderId, workspaceId: expected.workspaceId } }, true);
      if (put === 'changed') throw refuse('markerPresent', 'La fiche de ce dossier vient de changer. Recommencez.', { folder }, 'CONFLICT');
      if (put === 'unreadable') throw new Error('fiche relue différente');
    } catch (e) {
      if (PosError.is(e)) throw e;
      if (codeOf(e) === 'EEXIST') throw refuse('markerPresent', 'Ce dossier vient de recevoir une fiche. Recommencez.', { folder }, 'CONFLICT');
      throw new PosError('INTERNAL', 'La fiche du dossier n’a pas pu être écrite. Vérifiez l’accès au dossier, puis recommencez.', { folder, code: codeOf(e) });
    }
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
    // La fiche ne nomme pas encore l'équipe : un collègue rattaché avant la fin perdrait tout si ce choix était annulé.
    const marker = this.marker(projectId, newId(), null);
    // Avant d'écrire dans le dossier : si le disque des réglages est plein, rien n'y reste et le même geste se refait (D-1404).
    this.access.accept({ folder_id: marker.folderId, folder, real_folder: real });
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
      'INSERT INTO project_folders (project_id, folder_id, folder, real_folder, chosen_at, located_at, created_dirs, kept, team) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      row.project_id, row.folder_id, row.folder, row.real_folder, now, row.rebind === 1 ? now : null, row.created_dirs, row.kept, row.rebind === 1 ? row.team : null,
    );
    this.trace(row.project_id, row.rebind === 1 ? 'projectfolder.relocated' : 'projectfolder.attached', row.rebind === 1 ? 'Dossier du projet repris' : 'Projet rangé dans son propre dossier');
  }

  /** Un enregistrement coupé attend encore sur les fichiers de ce projet : déplacés maintenant, ils emporteraient ce que la base n'a pas retenu. */
  private async refuseWaiting(projectId: string): Promise<void> {
    if (!(await pendingWritesOf(this.s).stillHolds((l) => l.kind !== 'relay' && l.about?.projects.includes(projectId) === true))) return;
    throw new PosError('CONFLICT', `Un enregistrement coupé attend encore sur un fichier de ce projet. Fermez les documents ouverts, puis réessayez. ${UNCHANGED}`);
  }

  /** Documents modifiés dans le dossier quitté et pas encore enregistrés : ils n'y seraient plus relevés. Dossier injoignable : rien à lire, la personne est prévenue. */
  private async refuseUnsaved(projectId: string, row: FolderRow): Promise<void> {
    if (blocksReading(await this.access.probe(row, false))) return;
    const unsaved: string[] = [];
    for (const f of trackedFiles(this.s, projectId)) {
      const path = f.dormant || f.of !== 'document' ? undefined : this.access.placeOf(f.rel)?.path;
      if (path === undefined || (await this.absent(row, path))) continue;
      let kept = false;
      for (const { sha256 } of [...f.versions].reverse()) kept ||= (await this.access.ask(row, 'sameContent', { root: dirname(path), among: [basename(path)], sha256 })) !== null;
      if (!kept) unsaved.push(f.label);
    }
    if (unsaved.length > 0) throw refuse('unsavedFiles', `Des documents de l’ancien dossier ont changé sans être enregistrés : ${listed(unsaved)}. Ouvrez leur fiche dans Project OS, puis réessayez.`, { unsaved }, 'CONFLICT');
  }

  /** Garder la copie d'un projet partagé, c'est aussi enregistrer ce qui change dans son dossier : il faut pouvoir modifier ses documents. */
  private refuseReader(projectId: string): void {
    if (myRights(this.s, projectId)?.rights.documents !== 'read') return;
    throw new PosError('CONFLICT', `Vous consultez les documents de ce projet sans pouvoir les modifier. Demandez à un collègue qui le peut de garder la copie du projet. ${UNCHANGED}`);
  }

  private refuseStartedMove(projectId: string): void {
    if (this.moves.row(projectId) !== null) throw refuse('moveStarted', 'Un déplacement est déjà commencé pour ce projet. Reprenez-le ou annulez-le.', {}, 'CONFLICT');
  }

  /** « Choisir le dossier de ce projet… » : prépare le dossier, copie, contrôle, bascule. */
  move(projectId: string, folderPath: string): Promise<ProjectFolderState> {
    return this.exclusive(projectId, async () => {
      this.refuseReadOnly(projectId);
      this.refuseReader(projectId);
      this.refuseStartedMove(projectId);
      this.refuseSecondFolder(projectId);
      await this.refuseWaiting(projectId);
      await this.moves.refuseOpened(this.moves.openable(projectId, 'out'), null);
      const { folder, real, marker, created } = await this.prepare(projectId, folderPath);
      this.moves.begin({ project_id: projectId, direction: 'out', rebind: 0, folder_id: marker.folderId, folder, real_folder: real, created_dirs: JSON.stringify(created), team: teamOfProject(this.s.db, projectId) });
      await this.moves.run(projectId);
      await this.together.openToTeam(projectId);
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
      await this.refuseWaiting(projectId);
      await this.moves.refuseOpened(this.moves.openable(projectId, 'back'), row);
      // Dit avant de commencer : un déplacement commencé empêcherait « Retrouver le fichier… ».
      const missing = (await this.issues(projectId)).filter((i) => i.kind === 'missing').map((i) => i.label);
      if (missing.length > 0) throw refuse('fileMissing', `Des fichiers sont introuvables dans le dossier : ${listed(missing)}. Retrouvez-les ou recréez-les d’abord.`, { missing });
      this.stillSame(projectId, row);
      this.moves.begin({ project_id: projectId, direction: 'back', rebind: 0, folder_id: row.folder_id, folder: row.folder, real_folder: row.real_folder, created_dirs: row.created_dirs, kept: row.kept, team: row.team });
      await this.moves.run(projectId);
      return this.state(projectId);
    });
  }

  /** Reprend un déplacement commencé, là où il s'est arrêté. */
  resume(projectId: string): Promise<ProjectFolderState> {
    return this.exclusive(projectId, async () => {
      if (this.moves.row(projectId) === null) throw new PosError('NOT_FOUND', 'Aucun déplacement n’est commencé pour ce projet.');
      await this.moves.run(projectId);
      await this.together.openToTeam(projectId);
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
    if (!this.s.isClosed) for (const row of this.access.rows()) this.together.soon(row.project_id);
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
      if (!(await this.absent(row, place.path))) throw refuse('fileMissing', 'Ce fichier est à sa place.', {}, 'CONFLICT');
      const [root, real] = (await this.shown(filePath, 'realPaths', { paths: [place.root, filePath] })) as [string, string];
      const rel = relative(root, real);
      if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) {
        throw refuse('fileNotInFolder', `Ce fichier n’est pas dans « ${basename(place.root)} », dans le dossier du projet. Remettez-le à cet endroit, puis montrez-le.`, { filePath });
      }
      if (extname(rel).toLowerCase() !== extname(place.path).toLowerCase()) throw refuse('fileNotInFolder', `Ce fichier n’est pas du même type que l’original (${extname(place.path)}).`, { filePath });
      const fileName = rel.split(sep).join('/');
      const taken = this.s.db.all<{ name: string }>('SELECT file_name AS name FROM project_folder_files WHERE project_id = ? AND rel <> ? AND dir = (SELECT dir FROM project_folder_files WHERE rel = ?)', found.projectId, found.rel, found.rel);
      if (taken.some((t) => nameKey(t.name) === nameKey(fileName))) throw refuse('fileNotInFolder', 'Ce fichier est déjà celui d’un autre élément de ce projet.', { filePath });
      if ((await this.access.ask(row, 'content', { root, name: fileName }).catch(() => null)) === null) throw refuse('notReachable', 'Ce fichier ne peut pas être lu.', { filePath }, 'NOT_FOUND');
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
      const written = await this.withOriginal(file, (source) => this.access.replace(file.rel, source));
      if (!written) throw new PosError('NOT_FOUND', 'Le contenu d’origine de cette pièce jointe n’est plus dans l’Espace de travail, ou il est abîmé. Rien n’a été écrit.');
      return { fileName: basename(this.access.placeOf(file.rel)!.path) };
    });
  }

  /**
   * Prête le contenu d'origine d'une pièce jointe, relu et reconnu : mis de côté par un déplacement, sinon gardé par l'application. Faux s'il
   * n'est plus là, ou s'il est abîmé.
   */
  private async withOriginal(file: TrackedFile, use: (source: string) => Promise<unknown>): Promise<boolean> {
    const { sha256, by } = file.versions[0]!;
    if (isUnproven(this.s.db, { sha256, by })) return false;
    for (const aside of this.s.db.all<{ path: string }>('SELECT path FROM project_folder_asides WHERE rel = ?', file.rel)) {
      const path = join(this.s.info.directory, ...aside.path.split('/'));
      if ((await contentOf(path).catch(() => null))?.sha256 !== sha256) continue;
      await use(path);
      return true;
    }
    const kept = keptContentsOf(this.s.db);
    if (!kept?.find(sha256)) return false;
    try {
      await kept.lend({ sha256, fileName: file.wanted }, use);
      return true;
    } catch (e) {
      if (isAltered(e)) return false;
      throw e;
    }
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

  /** Dossier tenu à plusieurs : comptes rendus d'un collègue, et depuis quand cet ordinateur les voit absents de ce qu'il a noté. */
  private readonly minutesSince = new Map<string, number>();
  private readonly minutesTimers = new Map<string, NodeJS.Timeout>();

  private unwrittenMinutes(projectId: string): (ValidatedMinutes & { mine: boolean })[] {
    const written = new Set(this.s.db.all<{ id: string }>('SELECT minutes_id AS id FROM project_folder_minutes WHERE project_id = ?', projectId).map((m) => m.id));
    const device = this.access.together(projectId) === null ? undefined : this.s.db.get<{ id: string }>('SELECT device_id AS id FROM team_writer')?.id;
    return (folderSourcesOf(this.s.db).minutes?.(projectId) ?? []).filter((m) => !written.has(m.id)).map((m) => ({ ...m, mine: device === undefined || isMadeBy(m.id, device) }));
  }

  /** Chacun écrit les siens, et un seul, après un délai, ceux que leur auteur n'a pas écrits. */
  private minutesToWrite(projectId: string): (ValidatedMinutes & { mine: boolean })[] {
    const keeper = this.access.together(projectId)?.keeper !== false;
    let wait = Infinity;
    const out = this.unwrittenMinutes(projectId).filter((m) => {
      if (m.mine) return true;
      if (!keeper) return false;
      const since = this.minutesSince.get(m.id) ?? Date.now();
      this.minutesSince.set(m.id, since);
      const left = since + TOGETHER_TIMES.placeAfterMs - Date.now();
      if (left > 0) wait = Math.min(wait, left);
      return left <= 0;
    });
    if (wait !== Infinity && !this.minutesTimers.has(projectId)) {
      const timer = inBackground(() => setTimeout(() => {
        this.minutesTimers.delete(projectId);
        this.writeMinutes(projectId);
      }, wait));
      timer.unref();
      this.minutesTimers.set(projectId, timer);
    }
    return out;
  }

  /** À la fermeture de l'Espace de travail. */
  dispose(): void {
    this.together.dispose();
    for (const timer of this.minutesTimers.values()) clearTimeout(timer);
    this.minutesTimers.clear();
  }

  /**
   * Cet ordinateur se charge désormais du dossier : les comptes rendus déjà validés par d'autres ont été écrits par celui qui le tenait. Absents ou
   * retouchés depuis, c'est le choix de quelqu'un.
   */
  private async leaveOldMinutes(projectId: string): Promise<void> {
    for (const m of this.unwrittenMinutes(projectId).filter((o) => !o.mine)) {
      const sha256 = this.minutesDigest(m.id);
      if (sha256 !== null) await this.noteMinutes(projectId, m, m.wanted, sha256);
    }
  }
  /** Empreinte de ce que l'application écrirait : un compte rendu retouché à la main reste vu comme tel. `null` : il ne se produit pas. */
  private minutesDigest(id: string): string | null {
    try {
      return createHash('sha256').update(folderSourcesOf(this.s.db).minutesContent!(id)).digest('hex');
    } catch {
      return null;
    }
  }
  private noteMinutes(projectId: string, m: ValidatedMinutes, name: string, sha256: string): Promise<void> {
    return this.access.write(() => this.s.db.run('INSERT OR REPLACE INTO project_folder_minutes (minutes_id, project_id, meeting_id, file_name, sha256) VALUES (?, ?, ?, ?, ?)', m.id, projectId, m.meetingId, name, sha256));
  }

  /**
   * Écrit dans le dossier les comptes rendus validés qui n'y sont pas encore : après une validation, après un déplacement, à l'ouverture,
   * et dès que le dossier répond de nouveau. Un fichier écrit n'est ni réécrit ni recréé : la personne peut le ranger ou l'effacer.
   */
  private writeMinutes(projectId: string): void {
    if (this.s.isClosed || this.s.lockLost || this.busy.has(projectId) || this.depositing.has(projectId)) return;
    const row = this.row(projectId);
    if (row === null || this.moves.row(projectId)?.step === 'copying' || (this.minutesToWrite(projectId).length === 0 && this.drawings.due(projectId).length === 0)) return;
    const run = inBackground(() => this.writeMade(projectId, row))
      .catch(() => false)
      .then((finished) => {
        this.depositing.delete(projectId);
        // Validé pendant cette écriture. Après un échec, on attend le prochain contrôle du dossier.
        if (finished) this.writeMinutes(projectId);
      });
    this.depositing.set(projectId, run);
  }

  /** Fichier du dossier qui est déjà ce compte rendu, tel que l'application l'écrit ou tel qu'une version précédente l'écrivait. */
  private async writtenBefore(row: FolderRow, root: string, among: string[], id: string, sha256: string): Promise<{ name: string; sha256: string } | null> {
    if (among.length === 0) return null;
    const name = await this.access.ask(row, 'sameContent', { root, among, sha256 });
    if (name !== null) return { name, sha256 };
    const digests = (folderSourcesOf(this.s.db).minutesOlderContents?.(id) ?? []).map((older) => createHash('sha256').update(older).digest('hex'));
    for (const before of new Set(digests)) {
      if (before === sha256) continue;
      const kept = await this.access.ask(row, 'sameContent', { root, among, sha256: before });
      if (kept !== null) return { name: kept, sha256: before };
    }
    return null;
  }

  /** Comptes rendus, puis dessins des schémas (D-658). `false` : il en reste, à réessayer plus tard. */
  private async writeMade(projectId: string, row: FolderRow): Promise<boolean> {
    // Avec l'essai d'écriture : un ancien refus (disque plein, droits) ne vaut peut-être plus.
    const cause = await this.access.probe(row, true);
    this.drawings.refusedNow(projectId, cause !== null);
    if (cause !== null) return false;
    const finished = this.minutesToWrite(projectId).length === 0 || (await this.writeEach(projectId, row).catch(() => false));
    if (this.drawings.due(projectId).length > 0) await this.drawings.write(row);
    return finished;
  }

  private async writeEach(projectId: string, row: FolderRow): Promise<boolean> {
    const directory = temporaryFolder('project-os-compte-rendu-');
    try {
      const root = join(row.folder, PROJECT_FOLDER_DIRS.minutes);
      const present = (await this.access.ask(row, 'names', { dir: root })) ?? [];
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
        const among = present.filter((n) => nameKey(n).startsWith(stem) && !bound.has(nameKey(n)));
        const known = await this.writtenBefore(row, root, among, m.id, sha256);
        const already = known?.name ?? null;
        // Celui d'un collègue, sous le nom voulu mais retouché : il est écrit.
        const edited = m.mine ? undefined : present.find((n) => nameKey(n) === nameKey(m.wanted) && !bound.has(nameKey(n)));
        const same = already !== null || edited !== undefined;
        let name = already ?? edited ?? m.wanted;
        while (!same) {
          name = freeName(m.wanted, taken);
          taken.add(nameKey(name));
          this.access.requireOwned();
          try {
            await this.access.ask(row, 'copyIn', { source, folder: row.folder, to: { root, name }, zone: 0 });
            break;
          } catch (e) {
            if (codeOf(e) !== 'EEXIST') throw e;
          }
        }
        let wanted = true;
        await this.access.write(() => {
          // Réunion effacée, ou dossier changé, pendant l'écriture : ce fichier n'a plus de raison d'être.
          wanted = this.row(projectId)?.folder === row.folder && this.minutesToWrite(projectId).some((w) => w.id === m.id);
          if (wanted) this.s.db.run('INSERT OR REPLACE INTO project_folder_minutes (minutes_id, project_id, meeting_id, file_name, sha256) VALUES (?, ?, ?, ?, ?)', m.id, projectId, m.meetingId, name, known?.sha256 ?? sha256);
        });
        bound.add(nameKey(name));
        if (wanted) continue;
        if (!same) await this.access.ask(row, 'remove', { file: { root, name }, stamp: null }).catch(() => undefined);
        return true;
      }
      return finished;
    } finally {
      await rm(directory, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  /** Dossier retrouvé ailleurs, peut-être une copie plus ancienne : les comptes rendus qui n'y sont sous aucun nom seront réécrits. */
  private async forgetAbsentMinutes(projectId: string): Promise<void> {
    const row = this.row(projectId);
    if (row === null) return;
    await this.access.write(() => this.drawings.forget(projectId));
    const root = join(row.folder, PROJECT_FOLDER_DIRS.minutes);
    let names: string[];
    try {
      names = (await this.access.ask(row, 'names', { dir: root })) ?? [];
    } catch {
      return;
    }
    const keys = new Set(names.map(nameKey));
    for (const m of this.s.db.all<{ id: string; name: string; sha256: string }>('SELECT minutes_id AS id, file_name AS name, sha256 FROM project_folder_minutes WHERE project_id = ?', projectId)) {
      if (keys.has(nameKey(m.name)) || (await this.access.ask(row, 'sameContent', { root, among: names, sha256: m.sha256 })) !== null) continue;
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
    // Dossier tenu à plusieurs : seul l'ordinateur que la fiche nomme le vide, et seulement si l'équipe entière efface le projet. Une personne qui
    // efface sa propre copie, après la fin du partage, n'emporte pas les fichiers des autres.
    const others = target !== null && target.team !== null && (target.kept === 0 || teamOfProject(this.s.db, projectId) !== target.team);
    const drawings = this.drawings.placed(projectId).map((f) => ({ dir: f.dir, file_name: f.file_name, other: null }));
    if (target !== null && !others) this.access.noteRemoval(target, [...files, ...planned, ...minutes, ...drawings], true);
    return this.access.dropRows(projectId);
  }

  /** Éléments effacés de la corbeille : leurs fichiers seront retirés du dossier. */
  purgeItems(projectId: string, itemIds: readonly string[]): void {
    pendingWritesOf(this.s).eraseSoon();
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
      files.push(...this.s.db.all<(typeof files)[number]>("SELECT 'documents' AS dir, file_name, NULL AS other FROM project_folder_drawings WHERE project_id = ? AND document_id = ? AND file_name <> ''", projectId, id));
      this.s.db.run('DELETE FROM project_folder_drawings WHERE project_id = ? AND document_id = ?', projectId, id);
    }
    if (target !== null && files.length > 0) this.access.noteRemoval(target, files, false);
  }

  /** Dernier compte qui y a déposé une copie, d'après un fichier en clair que chacun peut changer : un avis, jamais une preuve. */
  private async lastHolder(folder: string, real: string, folderId: string): Promise<string> {
    const args = { path: join(folder, PROJECT_FOLDER_DIRS.app, PROJECT_HOLDER_FILE), max: PROJECT_HOLDER_MAX_BYTES };
    const bytes = await this.access.ask({ folder, real_folder: real }, 'readSmallFile', args, { silenceMs: SHARED_FOLDER_RULES.probeMs }).catch(() => null);
    const holder = bytes instanceof Uint8Array ? parseProjectHolder(bytes) : null;
    return holder?.folderId === folderId ? `« ${holder.account} » y a écrit le ${formatDateFr(toIsoDate(new Date(holder.at)))}. ` : '';
  }

  /**
   * « Retrouver le dossier… ». Même fiche que celle connue : seul le chemin change, rien n'est écrit dans le dossier. Projet revenu
   * dans l'Espace de travail (restauration), ou dossier tenu par un autre Espace de travail : le dossier est repris sous un nouvel
   * identifiant, ce qui le retire à l'autre. Un projet rangé dans l'Espace de travail y est alors déplacé : les fichiers déjà dans le
   * dossier sont rattachés, pas recopiés.
   *
   * Dossier d'un projet partagé (D-538) : la fiche nomme l'équipe. Il se rejoint sans rien retirer à personne ; `takeOver` veut alors dire que cet
   * ordinateur se charge désormais de la copie chiffrée du projet. Les autres continuent de s'en servir. `change` : la personne accepte de passer de son
   * dossier à celui, différent, d'un collègue.
   */
  relocate(projectId: string, folderPath: string, takeOver: boolean, change = false): Promise<ProjectFolderState> {
    return this.exclusive(projectId, async () => {
      this.refuseStartedMove(projectId);
      const folder = this.absolute(folderPath);
      const before = this.row(projectId);
      if (before === null) await this.moves.refuseOpened(this.moves.openable(projectId, 'out'), null);
      const { marker: found, real } = await this.assess(projectId, folder);
      if (found === null) throw refuseNoMarker(folder);
      if (found.projectId !== projectId) throw refuse('otherProject', `Ce dossier est celui d’un autre projet, « ${found.projectName} ». Montrez celui de ce projet.`, { folder });
      const team = teamOfProject(this.s.db, projectId);
      const joined = team !== null && markerTeam(found) === team && found.workspaceId !== this.s.info.id;
      if (takeOver && found.workspaceId !== this.s.info.id) this.refuseReader(projectId);
      const isPlace = (p: string): boolean => before !== null && (relationOf(p, before.folder) === 'same' || relationOf(p, before.real_folder) === 'same');
      const other = joined && before !== null && found.folderId !== before.folder_id && ![folder, real].some(isPlace);
      if (other && !change) {
        throw refuse('colleagueFolder', `Ce dossier est celui d’un collègue, et ce projet en a déjà un autre ici. Si vous changez, vous vous servirez du même dossier que lui. L’ancien dossier garde tous ses fichiers, mais Project OS ne les suivra plus.${before.kept === 1 ? ' Si des collègues se servent de l’ancien, l’un d’eux doit y prendre le relais.' : ''}`, { folder }, 'CONFLICT');
      }
      if (other) {
        await this.refuseWaiting(projectId);
        await this.moves.refuseOpened(this.moves.openable(projectId, 'back'), before);
        await this.refuseUnsaved(projectId, before);
        this.stillSame(projectId, before);
      }
      const known = before !== null && !other && isExpected(found, this.access.expected(before)) && !(joined && takeOver);
      if (!known && !takeOver && !joined) {
        if (found.workspaceId !== this.s.info.id) {
          if (team !== null && markerTeam(found) === null) {
            throw refuse('otherWorkspace', `Ce dossier n’est pas encore ouvert à l’équipe. ${await this.lastHolder(folder, real, found.folderId)}Cette personne doit d’abord ouvrir Project OS, avec ce projet partagé. Si vous reprenez le dossier, elle ne le tiendra plus.`, { folder }, 'CONFLICT');
          }
          throw refuse('otherWorkspace', `Ce dossier sert à un autre Espace de travail. ${await this.lastHolder(folder, real, found.folderId)}Si vous le reprenez, l’autre ne pourra plus s’en servir.`, { folder }, 'CONFLICT');
        }
        // Même endroit que le dossier connu : une reprise a été coupée entre la fiche et l'inscription, elle s'achève ici.
        if (before !== null && ![folder, real].some(isPlace)) {
          throw refuse('otherFolder', 'Ce dossier est bien celui de ce projet, mais pas le dernier choisi. Vous pouvez le reprendre à la place du dernier.', { folder }, 'CONFLICT');
        }
      }
      this.stillSame(projectId, before);
      const kept = known || (joined && !takeOver);
      const marker = kept ? found : this.marker(projectId, newId());
      if (!kept) await this.putMarker(folder, marker, found, ALL_DIRS);
      this.stillSame(projectId, before);
      this.access.accept({ folder_id: marker.folderId, folder, real_folder: real });
      if ((before === null || other) && (team !== null || markerTeam(found) !== null)) {
        // Les fichiers rangés par les autres, ou laissés là en ramenant le projet, sont reconnus d'abord : recopiés, ils y seraient deux fois.
        const shown = { folder, real, marker };
        // Venu d'un autre dossier, un fichier absent de celui-ci n'y est pas inscrit : il s'ouvre depuis l'Espace de travail, puis y est rangé.
        const files = (await this.bind(shown, trackedFiles(this.s, projectId))).filter((f) => f.found || !other);
        this.stillSame(projectId, before);
        this.s.tx(() => this.register(shown, files, true));
        await this.settleIn(projectId);
        if (takeOver) await this.leaveOldMinutes(projectId);
        return this.state(projectId);
      }
      if (before === null) {
        this.moves.begin({ project_id: projectId, direction: 'out', rebind: 1, folder_id: marker.folderId, folder, real_folder: real, created_dirs: JSON.stringify(ALL_DIRS) });
        await this.moves.run(projectId);
        await this.forgetAbsentMinutes(projectId);
        return this.state(projectId);
      }
      const now = this.s.now();
      this.s.tx(() => {
        this.refuseOtherProject(projectId, [folder, real]);
        this.s.db.run('UPDATE project_folders SET folder_id = ?, folder = ?, real_folder = ?, located_at = ?, kept = ?, team = ? WHERE project_id = ?', marker.folderId, folder, real, now, this.isKeptBy(marker), markerTeam(marker), projectId);
        // Retraits en attente dans ce même dossier : ils suivent sa nouvelle place.
        if (known) this.s.db.run('UPDATE project_folder_removals SET folder = ?, real_folder = ? WHERE of_project = ? AND folder_id = ?', folder, real, projectId, marker.folderId);
        this.trace(projectId, 'projectfolder.relocated', known ? 'Dossier du projet retrouvé' : joined ? 'Copie du projet dans le dossier : cet ordinateur s’en charge' : 'Dossier du projet repris');
      });
      this.access.forget(projectId);
      if (this.row(projectId)?.kept !== before.kept) await this.access.write(() => this.drawings.forget(projectId));
      if (relationOf(folder, before.folder) !== 'same') await this.forgetAbsentMinutes(projectId);
      if (joined && takeOver) await this.leaveOldMinutes(projectId);
      return this.state(projectId, true);
    });
  }

  /** Valeur de `kept` : la fiche nomme-t-elle cet Espace de travail ? */
  private isKeptBy(marker: ProjectFolderMarker): number {
    return marker.workspaceId === this.s.info.id ? 1 : 0;
  }

  /* ------------------------------------------------------------------ Reprise d'un projet depuis son dossier (module « projectcopy ») */

  /** Dossier montré pour y reprendre un projet, que cet Espace de travail connaisse ce projet ou non. N'écrit rien. */
  async show(folderPath: string): Promise<ShownFolder> {
    const folder = this.absolute(folderPath);
    const { real, marker } = await this.assess(null, folder);
    this.requireOpen();
    return { folder, real, marker: marker! };
  }

  /** Reprise d'un projet, seul geste sur lui le temps de `gesture`. */
  taking<T>(projectId: string, gesture: () => Promise<T>): Promise<T> {
    return this.alone(projectId, async () => {
      this.refuseStartedMove(projectId);
      if (this.row(projectId) === null) await this.moves.refuseOpened(this.moves.openable(projectId, 'out'), null);
      return gesture();
    });
  }

  /** Fichiers d'un projet dans le dossier montré. `files` : ceux que ce projet doit y avoir. */
  bind(shown: ShownFolder, files: readonly TrackedFile[]): Promise<BoundFile[]> {
    const { projectId } = shown.marker;
    const known = this.s.db.all<{ rel: string; name: string }>('SELECT rel, file_name AS name FROM project_folder_files WHERE project_id = ?', projectId);
    return bindFiles((name, args) => this.access.ask({ folder: shown.folder, real_folder: shown.real }, name, args), shown.folder, files, new Map(known.map((f) => [f.rel, f.name])));
  }

  /**
   * Rattache la fiche du dossier à cet Espace de travail, sous le même identifiant : la clé et les copies du dossier restent valables, et le
   * poste d'avant, qui ne se reconnaît plus dans la fiche, cesse d'y écrire. La fonction rendue remet la fiche d'avant.
   */
  async claim(shown: ShownFolder, projectName: string): Promise<() => Promise<void>> {
    const { folder, real, marker: before } = shown;
    const { folderId, projectId } = before;
    const teamId = teamOfProject(this.s.db, projectId);
    const mine: ProjectFolderMarker = {
      format: PROJECT_FOLDER_FORMAT,
      ...(teamId === null ? { formatVersion: PROJECT_FOLDER_VERSION_ALONE } : { formatVersion: PROJECT_FOLDER_VERSION, teamId }),
      folderId,
      projectId,
      projectName: projectName.slice(0, 500) || '—',
      workspaceId: this.s.info.id,
      createdAt: this.s.now(),
    };
    const already = before.workspaceId === mine.workspaceId;
    if (!already) this.refuseReader(projectId);
    const putBack = async () => {
      if (!already) await this.putMarker(folder, before, mine);
    };
    try {
      await this.putMarker(folder, already ? before : mine, before, ALL_DIRS);
    } catch (e) {
      // Un silence pendant l'écriture : la fiche a pu être posée quand même.
      await putBack().catch(() => undefined);
      throw e;
    }
    this.access.accept({ folder_id: mine.folderId, folder, real_folder: real });
    return putBack;
  }

  /**
   * Inscrit le dossier repris, dans la transaction de l'appelant. Un projet déjà rangé dans l'Espace de travail (`stored`) y vient par un
   * déplacement, que `settleIn` mène au bout : ses fichiers sont rattachés à ceux du dossier, et ce qui diffère est gardé à côté.
   */
  register(shown: ShownFolder, files: readonly BoundFile[], stored: boolean, claimed = false): void {
    const { folder, real, marker } = shown;
    const { projectId, folderId } = marker;
    const { db } = this.s;
    const before = this.row(projectId);
    this.refuseOtherProject(projectId, [folder, real]);
    const others = new Map(db.all<{ rel: string; name: string; other: string | null }>('SELECT rel, file_name AS name, other FROM project_folder_files WHERE project_id = ?', projectId).map((f) => [`${f.rel}\0${f.name}`, f.other]));
    db.run('DELETE FROM project_folder_files WHERE project_id = ?', projectId);
    for (const f of files) db.run('INSERT INTO project_folder_files (rel, project_id, dir, file_name, other) VALUES (?, ?, ?, ?, ?)', f.rel, projectId, f.dir, f.name, others.get(`${f.rel}\0${f.name}`) ?? null);
    const now = this.s.now();
    // La fiche montrée peut dater d'avant `claim`, qui met cet Espace de travail à la place d'un autre : `claimed`.
    const [kept, team] = [claimed ? 1 : this.isKeptBy(marker), claimed ? teamOfProject(db, projectId) : markerTeam(marker)];
    if (before !== null) {
      db.run('UPDATE project_folders SET folder_id = ?, folder = ?, real_folder = ?, located_at = ?, kept = ?, team = ? WHERE project_id = ?', folderId, folder, real, now, kept, team, projectId);
      db.run('UPDATE project_folder_removals SET folder = ?, real_folder = ? WHERE of_project = ? AND folder_id = ?', folder, real, projectId, folderId);
    } else if (stored) {
      this.moves.begin({ project_id: projectId, direction: 'out', rebind: 1, folder_id: folderId, folder, real_folder: real, created_dirs: JSON.stringify(ALL_DIRS), kept, team });
      return;
    } else {
      db.run('INSERT INTO project_folders (project_id, folder_id, folder, real_folder, chosen_at, located_at, created_dirs, kept, team) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', projectId, folderId, folder, real, now, now, JSON.stringify(ALL_DIRS), kept, team);
    }
    this.trace(projectId, 'projectfolder.relocated', 'Dossier du projet repris');
  }

  /** Après la transaction : fin du déplacement s'il y en a un, comptes rendus déjà dans le dossier reconnus. Une erreur se reprend plus tard. */
  async settleIn(projectId: string): Promise<void> {
    if (this.moves.row(projectId) !== null) await this.moves.run(projectId);
    this.access.forget(projectId);
    const row = this.row(projectId);
    if (row === null) return;
    const present = new Map(((await this.access.ask(row, 'names', { dir: join(row.folder, PROJECT_FOLDER_DIRS.minutes) })) ?? []).map((n) => [nameKey(n), n]));
    for (const m of this.unwrittenMinutes(projectId)) {
      const name = present.get(nameKey(m.wanted));
      if (name === undefined) continue;
      // Empreinte de ce que l'application écrirait, ou écrivait avant (`writtenBefore`).
      const sha256 = this.minutesDigest(m.id);
      if (sha256 === null) continue;
      const known = await this.writtenBefore(row, join(row.folder, PROJECT_FOLDER_DIRS.minutes), [name], m.id, sha256);
      await this.noteMinutes(projectId, m, name, known?.sha256 ?? sha256);
    }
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
        const found = await this.withOriginal(f, async (source) => {
          await mkdir(dirname(target), { recursive: true });
          await copyChecked(source, temporaryFor(target), target);
        });
        if (!found) lost.push(f.label);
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
      inBackground(() => void this.access.finishRemovals().catch(() => undefined));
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
      if (row.kept !== 1) this.refuseReader(projectId);
      await this.assess(projectId, row.folder);
      this.stillSame(projectId, row);
      await this.putMarker(row.folder, this.marker(projectId, row.folder_id), null);
      this.stillSame(projectId, row);
      this.s.tx(() => {
        // La fiche nomme maintenant cet Espace de travail : c'est lui qui garde la copie du projet.
        this.s.db.run('UPDATE project_folders SET kept = 1, team = ? WHERE project_id = ?', teamOfProject(this.s.db, projectId), projectId);
        if (row.kept !== 1) this.drawings.forget(projectId);
        this.trace(projectId, 'projectfolder.marker_restored', 'Fiche du dossier du projet remise');
      });
      return this.state(projectId, true);
    });
  }

  /** Journal de l'Espace de travail : jamais le chemin (il ne vaut que sur ce poste et peut porter un nom de compte). */
  private trace(projectId: string, action: string, summary: string): void {
    this.s.record({ projectId: null, entityKind: 'workspace', entityId: this.s.info.id, action, data: { projectId, summary } });
  }
}
