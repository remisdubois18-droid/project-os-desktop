/**
 * Seul endroit de ce module qui touche au disque d'un dossier de projet : lister, lire, écrire en un geste, retirer, dans `.project-os/`.
 *
 * Tout passe par le programme à part des dossiers partagés (`backend/shared`, D-490) : le dossier est contrôlé avant tout travail (`enter`),
 * puis chaque geste a son propre délai de silence. Une grosse copie prend le temps qu'il faut ; un serveur muet arrête le geste sans figer
 * l'application. Un silence ou une erreur du disque devient une attente. Une copie, déjà chiffrée, transite par le dossier de passage de
 * l'Espace de travail : le programme à part ne reçoit ni clé ni contenu en clair.
 */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { open } from 'node:fs/promises';
import { join } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { isProjectVersionName, parseProjectCopyName, PROJECT_VERSIONS_DIR } from '../../../core/contracts/project-copy';
import { PROJECT_FOLDER_DIRS, type ProjectFolderCause } from '../../../core/contracts/project-folder';
import type { AppFiles } from '../../shared/app-files';
import { COPY_HOOKS } from '../../shared/files-io';
import type { GestureOptions } from '../../shared/folders';
import type { GestureArgs, GestureName, GestureResult } from '../../shared/gestures';
import { codeOf } from '../../shared/rename';
import { SHARED_FOLDER_RULES } from '../../shared/rules';
import { TEMP_SUFFIX } from '../../util/temp-files';
import { withPassage } from '../../workspace/passage';
import type { FolderAccess, FolderRow } from '../projectfolder/access';

/** Dossier où ce module peut travailler. */
export type StoreTarget = Pick<FolderRow, 'project_id' | 'folder_id' | 'folder' | 'real_folder'>;
/** Le dossier a répondu, ou la raison pour laquelle il faut attendre. */
export type Entered<T> = { value: T } | { waiting: ProjectFolderCause };

/** Temps passé au plus à parcourir `.project-os/` ; les essais le raccourcissent. */
export const LISTING = { ms: 10_000 };
const CHUNK = 1024 * 1024;

/** Nom provisoire d'une copie : il porte l'empreinte du poste, qui peut ainsi retirer ce qu'un arrêt brutal a laissé, et rien d'autre. */
const copyTemp = (name: string): string => `provisoire-${name}${TEMP_SUFFIX}`;
export const isCopyTemp = (name: string, stationTag: string): boolean =>
  name.endsWith(TEMP_SUFFIX) && name.startsWith('provisoire-') && parseProjectCopyName(name.slice('provisoire-'.length, -TEMP_SUFFIX.length))?.stationTag === stationTag;

/** Le même pour une ancienne version, dont le nom ne dit pas quel poste l'écrit. */
export const versionTemp = (stationTag: string, name: string): string => `provisoire-${stationTag}-${name}${TEMP_SUFFIX}`;
/** `null` : quel que soit le poste. */
export const isVersionTemp = (name: string, stationTag: string | null): boolean => {
  const [, tag, version] = (name.endsWith(TEMP_SUFFIX) && /^provisoire-([0-9a-f]+)-(.+)$/.exec(name.slice(0, -TEMP_SUFFIX.length))) || [];
  return version !== undefined && isProjectVersionName(version) && (stationTag === null || tag === stationTag);
};

export interface Written {
  size: number;
  sha256: string;
}

/** Dossier sorti de sa place, remplacé ou coupé pendant le travail : `enter` en fait une attente. */
class NotNow extends Error {
  constructor(readonly waiting: ProjectFolderCause) {
    super(waiting);
  }
}

/** Le disque du poste est en cause, pas le dossier du projet ni la copie qu'on y lisait. */
class LocalDisk extends Error {
  constructor(cause: unknown) {
    super('Le disque de cet ordinateur n’a pas pu être écrit ou lu.', { cause });
  }
}

/** Les petits fichiers tiennent en quelques Kio : un serveur muet ne retient pas longtemps les autres projets. */
const quick = (): GestureOptions => ({ silenceMs: SHARED_FOLDER_RULES.gestureMs });

/** `.project-os/` d'un dossier qui vient de répondre. Les noms ne viennent jamais du contenu d'un fichier. */
export class AppDir {
  private readonly dir: string;
  /** Devant le nom d'un fichier, depuis `.project-os/` : chaque dossier traversé est contrôlé. */
  private readonly prefix: string;

  constructor(
    private readonly access: FolderAccess,
    private readonly target: StoreTarget,
    /** Abandon du travail en cours : les longues copies cessent aussitôt. */
    private readonly signal?: AbortSignal,
    sub: typeof PROJECT_VERSIONS_DIR | null = null,
  ) {
    this.dir = join(target.folder, PROJECT_FOLDER_DIRS.app, sub ?? '');
    this.prefix = sub === null ? '' : `${sub}/`;
  }

  /** Sous-dossier des anciennes versions des documents. */
  versions(): AppDir {
    return new AppDir(this.access, this.target, this.signal, PROJECT_VERSIONS_DIR);
  }

  /** Retire ce sous-dossier, s'il est vide. */
  async leave(): Promise<void> {
    this.access.requireOwned();
    await this.ask('leaveVersionsDir', { dir: this.dir }, quick());
  }

  private under(name: string): { root: string; name: string } {
    return { root: join(this.target.folder, PROJECT_FOLDER_DIRS.app), name: `${this.prefix}${name}` };
  }

  private ask<N extends GestureName>(name: N, args: GestureArgs<N>, options?: GestureOptions): Promise<GestureResult<N>> {
    return this.access.ask(this.target, name, args, options);
  }

  /**
   * Avant de conclure qu'un fichier manque : un disque retiré répond « absent » pour tout ce qu'il portait. Le dossier est contrôlé de
   * nouveau ; s'il n'est plus là, c'est une attente.
   */
  async confirm(): Promise<void> {
    const cause = await this.access.contact(this.target, false, true);
    if (cause !== null) throw new NotNow(cause);
  }

  list(): Promise<AppFiles> {
    return this.ask('listAppFiles', { dir: this.dir, forMs: LISTING.ms });
  }

  /** Identifiants des fichiers de clé, hors de `known`. */
  keyFiles(known: readonly string[], max: number): Promise<{ ids: string[]; more: boolean }> {
    return this.ask('listKeyFiles', { dir: this.dir, known, max }, quick());
  }

  /** Petit fichier entier ; `null` : absent ; `unfit` : lien, dossier ou fichier trop gros. */
  async small(name: string, max: number): Promise<Buffer | 'unfit' | null> {
    const found = await this.ask('readSmallFile', { path: join(this.dir, name), max }, quick());
    if (found === 'notAFolder') throw new NotNow('notAFolder');
    return found === null || found === 'unfit' ? found : Buffer.from(found);
  }

  /** Pose un petit fichier, relu. `over` : contenu qu'il remplace ; `null` : la place est libre. `false` : la place a changé entre-temps. */
  async put(name: string, content: string, over: Buffer | null): Promise<boolean> {
    this.access.requireOwned();
    const sha256 = over && createHash('sha256').update(over).digest('hex');
    const answer = await this.ask('writeSmallFile', { folder: this.target.folder, path: join(this.dir, name), content, over: sha256 }, quick());
    if (answer === 'notAFolder') throw new NotNow('notAFolder');
    return answer === 'written';
  }

  /** Taille d'un fichier et ses `max` premiers octets ; `null` : absent. */
  start(name: string, max: number): Promise<{ size: number; bytes: Uint8Array } | null> {
    return this.ask('readStart', { dir: this.dir, name, max });
  }

  /** Lit un fichier entier, `max` octets au plus : apporté sur ce poste, puis lu par morceaux. `null` : absent. */
  read<T>(name: string, max: number, use: (parts: AsyncIterable<Buffer>, size: number) => Promise<T>): Promise<T | null> {
    return this.passage(async (local) => {
      const brought = await this.ask('bring', { from: this.under(name), target: local, reread: false, maxBytes: max }, { signal: this.signal }).catch((e: unknown) => {
        // Lire ne remplit pas un disque : c'est celui du poste qui est plein, ou qui refuse le fichier apporté.
        throw ['ENOSPC', 'EDQUOT'].includes(codeOf(e)) || (e as NodeJS.ErrnoException).path === local ? new LocalDisk(e) : e;
      });
      return brought === null ? null : use(localParts(local), brought.size);
    });
  }

  /** Dossier de passage de l'Espace de travail, le temps de `work`. */
  private async passage<T>(work: (local: string) => Promise<T>): Promise<T> {
    this.access.requireOwned();
    let entered = false;
    try {
      return await withPassage(this.access.s.info.directory, (local) => {
        entered = true;
        return work(local);
      });
    } catch (e) {
      throw entered ? e : new LocalDisk(e);
    }
  }

  /**
   * Pose une copie entière ou rien : à côté sous un nom provisoire, vidée sur le disque, puis publiée d'un seul geste si le dossier est
   * toujours celui du projet. `null`, rien n'est touché : le nom est pris, ou `still` a répondu non.
   */
  async write(name: string, parts: Iterable<Uint8Array>, still: () => boolean, temp = copyTemp(name)): Promise<Written | null> {
    const { dir } = this;
    const path = join(dir, name);
    return this.passage(async (source) => {
      const made = await writeLocal(source, parts, still);
      if (made === null) return null;
      this.access.requireOwned();
      await COPY_HOOKS.step?.('copy', path);
      let published = false;
      try {
        if ((await this.ask('stageAppFile', { source, folder: this.target.folder, dir, temp }, { signal: this.signal })) !== made.sha256) throw new NotNow('location');
        await COPY_HOOKS.step?.('publish', path);
        const cause = await this.access.contact(this.target, false, true);
        if (cause !== null) throw new NotNow(cause);
        if (!still()) return null;
        this.access.requireOwned();
        published = await this.ask('publishAppFile', { dir, temp, name });
        if (!published) return null;
        await COPY_HOOKS.step?.('verify', path);
        return made;
      } finally {
        // Sinon retiré au prochain passage, d'après son nom.
        if (!published) await this.ask('dropAppFile', { dir, name: temp }, quick()).catch(() => undefined);
      }
    });
  }

  /**
   * Retire un fichier dont le contenu est encore celui attendu ; `null` : quel que soit son contenu (effacement demandé). `false` : absent,
   * ou changé depuis (il est alors gardé), ou dossier : l'application n'en pose aucun ici. `EBUSY` : un autre logiciel y touche.
   */
  async remove(name: string, sha256: string | null): Promise<boolean> {
    const { dir } = this;
    if (sha256 === null) {
      this.access.requireOwned();
      await COPY_HOOKS.step?.('remove', join(dir, name));
      const dropped = await this.ask('dropAppFile', { dir, name }, quick());
      if (!dropped) await this.confirm();
      return dropped;
    }
    const file = this.under(name);
    // Même contenu, mais un attribut vient de changer (synchronisation, antivirus) : relu, sans jamais le tenir pour un autre fichier.
    for (let attempt = 0; attempt < 3; attempt++) {
      const now = await this.ask('content', file);
      if (now === null) await this.confirm();
      if (now?.sha256 !== sha256) return false;
      this.access.requireOwned();
      await COPY_HOOKS.step?.('remove', join(dir, name));
      const answer = await this.ask('remove', { file, stamp: now.stamp }, quick());
      if (answer !== 'edited') return answer === 'removed';
    }
    throw Object.assign(new Error('Un autre logiciel touche à ce fichier.'), { code: 'EBUSY' });
  }

  /** Change de nom ce qui occupe la place d'un fichier de l'application, quoi que ce soit : lien, dossier ou fichier trop gros. */
  async moveAside(name: string, to: string): Promise<void> {
    this.access.requireOwned();
    await COPY_HOOKS.step?.('aside', join(this.dir, name));
    await this.ask('setAsideAppFile', { dir: this.dir, name, to }, quick());
  }
}

/** Écrit un contenu sur ce poste, morceau par morceau. `null` : `still` a répondu non. */
async function writeLocal(path: string, parts: Iterable<Uint8Array>, still: () => boolean): Promise<Written | null> {
  const local = (e: unknown) => Promise.reject(new LocalDisk(e));
  const output = await open(path, 'wx', 0o600).catch(local);
  const hash = createHash('sha256');
  let size = 0;
  try {
    for (const part of parts) {
      await output.writeFile(part).catch(local);
      hash.update(part);
      size += part.length;
      if (!still()) return null;
    }
  } finally {
    await output.close().catch(() => undefined);
  }
  return { size, sha256: hash.digest('hex') };
}

async function* localParts(path: string): AsyncGenerator<Buffer> {
  const parts = createReadStream(path, { highWaterMark: CHUNK });
  const failed = new Promise<never>((_, fail) => parts.once('error', (e) => fail(new LocalDisk(e))));
  failed.catch(() => undefined);
  try {
    for (const it = parts[Symbol.asyncIterator]() as AsyncIterator<Buffer>; ; ) {
      const next = await Promise.race([it.next(), failed]);
      if (next.done) return;
      yield next.value;
    }
  } finally {
    parts.destroy();
  }
}

/** Raison d'attendre que dit cette erreur ; `null` : ce n'est pas le dossier qui est en cause. */
function causeOf(e: unknown): ProjectFolderCause | null {
  if (e instanceof NotNow) return e.waiting;
  if (PosError.is(e)) {
    const { reason, cause } = (e.details ?? {}) as { reason?: unknown; cause?: ProjectFolderCause };
    if (reason === 'programStopped') return 'notChecked';
    if (reason === 'notReachable') return cause ?? 'noAnswer';
    return cause === 'notAFolder' || cause === 'linkedDir' ? 'notAFolder' : null;
  }
  const code = codeOf(e);
  if (code === '') return null;
  if (['ENOSPC', 'EDQUOT'].includes(code)) return 'full';
  return ['EACCES', 'EPERM', 'EROFS', 'EBUSY'].includes(code) ? 'noWrite' : 'location';
}

/** Un lien ou un fichier occupe la place d'un dossier de l'application. */
export const isNoFolder = (e: unknown): boolean => causeOf(e) === 'notAFolder';

/** Un seul fichier peut être en cause : tenu, refusé, illisible. Un disque plein ou un ennui de ce poste arrête tout le travail. */
export const isOneFile = (e: unknown): boolean => !['full', null].includes(causeOf(e));

/** Le dossier n'a pas répondu, ou ne sert pas pour l'instant : le fichier demandé n'est pas en cause. */
export const isWaiting = (e: unknown): boolean => causeOf(e) !== null;

export class ProjectStore {
  constructor(private readonly access: FolderAccess) {}

  /** Dossier que la personne vient de montrer, et qui n'est pas encore accepté sur ce poste : lecture seule, sans contrôle de sa fiche. */
  async look<T>(target: StoreTarget, work: (dir: AppDir) => Promise<T>): Promise<Entered<T>> {
    return waitingFor(() => work(new AppDir(this.access, target)));
  }

  /** Contrôle le dossier, droits d'écriture compris si `write`, puis fait `work`. */
  async enter<T>(target: StoreTarget, write: boolean, work: (dir: AppDir) => Promise<T>, signal?: AbortSignal): Promise<Entered<T>> {
    const row = this.access.row(target.project_id);
    return waitingFor(async () => {
      // Dossier du projet : le contrôle met aussi à jour ce que l'écran en sait. Ancien dossier : contrôle seul.
      const own = row?.folder_id === target.folder_id && row.folder === target.folder;
      const cause = await (own ? this.access.probe(row, write) : this.access.contact(target, write, true));
      if (cause !== null) throw new NotNow(cause);
      // Tenu à plusieurs : un collègue a pu se charger de la copie du projet à l'instant.
      if (own && this.access.kept(target.project_id)?.folder_id !== target.folder_id) throw new NotNow('otherFolder');
      return work(new AppDir(this.access, target, signal));
    });
  }
}

/** Un ennui du dossier devient une raison d'attendre ; toute autre erreur est rendue. */
async function waitingFor<T>(work: () => Promise<T>): Promise<Entered<T>> {
  try {
    return { value: await work() };
  } catch (e) {
    const waiting = causeOf(e);
    if (waiting === null) throw e;
    return { waiting };
  }
}
