/**
 * Dépôt des copies : quand, dans quel ordre, et ce que l'écran en sait.
 *
 * Un projet n'est copié que si son historique a avancé depuis la dernière copie, ou si celle-ci a disparu du dossier. Le travail se fait par
 * tranches, un projet à la fois, et n'arrête jamais la personne : un dossier absent, une signature indisponible ou un manque de temps à la
 * fermeture laissent une attente, reprise plus tard ou à la prochaine ouverture. Une copie n'est dite « à jour » qu'après avoir été relue
 * dans le dossier et déchiffrée en entier.
 *
 * Aucune copie n'est fusionnée ni choisie. Un état du projet que cette base ne connaît pas est dit à l'écran, et laissé en place.
 */
import { createHash } from 'node:crypto';
import type { Actor, ChangeNotice } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import {
  folderIdOfKeyFile,
  parseProjectCopyName,
  parseProjectHolder,
  PROJECT_COPIES_KEPT,
  PROJECT_COPY_WAITS,
  PROJECT_HOLDER_FILE,
  PROJECT_HOLDER_FORMAT,
  PROJECT_HOLDER_MAX_BYTES,
  PROJECT_KEY_REFUSALS,
  projectCopyFileName,
  type NamedProject,
  type OtherProjectCopy,
  type ProjectCopyState,
  type ProjectCopyWait,
  type ProjectHolder,
  type ProjectKeyRefusal,
  type ProjectKeysReport,
} from '../../../core/contracts/project-copy';
import { PROJECT_FOLDER_CAUSES, type ProjectFolderCause } from '../../../core/contracts/project-folder';
import type { SecretStore } from '../../app/secrets';
import { awayFromQueue, inBackground } from '../../shared/call-place';
import { asideFolders, asideHasLeft, asideIsIn, droppedEvents, hasHeldFiles, liveEvent, settleAsideFiles } from '../../workspace/aside-events';
import type { WorkspaceSession } from '../../workspace/session';
import { readOwnSigner } from '../projectfile/signature';
import { isPortfolioEvent } from '../../../core/journal/station-events';
import { isStationHistory, stationDataOf } from '../projectfile/station-data';
import type { FolderAccess, FolderRow } from '../projectfolder/access';
import type { BackendModule } from '../types';
import { ownedBy, withdrawFormer } from './clear';
import { buildProjectCopy } from './copy';
import { sha256Hex } from './crypto';
import type { ProjectKeyring } from './key-file';
import type { ProjectKeys } from './keys';
import { isUnbelievable, rereadCopy, sealedHeaderOf, type WholeReread } from './reread';
import { isCopyTemp, ProjectStore, type AppDir, type StoreTarget } from './store';
import { adoptErased, ProjectVersions, type VersionsPass, VERSION_TIMES } from './versions';

/** Durées proposées (D-485) ; les essais les raccourcissent. */
export const COPY_TIMES = {
  /** Temps sans aucun changement du projet avant de le copier : une série de petites modifications ne fait qu'une copie. */
  idleMs: 2 * 60_000,
  /** Travail continu : une copie quand même au bout de ce temps, au premier moment calme. */
  atMostMs: 30 * 60_000,
  calmMs: 10_000,
  /** Fermeture de l'application ou de l'Espace de travail : attente au plus. */
  closeMs: 5_000,
  /** Verrouillage et mise en veille : le système n'attend pas. */
  lockMs: 2_000,
  /** Dossier qui n'a pas répondu en ce temps à la fermeture : sa copie est remise à la prochaine ouverture. */
  presentMs: 500,
  /** Bouton : au-delà, l'écran reprend la main et suit la copie ; un geste en plusieurs étapes attendrait sinon la fin de l'appel. */
  answerMs: 3_000,
  /** Dépôt abandonné : temps laissé pour retirer son fichier provisoire. */
  tidyMs: 300,
  /** Après l'ouverture, le temps que la personne retrouve son écran. */
  openMs: 15_000,
  /** Projet quitté, dossier choisi ou revenu : le geste en cours finit d'abord. */
  soonMs: 2_000,
  /** Nouvel essai d'une copie en attente ; le retour du dossier en fait un aussitôt. */
  retryMs: 10 * 60_000,
  tickMs: 5_000,
  /** Alerte : des changements ne sont pas copiés depuis ce temps. */
  lateMs: 3 * 24 * 3600_000,
  /** Le passage dans le dossier est noté au plus une fois par jour, hors dépôt. */
  holderMs: 24 * 3600_000,
};

/** Ce que l'application donne au service, une fois l'Espace de travail ouvert. */
export interface CopyHost {
  modules: readonly BackendModule[];
  secrets: SecretStore;
  profile(): Actor;
  /** Identifiant de ce poste : seule une empreinte, propre à chaque dossier, en sort. */
  stationId: string;
  /** Compte du système. */
  account: string;
}

interface CopyRow {
  file_id: string;
  folder_id: string;
  file_name: string;
  state: 'placing' | 'placed';
  size: number | null;
  sha256: string | null;
  body_sha256: string | null;
  head_event: string | null;
  /** Clé qui la ferme ; `null` : posée avant que la base le note. */
  key_id: string | null;
  /** Structure de la base qui l'a faite (`structureOf`) ; `null` : posée avant que la base le note. */
  structure: string | null;
  made_at: string;
}
interface CopyFolderRow {
  folder_id: string;
  folder: string;
  head_event: string | null;
  copy_at: string | null;
  waiting: ProjectFolderCause | ProjectCopyWait | null;
  waiting_since: string | null;
  lost_at: string | null;
  others: string;
  seen: string;
  /** Postes dont les copies reviennent à cet Espace de travail, qui a repris le dossier. */
  inherited: string;
  holder: string | null;
  former_files: number;
}

/** Projet à regarder : premier et dernier changement vus, et moment avant lequel rien n'est tenté. */
interface Due {
  first: number;
  last: number;
  notBefore: number;
  /** L'essai d'avant a été interrompu par le travail en cours : le suivant attend que tout l'Espace de travail soit calme. */
  quiet?: boolean;
}

/** Travail abandonné : temps écoulé, Espace de travail fermé, projet rangé ailleurs. Rien n'est à dire, la suite est reprise plus tard. */
class Stopped extends Error {}
class Waits extends Error {
  constructor(readonly wait: ProjectCopyWait) {
    super(wait);
  }
}

/** Ce qui retient la copie sans rien dire contre le dossier ni sa clé : les anciennes versions s'y déposent quand même. */
const COPY_ALONE: ReadonlySet<ProjectFolderCause | ProjectCopyWait> = new Set(['asideStays', 'signature', 'noVault', 'tooBig', 'unwritable'] as const);

/** Deux bases aux mêmes évolutions ont la même structure, dans quelque ordre qu'elles les aient reçues. */
export const structureOf = (migrations: readonly string[]): string => sha256Hex([...migrations].sort().join('\n'));

const NO_EVENT = '';
/** Copies inconnues dont l'en-tête est lu à chaque passage : quelqu'un peut en avoir déposé des milliers. */
const PEEKS_MAX = 40;

export class ProjectCopies {
  private readonly due = new Map<string, Due>();
  /** Anciennes versions des documents : quand y revenir. À part, pour que leur retard ne retienne jamais la copie. */
  private readonly versionsAt = new Map<string, number>();
  private queue: Promise<unknown> = Promise.resolve();
  private readonly running = new Set<string>();
  /** La copie est faite, les anciennes versions des documents suivent : l'écran ne dit plus « en cours ». */
  private following = false;
  /** Gestes qui attendent leur tour : les anciennes versions leur laissent la place. */
  private queued = 0;
  /** Projets en train d'être repris depuis leur dossier : aucun dépôt. */
  private readonly held = new Set<string>();
  private current: AbortController | null = null;
  /** Dossier du travail en cours. */
  private at: StoreTarget | null = null;
  private timer: NodeJS.Timeout | null = null;
  private closingUntil = 0;
  private lastChange = 0;
  private readonly openedAt: string;
  /** Structure de la base ouverte : elle ne change pas tant que l'Espace de travail est ouvert. */
  private readonly structure: string;
  private readonly eventKinds: ReadonlySet<string>;
  private readonly files: ProjectStore;
  private readonly versions: ProjectVersions;
  /** En-têtes déjà lus de copies qui ne sont pas d'ici : un fichier publié ne change plus sous le même nom. */
  private readonly peeked = new Map<string, { at: string; by: string; head: string } | null>();
  private readonly formerKeys = new Map<string, boolean>();
  /** Copies de ce poste, inconnues de la base, dont le contenu ne se relit pas : laissées en place, pas relues à chaque passage. */
  private readonly unreadable = new Set<string>();

  constructor(
    private readonly s: WorkspaceSession,
    private readonly access: FolderAccess,
    private readonly keys: ProjectKeys,
    private readonly host: CopyHost,
  ) {
    this.openedAt = s.now();
    this.structure = structureOf(s.db.all<{ id: string }>('SELECT id FROM _migrations').map((m) => m.id));
    this.files = new ProjectStore(access);
    this.versions = new ProjectVersions(s, access, this.files, (projectId, folderId) => keys.otherRings(projectId, folderId));
    this.eventKinds = new Set(stationDataOf(host.modules).eventKinds);
  }

  /* ------------------------------------------------------------------ Quand */

  start(): void {
    const now = Date.now();
    for (const row of this.access.keptRows()) this.due.set(row.project_id, { first: now, last: now - COPY_TIMES.idleMs, notBefore: now + COPY_TIMES.openMs });
    this.access.onFolder = (projectId) => {
      this.versions.recheck(projectId);
      this.soon(projectId);
    };
    this.s.onChange((notices) => this.changed(notices));
    this.timer = setInterval(() => this.tick(), COPY_TIMES.tickMs);
    this.timer.unref();
  }

  dispose(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.current?.abort();
  }

  private changed(notices: readonly ChangeNotice[]): void {
    const now = (this.lastChange = Date.now());
    for (const projectId of new Set(notices.map((n) => n.projectId))) {
      if (projectId === null || this.access.kept(projectId) === null) continue;
      const before = this.due.get(projectId);
      this.due.set(projectId, { ...before, first: before?.first ?? now, last: now, notBefore: before?.notBefore ?? 0 });
    }
  }

  /** Le dossier vient d'être choisi, retrouvé ou rebranché, ou la personne quitte le projet. */
  soon(projectId: string): void {
    if (this.s.isClosed || this.access.kept(projectId) === null) return;
    const now = Date.now();
    this.due.set(projectId, { first: this.due.get(projectId)?.first ?? now, last: now - COPY_TIMES.idleMs, notBefore: now + COPY_TIMES.soonMs });
  }

  /**
   * Toutes les clés viennent d'être renouvelées : le dépôt en cours fermerait sa copie avec une clé d'avant, il s'arrête. Une nouvelle copie de
   * chaque projet suit ; celle qui aurait eu le temps d'arriver est inscrite, et partira à son tour.
   */
  renewed(): void {
    for (const row of this.access.keptRows()) this.soon(row.project_id);
    this.current?.abort();
  }

  /** La personne quitte le projet : ses changements partent sans attendre ; rien n'a changé, rien ne se fait. */
  leave(projectId: string): void {
    if (this.behind(projectId)) this.soon(projectId);
  }

  private tick(): void {
    if (this.s.isClosed || this.s.lockLost || this.running.size > 0) return;
    if (!this.s.inBatch && hasHeldFiles(this.s.db)) settleAsideFiles(this.s.db, this.s.info.directory, () => this.s.requireLockOwned());
    const now = Date.now();
    if (now < this.closingUntil) return;
    for (const [projectId, d] of this.due) {
      if (d.quiet && now - this.lastChange < COPY_TIMES.calmMs) continue;
      const calm = now - d.last;
      if (now < d.notBefore || (calm < COPY_TIMES.idleMs && (now - d.first < COPY_TIMES.atMostMs || calm < COPY_TIMES.calmMs))) continue;
      void this.run(projectId, false).catch(() => undefined);
      return;
    }
    for (const [projectId, at] of this.versionsAt) {
      // Une copie est attendue : les versions la suivront. Sauf si elle est retenue pour un moment.
      if (now < at || (this.due.get(projectId)?.notBefore ?? Infinity) <= now) continue;
      void this.run(projectId, false).catch(() => undefined);
      return;
    }
  }

  /**
   * Avant la fermeture ou le verrouillage : copie ce qui a changé, `ms` au plus. Ce qui n'est pas fini est abandonné sans rien laisser dans
   * le dossier, et repris à la prochaine ouverture.
   */
  async settle(ms: number): Promise<void> {
    if (this.s.isClosed || this.s.lockLost) return;
    const until = Date.now() + ms;
    const waiting = (projectId: string): number => (this.folderOf(projectId)?.waiting ? 1 : 0);
    const todo = this.access
      .keptRows()
      .map((row) => row.project_id)
      .filter((id) => this.behind(id) || this.owes(id))
      .sort((a, b) => waiting(a) - waiting(b));
    // Les anciennes versions sont dans l'Espace de travail : rien ne presse, elles reprendront à la prochaine ouverture. Seuls partent du
    // dossier les fichiers effacés pour de bon (`follow`).
    this.closingUntil = until + 1_000;
    if (this.following) this.current?.abort();
    const { at } = this;
    if (todo.length === 0 && at === null) return;
    // Un serveur muet ne retient pas la fermeture : seuls les dossiers qui répondent tout de suite ont droit à ce temps.
    const rows = todo.flatMap((id) => this.access.kept(id) ?? []);
    const present = await this.answering(at === null ? rows : [at, ...rows]);
    if (at !== null && !present.has(at.folder_id)) return this.current?.abort();
    let over = false;
    const work = (async () => {
      await this.queue;
      for (const row of rows) if (present.has(row.folder_id) && !over) await this.run(row.project_id, false).catch(() => undefined);
    })();
    const silent = (async () => {
      while (!over) {
        const now = this.at;
        if (now !== null && !(await this.answering([now])).has(now.folder_id) && this.at === now) return;
        await new Promise((done) => setTimeout(done, COPY_TIMES.presentMs / 2));
      }
    })();
    let timer: NodeJS.Timeout | undefined;
    const stop = new Promise<void>((done) => (timer = setTimeout(done, until - Date.now() - COPY_TIMES.tidyMs)));
    await Promise.race([work, stop, silent]);
    over = true;
    clearTimeout(timer);
    this.current?.abort();
    // Le temps de retirer le fichier provisoire ; sinon le prochain passage le fera.
    await Promise.race([work, new Promise((done) => setTimeout(done, COPY_TIMES.tidyMs))]);
  }

  /** Dossiers qui répondent, contrôlés ensemble, `presentMs` au plus. */
  private async answering(targets: readonly StoreTarget[]): Promise<ReadonlySet<string>> {
    const present = new Set<string>();
    const checks = targets.map(async (target) => {
      if ((await this.access.contact(target, false, true)) === null) present.add(target.folder_id);
    });
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([Promise.allSettled(checks), new Promise((done) => (timer = setTimeout(done, COPY_TIMES.presentMs)))]);
    clearTimeout(timer);
    return new Set(present);
  }

  /**
   * Un seul travail à la fois dans un dossier, `target` : dépôt, retrait des copies, geste sur la clé. Il n'appartient à aucun appel de
   * l'écran, même demandé par lui : l'appel peut finir avant.
   */
  exclusive<T>(target: () => StoreTarget | null, work: () => Promise<T>): Promise<T> {
    this.queued += 1;
    if (this.following) this.current?.abort();
    const run = inBackground(() =>
      this.queue.then(async () => {
        this.queued -= 1;
        this.at = target();
        try {
          return await work();
        } finally {
          this.at = null;
        }
      }),
    );
    this.queue = run.catch(() => undefined);
    return run;
  }

  /** Aucun dépôt de ce projet pendant `work`, qui le reprend depuis son dossier. */
  async paused<T>(projectId: string, work: () => Promise<T>): Promise<T> {
    this.held.add(projectId);
    try {
      if (this.at?.project_id === projectId) {
        this.current?.abort();
        await awayFromQueue(() => this.queue);
      }
      return await work();
    } finally {
      this.held.delete(projectId);
      this.soon(projectId);
    }
  }

  /**
   * Dossier repris par cet Espace de travail, dans la transaction de l'appelant : ce que la base savait de ses copies ne vaut plus, le
   * prochain passage les relira. `tags` : postes qui les ont posées ; `seen` : copies que la personne vient de voir.
   */
  taken(target: StoreTarget, tags: readonly string[], seen: readonly string[]): void {
    this.know(target);
    asideIsIn(this.s.db, target.project_id, target.folder_id);
    this.s.db.run('DELETE FROM project_copies WHERE folder_id = ?', target.folder_id);
    this.s.db.run(
      "UPDATE project_copy_folders SET head_event = NULL, copy_at = NULL, waiting = NULL, waiting_since = NULL, lost_at = NULL, others = '[]', holder = NULL, inherited = ?, seen = ? WHERE folder_id = ?",
      JSON.stringify(tags),
      JSON.stringify(seen),
      target.folder_id,
    );
  }

  /** Note tout de suite le passage dans un dossier repris : le poste d'avant y lit qui l'a repris. Un échec est rattrapé au prochain dépôt. */
  async mark(target: StoreTarget): Promise<void> {
    const noted = await this.files.enter(target, true, (dir) => this.passed(dir, target.folder_id, true, () => this.access.requireOpen())).catch(() => null);
    // Le passage d'avant : la personne vient de le lire.
    if (noted !== null && 'value' in noted) await this.access.write(() => this.s.db.run('UPDATE project_copy_folders SET holder = NULL WHERE folder_id = ?', target.folder_id));
  }

  /** « Mettre à jour la copie maintenant ». Coffre verrouillé : son erreur remonte, l'écran demande à l'ouvrir. */
  async update(projectId: string): Promise<ProjectCopyState> {
    await this.run(projectId, true);
    return this.state(projectId);
  }

  private run(projectId: string, asked: boolean): Promise<void> {
    return this.exclusive(() => this.access.kept(projectId), async () => {
      const folder = this.access.kept(projectId);
      if (this.held.has(projectId)) return;
      this.versionsAt.delete(projectId);
      if (!folder || this.s.isClosed || this.s.lockLost) return void this.due.delete(projectId);
      this.running.add(projectId);
      const controller = (this.current = new AbortController());
      const check = () => {
        if (controller.signal.aborted || this.s.isClosed || this.s.lockLost || this.access.kept(projectId)?.folder_id !== folder.folder_id) throw new Stopped();
      };
      const before = this.due.get(projectId);
      try {
        // À la corbeille : rien n'est copié, mais ce qui y est effacé pour de bon quitte aussi le dossier.
        if (!this.isLive(projectId)) {
          this.due.delete(projectId);
          return void (await this.follow(folder, false, check, controller.signal));
        }
        const wait = await this.pass(folder, asked, check, controller.signal);
        check();
        await this.note(folder, wait);
        if (wait === null || COPY_ALONE.has(wait)) await this.follow(folder, asked, check, controller.signal);
        const now = Date.now();
        if (wait !== null) this.due.set(projectId, { first: now, last: now, notBefore: now + COPY_TIMES.retryMs });
        // Changé pendant le dépôt : la suite attend un nouveau moment calme.
        else if (this.behind(projectId)) this.due.set(projectId, { first: now, last: now, notBefore: 0 });
        else if (this.due.get(projectId) === before) this.due.delete(projectId);
      } catch (e) {
        if (e instanceof Stopped || this.s.isClosed) return;
        const now = Date.now();
        const wait = waitOf(e);
        if (wait === 'busy') this.due.set(projectId, { first: before?.first ?? now, last: now - COPY_TIMES.idleMs, notBefore: now, quiet: true });
        else this.due.set(projectId, { first: now, last: now, notBefore: now + COPY_TIMES.retryMs });
        // Interrompue toute seule par le travail en cours : l'écran dit déjà que la suite sera copiée bientôt.
        await this.note(folder, wait === 'busy' && !asked ? null : wait).catch(() => undefined);
        if (COPY_ALONE.has(wait)) await this.follow(folder, asked, check, controller.signal).catch(() => undefined);
        if (asked && (vaultFlag(e, 'vaultLocked') || vaultFlag(e, 'vaultMissing'))) throw e;
      } finally {
        // Abandonné avant d'arriver aux versions, et rien d'autre ne ramènera ici.
        if (!this.due.has(projectId) && !this.versionsAt.has(projectId)) this.versionsAt.set(projectId, Date.now() + COPY_TIMES.retryMs);
        this.running.delete(projectId);
        this.current = null;
      }
    });
  }

  private owes(projectId: string): boolean {
    const folder = this.access.kept(projectId);
    return folder !== null && this.versions.owes(folder.folder_id);
  }

  /** Anciennes versions des documents, une fois la copie faite, et quand y revenir. Leur retard ne se dit pas comme celui de la copie. */
  private async follow(folder: FolderRow, asked: boolean, check: () => void, signal: AbortSignal): Promise<void> {
    const rest = await this.versionsPass(folder, asked, check, signal);
    // `more` : dès que ce qui attend des autres projets est passé.
    this.versionsAt.set(folder.project_id, Date.now() + { more: 0, waiting: COPY_TIMES.retryMs, done: VERSION_TIMES.listMs }[rest]);
  }

  /** Elles laissent la place à tout geste qui attend, et à la fermeture : là, seuls partent les fichiers effacés. */
  private async versionsPass(folder: FolderRow, asked: boolean, check: () => void, signal: AbortSignal): Promise<VersionsPass> {
    const ring = this.keys.ring(folder.project_id);
    if (!ring) return 'done';
    const closing = () => Date.now() < this.closingUntil;
    const givesWay = () => this.queued > 0 || closing();
    const live = this.isLive(folder.project_id);
    const owes = () => this.versions.owes(folder.folder_id);
    if (!live && !owes()) return 'done';
    if (givesWay() && !(closing() && owes())) return 'more';
    this.following = true;
    try {
      if (closing() || !live) {
        await this.versions.clean(folder, ring, this.tag(folder.folder_id), check, signal);
        return live ? 'more' : owes() ? 'waiting' : 'done';
      }
      return await this.versions.sync(folder, ring, this.tag(folder.folder_id), asked, () => {
        check();
        if (givesWay()) throw new Stopped();
      }, signal);
    } catch (e) {
      if (this.s.isClosed) throw e;
      return e instanceof Stopped || signal.aborted ? 'more' : 'waiting';
    } finally {
      this.following = false;
    }
  }

  /* ------------------------------------------------------------------ Un passage dans le dossier */

  /** Rend la raison d'attendre, ou `null` : la copie du dossier est à jour, ou la suite le dira (`behind`). */
  private async pass(folder: FolderRow, asked: boolean, check: () => void, signal: AbortSignal): Promise<ProjectFolderCause | ProjectCopyWait | null> {
    const { folder_id: folderId, project_id: projectId } = folder;
    await this.access.write(() => this.know(folder));
    const key = await this.keys.ensure(projectId);
    check();
    if (key.state === 'waiting') {
      if (key.cause === 'otherFolder') await this.noteTaker(folder);
      return key.cause;
    }
    if (key.state === 'none') throw new Stopped();
    // Base revenue à un état d'avant : fermer avec sa clé rendrait la copie à qui le changement de clé vient d'écarter.
    if (key.state === 'refused' && key.changed) return 'key';
    // Un fichier étranger occupe la place : la base a déjà la clé, la copie se fait quand même, et l'écran dit ce qui manque pour la rouvrir ailleurs.
    const ring = this.keys.ring(projectId);
    if (!ring) return 'key';
    let staying = false;
    const entered = await this.files.enter(folder, true, async (dir) => {
      check();
      staying = await this.sweepAside(dir, folder, ring, check);
      let last = await this.look(dir, folder, ring, check);
      // Clé du projet changée depuis : cette copie se lit encore, mais une autre est faite, que la nouvelle ferme.
      if (last !== null && (await this.closedBefore(dir, last, ring))) {
        last = null;
        // Noté avant de la faire : interrompue, l'écran ne dira pas « à jour ».
        if (this.folderRow(folderId)?.head_event != null) await this.access.write(() => this.s.db.run('UPDATE project_copy_folders SET head_event = NULL WHERE folder_id = ?', folderId));
      }
      check();
      // Même projet, mais copie faite avant une mise à jour de Project OS : elle ne dirait pas ce que cette version sait lire.
      if (last !== null && this.reached(last.head_event) === this.headOf(projectId) && last.structure === this.structure) {
        if (!asked || (await this.stillWhole(dir, last, ring, check))) {
          // Des copies d'avant ont pu rester, tenues par une synchronisation ou un antivirus.
          await this.rotate(dir, folder, last.file_id, check);
          await this.passed(dir, folderId, false, check);
          return;
        }
        last = null;
      }
      await this.deposit(dir, folder, ring, last, check);
      await this.passed(dir, folderId, true, check);
    }, signal);
    if ('waiting' in entered) return entered.waiting;
    await this.settleRenewal(folder);
    return staying ? 'asideStays' : null;
  }

  /** Le dossier a sa clé neuve, et une copie fermée avec elle vient d'être relue : le renouvellement y est fini. */
  private async settleRenewal({ folder_id: folderId }: FolderRow): Promise<void> {
    const settled = () =>
      !this.keys.sharing(folderId).waiting && this.placed(folderId).some((c) => c.key_id === this.keys.keyIdOf(folderId)) && this.s.db.get("SELECT 1 AS x FROM project_copy_keys WHERE folder_id = ? AND renewal = 'due'", folderId) !== undefined;
    if (!settled()) return;
    await this.access.write(() => {
      // L'écriture a pu attendre : un second renouvellement serait dit fini trop tôt.
      if (settled()) this.s.db.run("UPDATE project_copy_keys SET renewal = 'done' WHERE folder_id = ?", folderId);
    });
  }

  /** Ce que la copie compte comme déjà copié : rien, si elle est fermée avec une clé que la base a remplacée. */
  private counted(folderId: string, keyId: string | null, head: string | null): string | null {
    return keyId === null || keyId === this.keys.keyIdOf(folderId) ? head : null;
  }

  /**
   * Suites mises de côté avant une suppression définitive : leurs copies partent. `true` : il en reste, tenue par un autre programme ou hors
   * de ce que le dossier a pu montrer.
   */
  private async sweepAside(dir: AppDir, folder: FolderRow, ring: ProjectKeyring, check: () => void): Promise<boolean> {
    const dropped = droppedEvents(this.s.db, folder.project_id);
    if (dropped.size === 0) return false;
    const listed = await dir.list();
    let staying = listed.more;
    for (const name of listed.names) {
      const copy = parseProjectCopyName(name);
      if (copy === null) continue;
      check();
      const seen = await this.peek(dir, copy.fileId, name, folder, ring);
      if (seen === null || seen === 'former' || !dropped.has(seen.head)) continue;
      try {
        await dir.remove(name, null);
      } catch {
        check();
        staying = true;
      }
    }
    if (!staying) {
      await dir.confirm();
      await this.access.write(() => asideHasLeft(this.s.db, folder.folder_id, dropped));
    }
    return staying;
  }

  /** Fabrique, pose, relit, inscrit, puis retire les plus anciennes. */
  private async deposit(dir: AppDir, folder: FolderRow, ring: ProjectKeyring, last: CopyRow | null, check: () => void): Promise<void> {
    const { folder_id: folderId, project_id: projectId } = folder;
    const { secrets } = this.host;
    const signer = readOwnSigner(secrets).state;
    if (signer === 'locked') throw vaultLocked(secrets);
    if (signer === 'unavailable') throw secrets.available() ? new Waits('noVault') : new PosError('VALIDATION', PROJECT_COPY_WAITS.noVault, { vaultMissing: true });
    const made = await buildProjectCopy({ session: this.s, modules: this.host.modules, profile: this.host.profile(), secrets, keys: this.keys, projectId, check });
    check();
    const head = made.header.history.head?.eventId ?? NO_EVENT;
    if (last !== null && last.body_sha256 === made.header.body.sha256 && last.structure === this.structure) {
      // Même contenu qu'avant (un changement a été défait, ou ne va pas dans une copie) : le fichier du dossier suffit.
      await this.access.write(() => {
        this.s.db.run('UPDATE project_copies SET head_event = ? WHERE file_id = ?', head, last.file_id);
        this.s.db.run('UPDATE project_copy_folders SET head_event = ?, copy_at = ? WHERE folder_id = ?', this.counted(folderId, ring.keyId, head), last.made_at, folderId);
      });
      return;
    }
    const { id } = made.sealed;
    const name = projectCopyFileName(this.tag(folderId), id);
    await this.access.write(() => {
      check();
      this.s.db.run("INSERT INTO project_copies (file_id, folder_id, of_project, file_name, state, made_at) VALUES (?, ?, ?, ?, 'placing', ?)", id, folderId, projectId, name, made.header.createdAt);
    });
    const still = () => {
      try {
        check();
        return true;
      } catch {
        return false;
      }
    };
    // Une erreur laisse la ligne : si seule la réponse du serveur s'est perdue, le prochain passage retrouve le fichier et le relit.
    const written = await dir.write(name, made.parts, still);
    if (written === null) {
      if (!this.s.isClosed) await this.access.write(() => this.s.db.run('DELETE FROM project_copies WHERE file_id = ?', id));
      throw new Stopped();
    }
    let reread: WholeReread | null = null;
    try {
      reread = await rereadCopy(dir, name, ring, true, check);
    } catch (e) {
      if (!isUnbelievable(e)) throw e;
    }
    if (reread === null) await dir.confirm();
    if (reread === null || reread.sha256 !== written.sha256 || reread.header.body.sha256 !== made.header.body.sha256) {
      await dir.remove(name, null).catch(() => undefined);
      await this.access.write(() => this.s.db.run('DELETE FROM project_copies WHERE file_id = ?', id));
      throw new Waits('notReadBack');
    }
    await this.inscribe(folderId, id, reread);
    await this.rotate(dir, folder, id, check);
  }

  private inscribe(folderId: string, id: string, copy: WholeReread): Promise<void> {
    const head = copy.header.history.head?.eventId ?? NO_EVENT;
    return this.access.write(() => {
      this.s.db.run("UPDATE project_copies SET state = 'placed', size = ?, sha256 = ?, body_sha256 = ?, head_event = ?, key_id = ?, structure = ? WHERE file_id = ?", copy.size, copy.sha256, copy.header.body.sha256, head, copy.sealed.keyId, structureOf(copy.header.schema.migrations), id);
      this.s.db.run('UPDATE project_copy_folders SET head_event = ?, copy_at = ? WHERE folder_id = ?', this.counted(folderId, copy.sealed.keyId, head), copy.header.createdAt, folderId);
    });
  }

  /**
   * Garde les dernières copies. Seules partent celles que cette base a inscrites, encore telles qu'elle les a posées, et dont le dernier
   * événement est dans l'historique d'aujourd'hui : la nouvelle en est la suite. Aucune copie d'avant le dernier effacement définitif ne
   * reste : elle porterait encore ce qui a été effacé, quel qu'en soit le genre. Une copie finie par un événement du portefeuille (D-543)
   * part dès qu'une autre la suit : ailleurs, cet événement inconnu la ferait prendre pour une autre suite du projet.
   */
  private async rotate(dir: AppDir, { folder_id: folderId, project_id: projectId }: FolderRow, newest: string, check: () => void): Promise<void> {
    const old = this.placed(folderId).filter((c) => c.file_id !== newest);
    if (old.length === 0) return;
    const purged = this.s.db.get<{ seq: number | null }>("SELECT MAX(seq) AS seq FROM events WHERE project_id = ? AND entity_kind = 'project' AND action = 'purged'", projectId)?.seq ?? 0;
    for (const [i, c] of old.entries()) {
      check();
      const seq = this.seqOf(c.head_event);
      const former = this.reached(c.head_event) !== c.head_event;
      if (seq === null || (i < PROJECT_COPIES_KEPT - 1 && seq >= purged && !former)) continue;
      try {
        await dir.remove(c.file_name, c.sha256);
      } catch (e) {
        // Tenue par une synchronisation ou un antivirus : elle partira au prochain passage.
        if (this.s.isClosed) throw e;
        continue;
      }
      await this.access.write(() => this.s.db.run('DELETE FROM project_copies WHERE file_id = ?', c.file_id));
    }
  }

  /** Copie déjà posée, relue en entier à la demande de la personne. Abîmée : elle ne compte plus, une autre est faite. */
  private async stillWhole(dir: AppDir, copy: CopyRow, ring: ProjectKeyring, check: () => void): Promise<boolean> {
    try {
      if ((await rereadCopy(dir, copy.file_name, ring, true, check))?.sha256 === copy.sha256) return true;
    } catch (e) {
      if (!isUnbelievable(e)) throw e;
    }
    await this.lose(copy.folder_id, [copy.file_id]);
    return false;
  }

  private lose(folderId: string, ids: readonly string[]): Promise<void> {
    return this.access.write(() => {
      for (const id of ids) this.s.db.run('DELETE FROM project_copies WHERE file_id = ?', id);
      // L'écran ne parle plus que de ce qui reste.
      const last = this.placed(folderId)[0];
      this.s.db.run('UPDATE project_copy_folders SET lost_at = ?, head_event = ?, copy_at = ? WHERE folder_id = ?', this.s.now(), last === undefined ? null : this.counted(folderId, last.key_id, last.head_event), last?.made_at ?? null, folderId);
    });
  }

  /**
   * Compare le dossier à ce que la base en sait, avant toute écriture. Rend la dernière copie encore en place. Seuls les noms exacts de
   * l'application comptent : une copie en double faite par une synchronisation n'est ni lue ni touchée.
   */
  private async look(dir: AppDir, folder: FolderRow, ring: ProjectKeyring, check: () => void): Promise<CopyRow | null> {
    const { folder_id: folderId } = folder;
    const present = new Map<string, string>();
    const keyFiles: string[] = [];
    const unfinished: string[] = [];
    let former = 0;
    const listed = await dir.list();
    check();
    const all = !listed.more;
    for (const name of listed.names) {
      const copy = parseProjectCopyName(name);
      if (copy) present.set(copy.fileId, name);
      const keyOf = folderIdOfKeyFile(name);
      if (keyOf !== null && keyOf !== folderId) keyFiles.push(name);
      if (isCopyTemp(name, this.tag(folderId))) unfinished.push(name);
    }
    // Laissés par un arrêt brutal de ce poste : un seul dépôt à la fois, aucun ne s'en sert encore.
    for (const name of unfinished) await dir.remove(name, null).catch(() => check());
    // Un fichier de clé que l'on ne sait pas lire n'est peut-être pas à ce projet : ni compté, ni proposé au retrait.
    for (const name of keyFiles.slice(0, PEEKS_MAX)) {
      if (!this.formerKeys.has(name)) this.formerKeys.set(name, await ownedBy(dir, name, folder));
      if (this.formerKeys.get(name)) former += 1;
    }

    if (all && this.inscribed(folderId).some((c) => !present.has(c.file_id))) await dir.confirm();
    // Écrite mais pas inscrite : l'arrêt est tombé entre les deux. Relue maintenant, elle compte ; illisible, elle part.
    for (const c of this.inscribed(folderId).filter((r) => r.state === 'placing')) {
      let copy: WholeReread | null = null;
      try {
        if (present.has(c.file_id)) copy = await rereadCopy(dir, c.file_name, ring, true, check);
      } catch (e) {
        if (!isUnbelievable(e)) throw e;
        await dir.remove(c.file_name, null);
        present.delete(c.file_id);
      }
      if (copy !== null) await this.inscribe(folderId, c.file_id, copy);
      else if (all) await this.access.write(() => this.s.db.run('DELETE FROM project_copies WHERE file_id = ?', c.file_id));
    }

    await this.takeBack(dir, folder, ring, present, check);
    const placed = this.placed(folderId);
    const known = new Set(placed.map((c) => c.file_id));
    if (all) {
      const gone = placed.filter((c) => !present.has(c.file_id));
      if (gone.some((c) => c === placed[0])) await this.lose(folderId, gone.map((c) => c.file_id));
      else if (gone.length > 0) await this.access.write(() => gone.forEach((c) => this.s.db.run('DELETE FROM project_copies WHERE file_id = ?', c.file_id)));
    }
    let last = this.placed(folderId)[0] ?? null;
    // Taille d'un coup d'œil ; le contenu entier est relu à la pose et quand la personne le demande.
    if (last !== null && present.has(last.file_id)) {
      const seen = await dir.start(last.file_name, 0).catch((e: unknown) => (isUnbelievable(e) ? undefined : Promise.reject(e as Error)));
      if (seen === null) await dir.confirm();
      if (seen?.size !== last.size) {
        known.delete(last.file_id);
        await this.lose(folderId, [last.file_id]);
        last = this.placed(folderId)[0] ?? null;
      }
    }

    const others: OtherProjectCopy[] = [];
    let peeks = 0;
    for (const [fileId, name] of present) {
      if (known.has(fileId)) continue;
      check();
      if (++peeks > PEEKS_MAX) break;
      const seen = await this.peek(dir, fileId, name, folder, ring);
      if (seen === 'former') former += 1;
      else if (seen !== null && !this.knows(seen.head)) others.push({ fileId, at: seen.at, by: seen.by });
    }
    others.sort((a, b) => b.at.localeCompare(a.at));
    const text = JSON.stringify(others);
    const before = this.folderRow(folderId);
    if (all && (before?.others !== text || before.former_files !== former)) {
      await this.access.write(() => this.s.db.run('UPDATE project_copy_folders SET others = ?, former_files = ? WHERE folder_id = ?', text, former, folderId));
    }
    return last;
  }

  /** Cette copie nomme une autre clé que celle d'aujourd'hui. Un en-tête illisible n'en dit rien. */
  private async closedBefore(dir: AppDir, copy: CopyRow, ring: ProjectKeyring): Promise<boolean> {
    if (copy.key_id !== null) return copy.key_id !== ring.keyId;
    const line = await sealedHeaderOf(dir, copy.file_name).catch((e: unknown) => (isUnbelievable(e) ? null : Promise.reject(e as Error)));
    return line !== null && line.keyId !== ring.keyId;
  }

  /**
   * Copies de ce poste, ou d'un poste dont le dossier a été repris, que la base ne suit pas : publiée par un geste dont on n'attendait plus la réponse, ou oubliée pendant une coupure.
   * Relue en entier, et arrêtée à un événement d'ici, une telle copie est de nouveau inscrite : elle partira à son tour, ou dès le prochain
   * passage si elle date d'avant un effacement définitif.
   */
  private async takeBack(dir: AppDir, folder: FolderRow, ring: ProjectKeyring, present: ReadonlyMap<string, string>, check: () => void): Promise<void> {
    const { folder_id: folderId, project_id: projectId } = folder;
    const tracked = new Set(this.inscribed(folderId).map((c) => c.file_id));
    const mine = new Set([this.tag(folderId), ...(JSON.parse(this.folderRow(folderId)?.inherited ?? '[]') as string[])]);
    const strays = [...present].filter(([id, name]) => !tracked.has(id) && !this.unreadable.has(id) && mine.has(parseProjectCopyName(name)!.stationTag));
    for (const [id, name] of strays.slice(0, PEEKS_MAX)) {
      check();
      const seen = await this.peek(dir, id, name, folder, ring);
      if (seen === null || seen === 'former' || !this.knows(seen.head)) continue;
      const copy = await rereadCopy(dir, name, ring, true, check).catch((e: unknown) => (isUnbelievable(e) ? null : Promise.reject(e as Error)));
      if (copy === null) {
        this.unreadable.add(id);
        continue;
      }
      await this.access.write(() => {
        check();
        this.s.db.run("INSERT INTO project_copies (file_id, folder_id, of_project, file_name, state, made_at, size, sha256, body_sha256, head_event, key_id, structure) VALUES (?, ?, ?, ?, 'placed', ?, ?, ?, ?, ?, ?, ?)", id, folderId, projectId, name, copy.header.createdAt, copy.size, copy.sha256, copy.header.body.sha256, seen.head, copy.sealed.keyId, structureOf(copy.header.schema.migrations));
        if (this.placed(folderId)[0]?.file_id === id) this.s.db.run('UPDATE project_copy_folders SET head_event = ?, copy_at = ? WHERE folder_id = ?', this.counted(folderId, copy.sealed.keyId, seen.head), copy.header.createdAt, folderId);
      });
    }
  }

  /** En-tête d'une copie que la base n'a pas inscrite ; `former` : posée sous un ancien rattachement du dossier ; `null` : on n'en sait rien. */
  private async peek(dir: AppDir, fileId: string, name: string, folder: FolderRow, ring: ProjectKeyring): Promise<{ at: string; by: string; head: string } | 'former' | null> {
    const before = this.peeked.get(fileId);
    if (before !== undefined) return before;
    try {
      const line = await sealedHeaderOf(dir, name);
      if (line === null || line.id !== fileId || line.projectId !== folder.project_id) return null;
      if (line.folderId !== folder.folder_id) return 'former';
      const read = await rereadCopy(dir, name, ring, false);
      if (read === null) return null;
      const seen = { at: read.header.createdAt, by: read.header.createdBy.name, head: read.header.history.head?.eventId ?? NO_EVENT };
      this.peeked.set(fileId, seen);
      return seen;
    } catch (e) {
      if (!isUnbelievable(e)) throw e;
      return null;
    }
  }

  /** Un autre Espace de travail a repris ce dossier : l'écran dira quel compte, et quand, d'après la marque qu'il y a laissée. */
  private async noteTaker(folder: FolderRow): Promise<void> {
    const looked = await this.files.look(folder, (dir) => dir.small(PROJECT_HOLDER_FILE, PROJECT_HOLDER_MAX_BYTES)).catch(() => null);
    const found = looked !== null && 'value' in looked && looked.value instanceof Buffer ? parseProjectHolder(looked.value) : null;
    if (found !== null && found.stationTag !== this.tag(found.folderId)) await this.noteHolder(folder.folder_id, found);
  }

  private async noteHolder(folderId: string, { account, at }: ProjectHolder): Promise<void> {
    const text = JSON.stringify({ account, at } satisfies Pick<ProjectHolder, 'account' | 'at'>);
    if (this.folderRow(folderId)?.holder !== text) await this.access.write(() => this.s.db.run('UPDATE project_copy_folders SET holder = ? WHERE folder_id = ?', text, folderId));
  }

  /** Note le passage de ce compte, et retient celui qu'un autre y a laissé. Un avis seulement : un échec ne retient pas la copie. */
  private async passed(dir: AppDir, folderId: string, deposited: boolean, check: () => void): Promise<void> {
    try {
      const bytes = await dir.small(PROJECT_HOLDER_FILE, PROJECT_HOLDER_MAX_BYTES);
      const found = bytes instanceof Buffer ? parseProjectHolder(bytes) : null;
      // Un lien, un fichier trop gros ou d'une version plus récente : laissé tel quel. Une marque d'avant la reprise du dossier est remplacée :
      // elle garderait un nom que plus rien ne met à jour.
      if (bytes === 'unfit' || (bytes !== null && found === null && isNewerHolder(bytes))) return;
      const tag = this.tag(folderId);
      const mine = found !== null && found.stationTag === this.tag(found.folderId) && found.account === this.host.account;
      if (found !== null && !mine) await this.noteHolder(folderId, found);
      const at = this.s.now();
      if (mine && found.folderId === folderId && !deposited && Math.abs(Date.parse(at) - Date.parse(found.at)) < COPY_TIMES.holderMs) return;
      const holder: ProjectHolder = { format: PROJECT_HOLDER_FORMAT, formatVersion: 1, folderId, account: this.host.account, stationTag: tag, at };
      check();
      await dir.put(PROJECT_HOLDER_FILE, `${JSON.stringify(holder, null, 2)}\n`, bytes);
    } catch {
      check();
    }
  }

  /* ------------------------------------------------------------------ Base */

  /** Poste, vu de ce dossier seulement : deux dossiers ne disent pas qu'ils servent au même ordinateur. */
  tag(folderId: string): string {
    return createHash('sha256').update(`project-os/project-copy-station/v1\n${folderId}\n${this.host.stationId}`).digest('hex').slice(0, 12);
  }

  private isLive(projectId: string): boolean {
    return this.s.db.get('SELECT 1 AS x FROM projects WHERE id = ? AND deleted_at IS NULL', projectId) !== undefined;
  }

  private know(folder: StoreTarget): void {
    if (this.folderRow(folder.folder_id) === null) adoptErased(this.s.db, folder);
    this.s.db.run(
      `INSERT INTO project_copy_folders (folder_id, of_project, folder, real_folder, own_tag) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (folder_id) DO UPDATE SET folder = excluded.folder, real_folder = excluded.real_folder, own_tag = excluded.own_tag
       WHERE folder IS NOT excluded.folder OR real_folder IS NOT excluded.real_folder OR own_tag IS NOT excluded.own_tag`,
      folder.folder_id,
      folder.project_id,
      folder.folder,
      folder.real_folder,
      this.tag(folder.folder_id),
    );
  }

  private async note(folder: FolderRow, wait: ProjectFolderCause | ProjectCopyWait | null): Promise<void> {
    const before = this.folderRow(folder.folder_id);
    if (before === null || before.waiting === wait) return;
    await this.access.write(() => this.s.db.run('UPDATE project_copy_folders SET waiting = ?, waiting_since = ? WHERE folder_id = ?', wait, wait === null ? null : (before.waiting_since ?? this.s.now()), folder.folder_id));
  }

  private folderRow(folderId: string): CopyFolderRow | null {
    return this.s.db.get<CopyFolderRow>('SELECT * FROM project_copy_folders WHERE folder_id = ?', folderId) ?? null;
  }
  private folderOf(projectId: string): CopyFolderRow | null {
    const folder = this.access.kept(projectId);
    return folder && this.folderRow(folder.folder_id);
  }

  /** De la plus avancée dans l'historique à la plus ancienne ; jamais d'après l'horloge, qui peut être déréglée. */
  private inscribed(folderId: string): CopyRow[] {
    const place = (head: string | null) => this.s.db.get<{ seq: number }>('SELECT seq FROM events WHERE id = ?', this.reached(head))?.seq ?? 0;
    return this.s.db
      .all<CopyRow>('SELECT * FROM project_copies WHERE folder_id = ? ORDER BY rowid DESC', folderId)
      .map((copy) => ({ copy, seq: place(copy.head_event) }))
      .sort((a, b) => b.seq - a.seq)
      .map(({ copy }) => copy);
  }
  private placed(folderId: string): CopyRow[] {
    return this.inscribed(folderId).filter((c) => c.state === 'placed');
  }

  /** Cet événement est dans l'historique d'ici, et pas dans une suite gardée à part : la copie qui s'y arrête est un état passé de cette base. */
  private knows(eventId: string | null): boolean {
    return this.seqOf(eventId) !== null;
  }
  /** Place d'un événement dans l'historique d'ici ; `null` : il n'y est pas, ou plus. */
  private seqOf(eventId: string | null): number | null {
    if (eventId === null) return null;
    return eventId === NO_EVENT ? 0 : (this.s.db.get<{ seq: number }>(`SELECT seq FROM events WHERE id = ? AND ${liveEvent(this.s.db, 'events')}`, eventId)?.seq ?? null);
  }

  /** Dernier événement du projet qui va dans une copie, avant la place `before` s'il le faut. */
  headOf(projectId: string, before = Number.MAX_SAFE_INTEGER): string {
    for (;;) {
      const events = this.s.db.all<{ id: string; seq: number; action: string; entity_kind: string }>(`SELECT id, seq, action, entity_kind FROM events WHERE project_id = ? AND seq < ? AND ${liveEvent(this.s.db, 'events')} ORDER BY seq DESC LIMIT 20`, projectId, before);
      const found = events.find((e) => !isStationHistory(e, this.eventKinds));
      if (found) return found.id;
      if (events.length < 20) return NO_EVENT;
      before = events[events.length - 1]!.seq;
    }
  }

  /**
   * Dernier changement du projet que porte une copie arrêtée à `head`. Une copie d'avant D-543 a pu finir par un événement du portefeuille,
   * qui ne part plus : elle vaut celle qui s'arrête juste avant lui.
   */
  private reached(head: string | null): string | null {
    const e = head === null ? undefined : this.s.db.get<{ project_id: string; seq: number; action: string }>('SELECT project_id, seq, action FROM events WHERE id = ?', head);
    return e !== undefined && isPortfolioEvent(e.action) ? this.headOf(e.project_id, e.seq) : head;
  }

  private behind(projectId: string): boolean {
    if (!this.isLive(projectId)) return false;
    const folder = this.folderOf(projectId);
    return this.reached(folder?.head_event ?? null) !== this.headOf(projectId) || this.outdated(folder?.folder_id);
  }
  /** La dernière copie posée date d'avant une mise à jour de Project OS : elle est à refaire, même si rien n'a changé dans le projet. */
  private outdated(folderId: string | undefined): boolean {
    const last = folderId === undefined ? undefined : this.placed(folderId)[0];
    return last !== undefined && last.structure !== this.structure;
  }

  /* ------------------------------------------------------------------ Écran */

  /** D'après la base et la mémoire seules : jamais un appel au dossier. */
  state(projectId: string): ProjectCopyState {
    this.s.projects.get(projectId);
    const folder = this.access.kept(projectId);
    const none: ProjectCopyState = { projectId, status: 'none', copyAt: null, waiting: null, late: false, others: [], lostAt: null, keyRefusal: null, holder: null, formerFiles: 0, versions: { total: 0, left: 0, unfit: 0, absent: 0 }, sharing: { password: false, waiting: false, dropped: false }, running: false, aside: { leaves: false, stays: [] } };
    const row = folder && this.folderRow(folder.folder_id);
    none.aside = this.aside(projectId, folder !== null && row?.waiting !== 'otherFolder' ? folder.folder_id : null);
    if (!folder) return none;
    const running = this.running.has(projectId) && !this.following;
    const versions = this.versions.state(projectId, folder.folder_id);
    const behind = this.behind(projectId);
    const sharing = this.keys.sharing(folder.folder_id);
    // Clé changée depuis la dernière copie : le retard part de ce geste, pas du choix du dossier.
    const rekeyed = row !== null && row.head_event === null && row.copy_at !== null;
    const renewedAt = () => row?.waiting_since ?? (sharing.waiting ? null : this.keys.placedAt(folder.folder_id)) ?? this.s.now();
    const since = !behind ? null : rekeyed ? renewedAt() : this.behindSince(projectId, row?.head_event ?? null, folder.chosen_at);
    const late = since !== null && Date.parse(this.s.now()) - Date.parse(since) >= COPY_TIMES.lateMs;
    if (!row) return { ...none, status: 'never', late, versions, sharing, running };
    const seen = new Set(JSON.parse(row.seen) as string[]);
    const holder = row.holder === null ? null : (JSON.parse(row.holder) as { account: string; at: string });
    return {
      projectId,
      status: row.waiting !== null ? 'waiting' : row.copy_at === null ? 'never' : behind ? 'behind' : 'upToDate',
      copyAt: row.copy_at,
      waiting: row.waiting === null ? null : { cause: row.waiting, message: messageOf(row.waiting), since: row.waiting_since ?? this.s.now() },
      late,
      others: (JSON.parse(row.others) as OtherProjectCopy[]).filter((o) => !seen.has(o.fileId)),
      lostAt: row.lost_at,
      keyRefusal: this.keys.refusalOf(folder.folder_id),
      sharing,
      holder: holder && { account: holder.account, sameAccount: holder.account === this.host.account, at: holder.at },
      formerFiles: row.former_files,
      versions,
      running,
      aside: none.aside,
    };
  }

  /** Copies mises de côté : dans le dossier `current`, elles partiraient avec une suppression définitive ; ailleurs, rien ne les y retire. */
  private aside(projectId: string, current: string | null): ProjectCopyState['aside'] {
    const folders = asideFolders(this.s.db, projectId);
    const stays = folders.filter((id) => id !== current).flatMap((id) => this.folderRow(id)?.folder ?? []);
    return { leaves: current !== null && folders.includes(current), stays };
  }

  /** Date du premier changement qui n'est pas dans la dernière copie. */
  private behindSince(projectId: string, head: string | null, chosenAt: string): string {
    if (head === null) return chosenAt;
    for (let after = this.seqOf(head) ?? 0; ; ) {
      const events = this.s.db.all<{ at: string; seq: number; action: string; entity_kind: string }>(`SELECT at, seq, action, entity_kind FROM events WHERE project_id = ? AND seq > ? AND ${liveEvent(this.s.db, 'events')} ORDER BY seq LIMIT 50`, projectId, after);
      const found = events.find((e) => !isStationHistory(e, this.eventKinds));
      // Rien ne manque : la copie date d'avant une mise à jour, le retard part de l'ouverture.
      if (found || events.length < 50) return found?.at ?? (this.seqOf(head) === null ? chosenAt : this.openedAt);
      after = events[events.length - 1]!.seq;
    }
  }

  /** La personne a lu un avis : `others`, ces copies restent dans le dossier et ne sont plus signalées ; `lost`, copie disparue. */
  acknowledge(projectId: string, what: 'others' | 'lost' | 'password'): ProjectCopyState {
    const row = this.folderOf(projectId);
    if (row && what === 'password') this.s.tx(() => this.keys.forgetDropped(row.folder_id));
    else if (row && what === 'lost') this.s.tx(() => this.s.db.run('UPDATE project_copy_folders SET lost_at = NULL WHERE folder_id = ?', row.folder_id));
    else if (row) {
      const ids = (JSON.parse(row.others) as OtherProjectCopy[]).map((o) => o.fileId);
      this.s.tx(() => this.s.db.run('UPDATE project_copy_folders SET seen = ?, holder = NULL WHERE folder_id = ?', JSON.stringify(ids), row.folder_id));
    }
    return this.state(projectId);
  }

  /** Clé des projets : ce qu'un renouvellement changerait, et où en est le dernier. Jamais un appel au dossier. */
  keysReport(): ProjectKeysReport {
    const rows = this.s.db.all<{ projectId: string; projectName: string; folderId: string; dropped: string | null; renewal: 'due' | 'done' | null; refusal: ProjectKeyRefusal | null; waiting: CopyFolderRow['waiting'] }>(
      `SELECT p.id AS projectId, p.name AS projectName, k.folder_id AS folderId, k.password_dropped_at AS dropped, k.renewal, k.refusal, c.waiting
       FROM project_copy_keys k JOIN project_folders f ON f.folder_id = k.folder_id AND f.kept = 1 JOIN projects p ON p.id = k.project_id
       LEFT JOIN project_copy_folders c ON c.folder_id = k.folder_id WHERE p.deleted_at IS NULL ORDER BY p.name, p.id`,
    );
    const named = ({ projectId, projectName }: (typeof rows)[number]): NamedProject => ({ projectId, projectName });
    const elsewhere = rows.filter((r) => r.renewal === 'due' && r.waiting === 'otherFolder');
    const followed = rows.filter((r) => r.renewal !== null && !elsewhere.includes(r));
    const left = followed.filter((r) => r.renewal === 'due');
    return {
      folders: rows.length,
      withPassword: rows.filter((r) => this.keys.sharing(r.folderId).password).map(named),
      dropped: rows.filter((r) => r.dropped !== null).map(named),
      renewal:
        left.length + elsewhere.length === 0
          ? null
          : {
              done: followed.length - left.length,
              total: followed.length,
              left: left.map((r) => ({ ...named(r), needsYou: r.refusal !== null, reason: r.refusal !== null ? PROJECT_KEY_REFUSALS[r.refusal] : r.waiting !== null ? messageOf(r.waiting) : 'La nouvelle copie se fera dans quelques instants.' })),
              elsewhere: elsewhere.map(named),
            },
    };
  }

  /** Les projets tenus par un autre Espace de travail ne sont plus nommés. */
  keysSeen(): ProjectKeysReport {
    this.s.tx(() => this.s.db.run("UPDATE project_copy_keys SET renewal = NULL WHERE renewal = 'due' AND folder_id IN (SELECT folder_id FROM project_copy_folders WHERE waiting = 'otherFolder')"));
    return this.keysReport();
  }

  /** Geste de la personne : la réponse, ou l'état du moment si le dossier est lent. La suite, échec compris, se lit alors dans l'état. */
  async answer(projectId: string, gesture: Promise<ProjectCopyState>): Promise<ProjectCopyState> {
    let timer: NodeJS.Timeout | undefined;
    const slow = new Promise<null>((done) => (timer = setTimeout(done, COPY_TIMES.answerMs, null)));
    try {
      return (await awayFromQueue(() => Promise.race([gesture, slow]))) ?? this.state(projectId);
    } finally {
      clearTimeout(timer);
      gesture.catch(() => undefined);
    }
  }

  /** Le refus remonte tant que rien n'a changé. Ensuite, un fichier de clé pas encore dans le dossier se lit dans l'état. */
  async setPassword(projectId: string, password: string | null): Promise<ProjectCopyState> {
    const placed = await this.exclusive(() => this.access.kept(projectId), () => this.keys.setPassword(projectId, password));
    if (placed.state !== 'placed') this.soon(projectId);
    return this.state(projectId);
  }

  /** La clé est changée dès que `renew` a rendu la main : une copie qui tarde ou qui échoue se lit alors dans l'état. */
  async changeKey(projectId: string, password: string | null): Promise<ProjectCopyState> {
    await this.exclusive(() => this.access.kept(projectId), () => this.keys.renew(projectId, password));
    return this.answer(projectId, this.update(projectId)).catch(() => this.state(projectId));
  }

  /** Reprend la clé du dossier, puis dépose. Le refus éventuel est dans l'état rendu. */
  async adoptKey(projectId: string): Promise<ProjectCopyState> {
    await this.exclusive(() => this.access.kept(projectId), () => this.keys.adopt(projectId));
    return this.update(projectId);
  }

  async restoreKey(projectId: string): Promise<ProjectCopyState> {
    await this.exclusive(() => this.access.kept(projectId), () => this.keys.restore(projectId));
    return this.update(projectId);
  }

  /** Retire les restes d'anciens rattachements, une fois la copie d'aujourd'hui relue en entier. */
  async clearFormer(projectId: string): Promise<ProjectCopyState> {
    const now = await this.update(projectId);
    if (now.status !== 'upToDate') throw new PosError('CONFLICT', 'La copie du projet n’est pas à jour. Mettez-la à jour d’abord : les anciennes n’ont pas été retirées.');
    await this.exclusive(() => this.access.kept(projectId), async () => {
      const folder = this.access.kept(projectId);
      if (!folder) return;
      const done = await this.files.enter(folder, true, (dir) => withdrawFormer(this.s, this.access, this.keys, dir, folder));
      if ('waiting' in done) throw new PosError('CONFLICT', `${messageOf(done.waiting)} Des anciennes copies sont encore dans le dossier.`);
      if (!done.value) throw new PosError('CONFLICT', VERSIONS_STAY);
    });
    return this.update(projectId);
  }
}

const VERSIONS_STAY =
  'Les anciennes copies ont été retirées. D’anciennes versions de documents y restent, avec leur clé : elles n’ont pas pu être relues dans l’Espace de travail, et ce dossier en a peut-être le seul bon exemplaire.';

const vaultFlag = (e: unknown, flag: 'vaultLocked' | 'vaultMissing'): boolean => PosError.is(e) && (e.details as Record<string, unknown> | undefined)?.[flag] === true;

/** Marque de passage écrite par une version plus récente. */
function isNewerHolder(bytes: Buffer): boolean {
  try {
    return Number((JSON.parse(bytes.toString('utf8')) as { formatVersion?: unknown } | null)?.formatVersion) > 1;
  } catch {
    return false;
  }
}

/** L'erreur du coffre lui-même, que l'écran sait traduire en demande d'ouverture. */
function vaultLocked(secrets: SecretStore): unknown {
  try {
    secrets.get('projectfile/signing-key');
    return new Waits('signature');
  } catch (e) {
    return e;
  }
}

function waitOf(e: unknown): ProjectCopyWait {
  if (e instanceof Waits) return e.wait;
  const reason = PosError.is(e) ? (e.details as { reason?: unknown } | undefined)?.reason : undefined;
  if (reason === 'too_big') return 'tooBig';
  if (reason === 'unwritable') return 'unwritable';
  if (reason === 'changed') return 'busy';
  if (reason === 'signing_unavailable' || vaultFlag(e, 'vaultMissing')) return 'noVault';
  return vaultFlag(e, 'vaultLocked') ? 'signature' : 'failed';
}

const messageOf = (wait: ProjectFolderCause | ProjectCopyWait): string => (wait in PROJECT_COPY_WAITS ? PROJECT_COPY_WAITS[wait as ProjectCopyWait] : PROJECT_FOLDER_CAUSES[wait as ProjectFolderCause].message);
