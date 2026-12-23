/**
 * Sauvegarde sur un serveur (`docs/conception/SAUVEGARDE_PARTAGE.md`). La partie locale n'y touche jamais elle-même, car un serveur muet la
 * figerait : une archive est finie sur le poste, puis posée par le programme des dossiers partagés ; un fichier à lire est apporté sur le
 * poste par ce programme. Le module travaille sur le poste, avec ses contrôles et ses messages, et rend le chemin choisi.
 *
 * Le disque du poste et une clé USB gardent l'accès direct : rien n'y passe par ici, sauf la question « est-ce un serveur ? ».
 */
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fsErrorMessage } from '../../../core/backup/errors';
import { PosError } from '../../../core/contracts/errors';
import { formatSize } from '../../../core/domain/text';
import { awayFromQueue } from '../../shared/call-place';
import { stampSync } from '../../shared/files-io';
import { sharedFolders } from '../../shared/folders';
import type { GestureArgs, GestureName, GestureResult } from '../../shared/gestures';
import { TEST_SERVERS, locationOf } from '../../shared/location';
import type { PlaceLook } from '../../shared/place';
import { SHARED_FOLDER_RULES } from '../../shared/rules';
import { isAwayFrom, onPaths } from '../../shared/station';
import { relationOf } from '../../util/folder-relation';
import { LINK_REFUSAL } from '../../util/bounded-file';
import { temporaryFolder } from '../../util/private-dir';
import { isSilent } from '../../util/temp-files';
import type { WorkspaceSession } from '../../workspace/session';
import type { ModuleContext } from '../types';
import { FREE_SPACE_MARGIN_BYTES, freeSpace } from './archive';
import { cancelledError, cleanStaleTemps, finishTemp, writeMarker, type RunControl } from './operation';
import { peekPosencHeader } from './posenc-header';
import { ON_DISK, type Sight } from './rotation';
import { detectSyncedFolder, type SyncedFolder } from './synced-folder';

const WORK_PREFIX = 'project-os-sauvegarde-';
/** Attente d'un écran qui raconte les sauvegardes : au-delà, il s'affiche sans dire ce qu'il y a sur le serveur. */
const SCREEN_MS = 800;
/** Premier lancement du programme à part, en plus : un antivirus peut le ralentir, et le disque n'y est pour rien. */
const START_MS = 3_000;
/** Fermeture de l'Espace de travail vue pendant l'attente d'un serveur. */
const CLOSED_CHECK_MS = 100;
/** Durée pendant laquelle une sauvegarde chiffrée apportée sur le poste sert encore : contrôler, puis restaurer. */
const LENT_MS = 10 * 60_000;

/** Restes d'un programme arrêté d'un coup : retirés au lancement et avant chaque nouvelle préparation. */
export const cleanStationWork = (): void => void cleanStaleTemps(tmpdir(), WORK_PREFIX);

/** Dossier de travail privé, sur le poste ; à finir par `finishTemp`. */
export function newStationWork(kind: string): string {
  cleanStationWork();
  const work = temporaryFolder(WORK_PREFIX);
  writeMarker(work, kind);
  return work;
}

/** Refus avant d'écrire : le poste n'a pas la place de préparer ou de recevoir ce fichier. `action` : « préparer la sauvegarde ». */
export function requireRoom(bytes: number, action: string, wayOut = 'Libérez de la place, puis réessayez.'): void {
  const free = freeSpace(tmpdir());
  if (free === null || free >= bytes + FREE_SPACE_MARGIN_BYTES) return;
  throw new PosError(
    'VALIDATION',
    `Il manque de la place sur ce poste pour ${action} : il faut ${formatSize(bytes + FREE_SPACE_MARGIN_BYTES)}, il reste ${formatSize(free)}. Rien n’a été écrit. ${wayOut}`,
    { code: 'ENOSPC', required: bytes, available: free, stationFull: true },
  );
}

/** Après une attente : l'espace a pu être fermé entre-temps. */
export function requireOpen(s: Pick<WorkspaceSession, 'isClosed'>): void {
  if (s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', 'L’Espace de travail a été fermé pendant ce geste. Rouvrez-le, puis recommencez.');
}

/** Une fermeture de l'espace vaut un arrêt demandé : personne n'attend plus. */
function stopping(ctl: RunControl | undefined, isClosed: () => boolean): { signal: AbortSignal; end: () => void } {
  const stop = new AbortController();
  const abort = () => stop.abort();
  if (ctl?.signal?.aborted) abort();
  ctl?.signal?.addEventListener('abort', abort, { once: true });
  const timer = setInterval(() => (isClosed() ? abort() : undefined), CLOSED_CHECK_MS);
  timer.unref();
  return {
    signal: stop.signal,
    end: () => {
      clearInterval(timer);
      ctl?.signal?.removeEventListener('abort', abort);
    },
  };
}

interface AskOptions {
  silenceMs?: number;
  signal?: AbortSignal | undefined;
  onMoved?: ((bytes: number) => void) | undefined;
  /** Le geste a échoué : début de la phrase dite à la personne. */
  failure: string;
  /** À la place de `failure` quand la réponse manque : le geste a pu aboutir quand même. */
  unheard?: string;
  /** Une longue copie a son propre programme : elle ne retarde pas « ce dossier répond-il ? », et n'est pas accusée à sa place. */
  copying?: boolean;
}

async function ask<N extends GestureName>(path: string, name: N, args: GestureArgs<N>, { silenceMs = SHARED_FOLDER_RULES.gestureMs, signal, onMoved, failure, unheard, copying }: AskOptions): Promise<GestureResult<N>> {
  const unreachable = (cause: string) => new PosError('NOT_FOUND', `Le dossier choisi ne répond plus. ${unheard ?? failure} Réessayez quand il répondra de nouveau.`, { reason: 'notReachable', cause, path });
  let answer;
  try {
    const at = locationOf(path);
    answer = await sharedFolders.run(copying ? `${at} (copie)` : at, dirname(path), name, args, { silenceMs, signal, onMoved });
  } catch (e) {
    if (signal?.aborted) throw cancelledError();
    if (PosError.is(e)) throw e;
    if (isSilent(e)) throw unreachable('location');
    const code = (e as NodeJS.ErrnoException).code;
    throw new PosError('VALIDATION', `${failure} ${fsErrorMessage(code) ?? (e as Error).message}`, { path, code, message: (e as Error).message });
  }
  if ('value' in answer) return answer.value;
  if (signal?.aborted) throw cancelledError();
  throw unreachable(answer.silent);
}

/** Emplacement donné au module : le chemin choisi lui-même, ou son image sur le poste et de quoi l'envoyer. */
export interface Destination {
  path: string;
  /** Le fichier fini est posé à la place choisie ; rend son chemin. Absent : la destination est sur le poste. */
  deliver?: () => Promise<string>;
  /** Avec `deliver` : refuse ce que le poste n'a pas la place de préparer. */
  requireRoom?: (bytes: number) => void;
}
/** Dossier donné au module pour y écrire une arborescence. */
export interface TreeDestination {
  path: string;
  deliver?: () => Promise<void>;
}
/** Refus d'une destination dans l'Espace de travail ouvert, et dans n'importe quel autre s'il est dit. */
export interface InsideRefusal {
  open: string;
  any?: string;
}

interface Lent {
  path: string;
  stamp: string | null;
  work: string;
  here: string;
  timer: NodeJS.Timeout;
}

/** Accès du module aux emplacements choisis : directs sur le poste, par le programme des dossiers partagés sur un serveur. */
export class AwayPlaces {
  private lent: Lent | null = null;

  constructor(private readonly ctx: ModuleContext) {
    cleanStationWork();
    // Une copie prêtée ne survit pas à l'Espace de travail ouvert pendant qu'elle est venue.
    ctx.app.onWorkspaceChanged(() => this.dropLent());
  }

  private workspace = (): string | null => this.ctx.app.currentSession?.info.directory ?? null;

  /** Ailleurs que sur les disques du poste, sur le texte du chemin : seul le programme à part y regarde. */
  isAway = (path: string): boolean => isAwayFrom(path, [this.ctx.app.opts.settingsDir, this.workspace()]);

  /** Ce que le programme à part voit d'un emplacement éloigné ; `null` : il est sur le poste. */
  async look(path: string, failure: string, signal?: AbortSignal): Promise<PlaceLook | null> {
    if (!this.isAway(path)) return null;
    const seen = await ask(path, 'lookAtPlace', { path, workspace: this.workspace() }, { failure, signal, silenceMs: SHARED_FOLDER_RULES.probeMs });
    return { ...seen, network: seen.network || TEST_SERVERS.includes(locationOf(path)) };
  }

  /** Sur un serveur ; une clé USB ou un disque branché au poste n'en est pas un. */
  private async lookOnServer(path: string, failure: string, signal: AbortSignal): Promise<PlaceLook | null> {
    const seen = await this.look(path, failure, signal);
    return seen?.network ? seen : null;
  }

  /** Refus communs d'une destination vue sur un serveur. */
  private refuse(seen: PlaceLook, path: string, inside: InsideRefusal): void {
    if (seen.inWorkspace) throw new PosError('VALIDATION', inside.open, { path });
    if (inside.any !== undefined && seen.inAnyWorkspace) throw new PosError('VALIDATION', inside.any, { path });
    if (seen.link) throw new PosError('VALIDATION', LINK_REFUSAL(path), { path, link: true });
  }

  /** Les deux chemins mènent-ils au même fichier ? Faux si l'un est sur le poste et l'autre ailleurs. */
  async sameFile(a: string, b: string, failure: string, signal?: AbortSignal): Promise<boolean> {
    if (!this.isAway(a) || !this.isAway(b)) return false;
    return (await this.look(a, failure, signal))!.real === (await this.look(b, failure, signal))!.real;
  }

  /**
   * Mène `make` avec une destination : celle qui a été choisie, ou son image sur le poste, où un fichier vide tient la place de celui qui
   * s'y trouve déjà. `numbered` : un nom pris devient « (2) ». `action` : « préparer la sauvegarde ».
   */
  async toFile<T>(chosen: string, opts: { ctl: RunControl; isClosed: () => boolean; inside: InsideRefusal; action: string; numbered?: boolean }, make: (to: Destination) => Promise<T>): Promise<T> {
    // Sur le poste : tout de suite, sans même une attente. L'instantané d'une sauvegarde est celui de l'instant où elle est demandée.
    const path = resolve(chosen);
    if (!this.isAway(path)) return make({ path: chosen });
    const failure = SEND_FAILED;
    const stop = stopping(opts.ctl, opts.isClosed);
    try {
      const seen = await this.lookOnServer(path, failure, stop.signal);
      if (seen === null) return await make({ path: chosen });
      this.refuse(seen, path, opts.inside);
      const work = newStationWork('sauvegarde vers un dossier partagé');
      const dir = join(work, 'envoi');
      const back: [string, string][] = [[dir, dirname(path)]];
      let sent = false;
      try {
        // Dossier absent, ou un fichier à sa place : le module le dit lui-même, avec ses mots.
        if (seen.folder === 'notAFolder') writeFileSync(dir, '');
        else if (seen.folder === 'there') mkdirSync(dir, { mode: 0o700 });
        const here = join(dir, basename(path));
        if (seen.kind === 'dir' || seen.kind === 'other') mkdirSync(here);
        else if (seen.kind === 'file') writeFileSync(here, '', { mode: 0o600 });
        const placeholder = seen.kind === 'file' ? stampSync(here) : null;
        const deliver = async (): Promise<string> => {
          sent = true;
          if (stampSync(here) === placeholder) throw new Error('Rien n’a été préparé sur le poste.');
          const progress = sending(opts.ctl, here);
          const done = await ask(path, 'depositWhole', { source: here, target: path, replacing: seen.kind === 'file' && !opts.numbered ? seen.stamp : null, numbered: opts.numbered }, { failure, unheard: SEND_UNHEARD, signal: stop.signal, silenceMs: SHARED_FOLDER_RULES.chunkMs, onMoved: progress, copying: true });
          if (done === 'taken') throw new PosError('CONFLICT', `Le fichier « ${basename(path)} » existe déjà : rien n’a été remplacé.`, { path });
          if (done === 'edited') throw new PosError('CONFLICT', `Le fichier « ${basename(path)} » vient d’être modifié par quelqu’un d’autre : rien n’a été remplacé. Recommencez.`, { path });
          return done.path;
        };
        return onPaths(await make({ path: here, deliver, requireRoom: (bytes) => requireRoom(bytes, opts.action, OTHER_DISK) }), back);
      } catch (e) {
        throw sent ? withPaths(e, back) : stationFull(withPaths(e, back));
      } finally {
        finishTemp(work);
      }
    } finally {
      stop.end();
    }
  }

  /** Mène `make` avec un dossier à remplir ; sur un serveur, le dossier est fini sur le poste puis posé entier. */
  async toTree<T>(chosen: string, opts: { ctl: RunControl; isClosed: () => boolean; inside: InsideRefusal }, make: (to: TreeDestination) => Promise<T>): Promise<T> {
    const path = resolve(chosen);
    if (!this.isAway(path)) return make({ path: chosen });
    const failure = SEND_FAILED;
    const stop = stopping(opts.ctl, opts.isClosed);
    try {
      const seen = await this.lookOnServer(path, failure, stop.signal);
      if (seen === null) return await make({ path: chosen });
      this.refuse(seen, path, opts.inside);
      if (seen.folderLink) throw new PosError('VALIDATION', `Le dossier « ${basename(dirname(path))} » qui recevrait la copie est un lien : il n’est jamais suivi. Choisissez un dossier ordinaire. Rien n’a été écrit.`, { path: dirname(path) });
      if (seen.folder !== 'there') throw new PosError('NOT_FOUND', `Le dossier de destination n’existe pas : ${dirname(path)}`, { path: dirname(path) });
      const names = seen.kind === 'dir' ? await ask(path, 'names', { dir: path }, { failure, signal: stop.signal }) : [];
      const work = newStationWork('dossier vers un dossier partagé');
      const dir = join(work, 'envoi');
      const back: [string, string][] = [[dir, dirname(path)]];
      let sent = false;
      try {
        mkdirSync(dir, { mode: 0o700 });
        const here = join(dir, basename(path));
        if (seen.kind === 'file' || seen.kind === 'other') writeFileSync(here, '');
        if (seen.kind === 'dir') {
          mkdirSync(here);
          // Un dossier qui n'est pas vide est refusé par le module.
          if ((names ?? []).length > 0) writeFileSync(join(here, 'occupe'), '');
        }
        const deliver = async (): Promise<void> => {
          sent = true;
          const files = (await readdir(here, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name).slice(here.length + 1).replaceAll('\\', '/'));
          opts.ctl.onProgress?.({ phase: SENDING, doneBytes: 0, totalBytes: 0, currentEntry: null });
          const done = await ask(path, 'depositTree', { source: here, files, target: path, replacing: seen.kind === 'dir' }, { failure, unheard: SEND_UNHEARD, signal: stop.signal, silenceMs: SHARED_FOLDER_RULES.chunkMs, copying: true });
          if (done === 'taken') throw new PosError('CONFLICT', `Le dossier « ${basename(path)} » vient d’être rempli ou créé par quelqu’un d’autre : rien n’a été écrit. Choisissez un autre nom.`, { path });
        };
        return onPaths(await make({ path: here, deliver }), back);
      } catch (e) {
        throw sent ? withPaths(e, back) : stationFull(withPaths(e, back));
      } finally {
        finishTemp(work);
      }
    } finally {
      stop.end();
    }
  }

  /** Mène `read` sur le fichier choisi, ou sur sa copie apportée du serveur. */
  async fromFile<T>(chosen: string, opts: { ctl?: RunControl | undefined; isClosed?: () => boolean }, read: (path: string) => Promise<T>): Promise<T> {
    const path = resolve(chosen);
    if (!this.isAway(path)) return read(chosen);
    const stop = stopping(opts.ctl, opts.isClosed ?? (() => false));
    try {
      const failure = 'Ce fichier n’a pas pu être lu. Rien n’a été modifié.';
      const seen = await this.lookOnServer(path, failure, stop.signal);
      if (seen === null) return await read(chosen);
      if (seen.link) throw new PosError('VALIDATION', LINK_REFUSAL(path), { path, link: true });
      const known = this.take(path, seen.stamp);
      const work = known?.work ?? newStationWork('fichier lu sur un dossier partagé');
      const dir = join(work, 'recu');
      const here = join(dir, basename(path));
      const back: [string, string][] = [[dir, dirname(path)]];
      let keep = known !== null;
      try {
        if (known === null) {
          mkdirSync(dir, { mode: 0o700 });
          if (seen.kind === 'dir' || seen.kind === 'other') mkdirSync(here);
          else if (seen.kind === 'file') {
            requireRoom(seen.size, 'lire ce fichier depuis le dossier partagé');
            const report = moving(opts.ctl, 'Lecture depuis le dossier partagé', seen.size);
            const fetched = await ask(path, 'fetchChosen', { path, target: here, maxBytes: null }, { failure, signal: stop.signal, silenceMs: SHARED_FOLDER_RULES.chunkMs, onMoved: report, copying: true });
            if (fetched === 'link') throw new PosError('VALIDATION', LINK_REFUSAL(path), { path, link: true });
            // Changé pendant sa lecture : ce qui est arrivé vaut pour cette fois, le module le contrôle en entier.
            keep = encrypted(here) && (await this.look(path, failure, stop.signal))?.stamp === seen.stamp;
          }
        }
        return onPaths(await read(here), back);
      } catch (e) {
        throw withPaths(e, back);
      } finally {
        if (keep) this.lend({ path, stamp: seen.stamp, work, here });
        else finishTemp(work);
      }
    } finally {
      stop.end();
    }
  }

  /** Copie chiffrée déjà apportée, si le fichier du serveur est resté le même ; l'appelant en devient responsable. */
  private take(path: string, stamp: string | null): Lent | null {
    const lent = this.lent;
    if (lent === null) return null;
    clearTimeout(lent.timer);
    this.lent = null;
    if (lent.path === path && stamp !== null && lent.stamp === stamp && stampSync(lent.here) !== null) return lent;
    finishTemp(lent.work);
    return null;
  }

  private lend(copy: Omit<Lent, 'timer'>): void {
    this.dropLent();
    const timer = setTimeout(() => this.dropLent(), LENT_MS);
    timer.unref();
    this.lent = { ...copy, timer };
  }

  private dropLent(): void {
    if (this.lent === null) return;
    clearTimeout(this.lent.timer);
    finishTemp(this.lent.work);
    this.lent = null;
  }

  /** Geste d'un passage programmé ou d'un écran, sur un emplacement éloigné. */
  ask<N extends GestureName>(path: string, name: N, args: GestureArgs<N>, failure: string, silenceMs?: number): Promise<GestureResult<N>> {
    return ask(path, name, args, { failure, ...(silenceMs === undefined ? {} : { silenceMs }) });
  }

  /**
   * Ce que l'écran voit des sauvegardes programmées : le poste directement, un serveur par le programme à part. Un serveur qui tarde rend
   * ses dossiers inconnus (« injoignable »), jamais vides.
   */
  async sightOf(files: readonly { directory: string; name: string }[], destination: string): Promise<Sight> {
    const folders = new Map<string, string | null>();
    const seen = new Map<string, { size: number; writable: boolean } | null>();
    const byPlace = new Map<string, { folders: Set<string>; files: Set<string> }>();
    const at = (path: string) => {
      const key = locationOf(path);
      let place = byPlace.get(key);
      if (place === undefined) byPlace.set(key, (place = { folders: new Set(), files: new Set() }));
      return place;
    };
    for (const dir of [destination, ...files.map((f) => f.directory)]) if (this.isAway(dir)) at(dir).folders.add(dir);
    for (const f of files) if (this.isAway(f.directory)) at(f.directory).files.add(join(f.directory, f.name));
    if (byPlace.size === 0) return ON_DISK;
    await this.glance([...byPlace].map(([key, place]) => [key, [...place.folders][0]!] as const), () =>
      Promise.all(
        [...byPlace.values()].map(async (place) => {
          const [dirs, paths] = [[...place.folders], [...place.files]];
          const answer = await ask(join(dirs[0]!, 'x'), 'lookAtCopies', { folders: dirs, files: paths }, { failure: '', silenceMs: SHARED_FOLDER_RULES.probeMs }).catch(() => null);
          if (answer === null) return;
          dirs.forEach((dir, i) => folders.set(dir, answer.folders[i] ?? null));
          paths.forEach((path, i) => seen.set(path, answer.files[i] ?? null));
        }),
      ),
    );
    return {
      folder: (dir) => (this.isAway(dir) ? (folders.get(dir) ?? null) : ON_DISK.folder(dir)),
      file: (path) => (this.isAway(path) ? (seen.get(path) ?? null) : ON_DISK.file(path)),
      inWorkspace: (dir, path) => (this.isAway(path) ? relationOf(path, dir) !== 'apart' : ON_DISK.inWorkspace(dir, path)),
    };
  }

  /** Dossier d'un service de nuage ? Sur un serveur, le texte du chemin répond seul. */
  synced = (path: string): SyncedFolder | null => detectSyncedFolder(path, this.isAway(path) ? { resolve: (p) => p } : {});

  /** Pour un écran, qui n'attend pas un serveur lent : la réponse, ou `null`. */
  private glance<T>(places: readonly (readonly [string, string])[], asked: () => Promise<T>): Promise<T | null> {
    // Hors de la file des écrans pendant toute l'attente, y compris celle qui finit avant la réponse.
    return awayFromQueue(async () => {
      let timer: NodeJS.Timeout | undefined;
      try {
        await Promise.race([Promise.allSettled(places.map(([at, path]) => sharedFolders.warmUp(at, path))), new Promise((done) => (timer = setTimeout(done, START_MS)))]);
        clearTimeout(timer);
        return await Promise.race([asked().catch(() => null), new Promise<null>((done) => (timer = setTimeout(() => done(null), SCREEN_MS)))]);
      } finally {
        clearTimeout(timer);
      }
    });
  }
}

const SENDING = 'Envoi vers le dossier partagé';
/** Un disque branché reçoit la copie directement : cette issue-là marche tout de suite. */
const OTHER_DISK = 'Libérez de la place, ou choisissez un disque branché à ce poste.';
const SEND_FAILED = 'L’envoi n’a pas abouti. Ce qui se trouvait dans ce dossier est intact.';
/** Le serveur a pu finir sans que sa réponse arrive. */
const SEND_UNHEARD = 'L’envoi n’est pas confirmé : ce dossier est resté tel quel, ou contient le nouveau fichier, entier.';

/** Le disque du poste s'est rempli pendant la préparation : le dire, sinon la personne chercherait de la place sur le serveur. */
function stationFull(e: unknown): unknown {
  const code = PosError.is(e) ? (e.details as { code?: unknown; stationFull?: unknown } | undefined) : { code: (e as NodeJS.ErrnoException)?.code };
  if (code?.code !== 'ENOSPC' || code.stationFull) return e;
  return new PosError('VALIDATION', `Le disque de ce poste est plein : la copie n’a pas pu y être préparée. Rien n’a été écrit dans le dossier choisi. ${OTHER_DISK}`, { code: 'ENOSPC', stationFull: true });
}

/** Avancement d'une copie, d'après les octets que le programme à part dit avoir déplacés. */
function moving(ctl: RunControl | undefined, phase: string, total: number): (bytes: number) => void {
  let done = 0;
  ctl?.onProgress?.({ phase, doneBytes: 0, totalBytes: total, currentEntry: null });
  return (bytes) => {
    done = Math.min(done + bytes, total);
    ctl?.onProgress?.({ phase, doneBytes: done, totalBytes: total, currentEntry: null });
  };
}

function sending(ctl: RunControl, file: string): (bytes: number) => void {
  // Le fichier est copié, puis relu sur le serveur.
  return moving(ctl, SENDING, statSync(file).size * 2);
}

/** Une archive en clair n'est jamais gardée sur le poste. */
function encrypted(path: string): boolean {
  try {
    return peekPosencHeader(path) !== null;
  } catch {
    return false;
  }
}

function withPaths(e: unknown, back: readonly [string, string][]): unknown {
  return PosError.is(e) ? new PosError(e.code, onPaths(e.message, back), onPaths(e.details, back)) : e;
}
