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
import { readdir, realpath, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { PosError, type ErrorCode } from '../../../core/contracts/errors';
import { PROJECT_FOLDER_CAUSES, PROJECT_FOLDER_MARKER, PROJECT_FOLDER_DIRS, PROJECT_FOLDER_FORMAT, PROJECT_FOLDER_VERSION, type ProjectFolderCause, type ProjectFolderCheck, type ProjectFolderDir, type ProjectFolderMarker, type ProjectFolderRefusal, type ProjectFolderState } from '../../../core/contracts/project-folder';
import { newId } from '../../../core/domain/ids';
import { realPathOf } from '../../util/paths';
import { refuseBroadFolder } from '../../util/system-folders';
import { documentsFolderOf } from '../../workspace/integrity';
import { isNetworkDirectory } from '../../workspace/network';
import type { WorkspaceSession } from '../../workspace/session';
import { detectSyncedFolder } from '../backup/synced-folder';
import { projectFolderOverlapping, relationOf } from '../../workspace/project-folders';
import { MANIFEST_FILE } from '../../workspace/layout';
import { locationOf, type LocationGate } from './location';
import { codeOf, ensureDir, inspectDirs, lstatOrNull, readMarker, writeMarker } from './marker';
import { folderPresence, isExpected, PROBE_HOOKS, probeProjectFolder, writeRefusal, type Expected } from './probe';
import { SHARED_FOLDER_RULES } from './shared-folder-rules';

interface FolderRow {
  project_id: string;
  folder_id: string;
  folder: string;
  real_folder: string;
  chosen_at: string;
  located_at: string | null;
}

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
}

const refuse = (reason: ProjectFolderRefusal, message: string, details: Record<string, unknown> = {}, code: ErrorCode = 'VALIDATION') =>
  new PosError(code, `${message} ${UNCHANGED}`, { reason, ...details });

const refuseCause = (cause: ProjectFolderCause, folder: string) => new PosError('NOT_FOUND', `${PROJECT_FOLDER_CAUSES[cause].message} ${UNCHANGED}`, { reason: 'notReachable' satisfies ProjectFolderRefusal, cause, folder });

export class ProjectFolderService {
  private readonly busy = new Set<string>();

  constructor(
    private readonly s: WorkspaceSession,
    private readonly gate: LocationGate,
  ) {}

  private row(projectId: string): FolderRow | null {
    return this.s.db.get<FolderRow>('SELECT * FROM project_folders WHERE project_id = ?', projectId) ?? null;
  }

  private expected(row: FolderRow): Expected {
    return { projectId: row.project_id, folderId: row.folder_id, workspaceId: this.s.info.id };
  }

  private rows(): FolderRow[] {
    return this.s.db.all<FolderRow>('SELECT * FROM project_folders ORDER BY project_id');
  }

  /* ------------------------------------------------------------------ États */

  async state(projectId: string): Promise<ProjectFolderState> {
    this.s.projects.get(projectId);
    const row = this.row(projectId);
    return row === null ? { projectId, status: 'workspace', cause: null, message: null, folder: null, chosenAt: null, locatedAt: null } : this.probed(row);
  }

  list(): Promise<ProjectFolderState[]> {
    return Promise.all(this.rows().map((row) => this.probed(row)));
  }

  private async probed(row: FolderRow): Promise<ProjectFolderState> {
    const cause = await probeProjectFolder(this.gate, { folder: row.folder, real: row.real_folder }, this.expected(row), locationOf(this.s.info.directory));
    const known = cause === null ? null : PROJECT_FOLDER_CAUSES[cause];
    return { projectId: row.project_id, status: known?.status ?? 'reachable', cause, message: known?.message ?? null, folder: row.folder, chosenAt: row.chosen_at, locatedAt: row.located_at };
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
    if (this.s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', 'L’Espace de travail a été fermé pendant ce geste. Rouvrez-le, puis recommencez.');
  }

  private absolute(folderPath: string): string {
    if (!isAbsolute(folderPath) || folderPath.split(/[\\/]/).includes('..')) throw refuse('notAbsolute', 'Indiquez le chemin complet du dossier, sans « .. ».');
    return resolve(folderPath);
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
      return await gesture();
    } finally {
      this.busy.delete(projectId);
    }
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
    const { real } = await this.assessChoice(projectId, folder);
    this.stillSame(projectId, null);
    const marker = this.marker(projectId, newId());
    await this.putMarker(folder, marker, null, ['app', 'documents', 'minutes', 'attachments']);
    this.stillSame(projectId, null);
    return { projectId, folder, real, marker };
  }

  /** Inscrit le dossier préparé, dans la transaction de l'appelant : le projet y est rangé dès qu'elle est validée. */
  register({ projectId, folder, real, marker }: PreparedFolder): void {
    this.refuseSecondFolder(projectId);
    // Un autre projet a pu recevoir un dossier voisin pendant la préparation.
    this.refuseOtherProject(projectId, [folder, real]);
    this.s.db.run('INSERT INTO project_folders (project_id, folder_id, folder, real_folder, chosen_at) VALUES (?, ?, ?, ?, ?)', projectId, marker.folderId, folder, real, marker.createdAt);
    this.trace(projectId, 'projectfolder.attached', 'Projet rangé dans son propre dossier');
  }

  /**
   * « Retrouver le dossier… ». Même fiche que celle connue : seul le chemin change, rien n'est écrit dans le dossier. Projet revenu
   * dans l'Espace de travail (restauration), ou dossier tenu par un autre Espace de travail : le dossier est repris sous un nouvel
   * identifiant, ce qui le retire à l'autre.
   */
  relocate(projectId: string, folderPath: string, takeOver: boolean): Promise<ProjectFolderState> {
    return this.exclusive(projectId, async () => {
      const folder = this.absolute(folderPath);
      const before = this.row(projectId);
      const { marker: found, real } = await this.assess(projectId, folder);
      if (found === null) throw refuse('noMarker', `Ce dossier n’a pas de fiche « ${PROJECT_FOLDER_MARKER} » : ce n’est pas le dossier d’un projet. Montrez le dossier qui la contient.`, { folder });
      if (found.projectId !== projectId) throw refuse('otherProject', `Ce dossier est celui d’un autre projet, « ${found.projectName} ». Montrez celui de ce projet.`, { folder });
      const known = before !== null && isExpected(found, this.expected(before));
      if (!known && !takeOver) {
        if (found.workspaceId !== this.s.info.id) {
          throw refuse('otherWorkspace', 'Ce dossier sert à un autre Espace de travail. Si vous le reprenez, l’autre ne pourra plus s’en servir.', { folder }, 'CONFLICT');
        }
        // Même endroit que le dossier connu : une reprise a été coupée entre la fiche et l'inscription, elle s'achève ici.
        if (before !== null && ![folder, real].some((p) => relationOf(p, before.folder) === 'same' || relationOf(p, before.real_folder) === 'same')) {
          throw refuse('otherFolder', 'Ce dossier est bien celui de ce projet, mais pas le dernier choisi. Vous pouvez le reprendre à la place du dernier.', { folder }, 'CONFLICT');
        }
      }
      this.stillSame(projectId, before);
      const marker = known ? found : this.marker(projectId, newId());
      if (!known) await this.putMarker(folder, marker, found);
      this.stillSame(projectId, before);
      const now = this.s.now();
      this.s.tx(() => {
        this.refuseOtherProject(projectId, [folder, real]);
        this.s.db.run(
          `INSERT INTO project_folders (project_id, folder_id, folder, real_folder, chosen_at, located_at) VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT (project_id) DO UPDATE SET folder_id = excluded.folder_id, folder = excluded.folder, real_folder = excluded.real_folder, located_at = excluded.located_at`,
          projectId,
          marker.folderId,
          folder,
          real,
          now,
          now,
        );
        this.trace(projectId, 'projectfolder.relocated', known ? 'Dossier du projet retrouvé' : 'Dossier du projet repris');
      });
      return this.state(projectId);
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
      return this.state(projectId);
    });
  }

  /** Journal de l'Espace de travail : jamais le chemin (il ne vaut que sur ce poste et peut porter un nom de compte). */
  private trace(projectId: string, action: string, summary: string): void {
    this.s.record({ projectId: null, entityKind: 'workspace', entityId: this.s.info.id, action, data: { projectId, summary } });
  }
}
