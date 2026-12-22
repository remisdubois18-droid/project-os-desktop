/**
 * Seul endroit de ce module qui touche au disque d'un dossier de projet : lister, lire, écrire en un geste, retirer, dans `.project-os/`.
 * Le chantier `partage-coupe` (D-490) sortira ces accès de la partie locale : il n'aura que ce fichier à brancher.
 *
 * Le dossier est contrôlé, borné par emplacement, avant tout travail (`enter`) ; ensuite, chaque appel au disque a son propre délai : une
 * grosse copie prend le temps qu'il faut, un serveur muet arrête le geste au lieu de le figer. Une erreur du disque devient une attente.
 */
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, link, open, opendir, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { isTransientFsError } from '../../../core/backup/errors';
import { PosError } from '../../../core/contracts/errors';
import { parseProjectCopyName } from '../../../core/contracts/project-copy';
import { PROJECT_FOLDER_DIRS, type ProjectFolderCause } from '../../../core/contracts/project-folder';
import { TEMP_SUFFIX } from '../../util/files';
import type { FolderAccess, FolderRow } from '../projectfolder/access';
import { contentOf, COPY_HOOKS, openFile, within } from '../projectfolder/files-io';
import { codeOf, ensureDir, isAbsent, lstatOrNull, readSmall, temporaryIn } from '../projectfolder/marker';
import { SHARED_FOLDER_RULES } from '../projectfolder/shared-folder-rules';

/** Dossier où ce module peut travailler. */
export type StoreTarget = Pick<FolderRow, 'project_id' | 'folder_id' | 'folder' | 'real_folder'>;
/** Le dossier a répondu, ou la raison pour laquelle il faut attendre. */
export type Entered<T> = { value: T } | { waiting: ProjectFolderCause };

const CHUNK = 1024 * 1024;

/** Nom provisoire d'une copie : il porte l'empreinte du poste, qui peut ainsi retirer ce qu'un arrêt brutal a laissé, et rien d'autre. */
const copyTemp = (name: string): string => `provisoire-${name}${TEMP_SUFFIX}`;
export const isCopyTemp = (name: string, stationTag: string): boolean =>
  name.endsWith(TEMP_SUFFIX) && name.startsWith('provisoire-') && parseProjectCopyName(name.slice('provisoire-'.length, -TEMP_SUFFIX.length))?.stationTag === stationTag;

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

/** `.project-os/` d'un dossier qui vient de répondre. Les noms ne viennent jamais du contenu d'un fichier. */
export class AppDir {
  constructor(
    private readonly access: FolderAccess,
    private readonly target: StoreTarget,
  ) {}

  private path(name: string): string {
    return join(this.target.folder, PROJECT_FOLDER_DIRS.app, name);
  }

  /** Noms de `.project-os/`, un à la fois : un dossier très rempli n'est jamais chargé d'un coup. */
  async *names(): AsyncGenerator<string> {
    let dir;
    try {
      dir = await within(opendir(join(this.target.folder, PROJECT_FOLDER_DIRS.app)));
    } catch (e) {
      if (isAbsent(e)) return;
      throw e;
    }
    try {
      for (let entry = await within(dir.read()); entry !== null; entry = await within(dir.read())) yield entry.name;
    } finally {
      await dir.close().catch(() => undefined);
    }
  }

  /** Petit fichier entier ; `null` : absent ; `unfit` : lien, dossier ou fichier trop gros. */
  small(name: string, max: number): Promise<Buffer | 'unfit' | null> {
    return within(readSmall(this.path(name), max));
  }

  /** Lit un fichier par morceaux, fermé dès que `use` rend la main ; `null` : absent. */
  async read<T>(name: string, use: (parts: AsyncIterable<Buffer>, size: number) => Promise<T>): Promise<T | null> {
    const opened = await openFile(this.path(name));
    if (opened === null) return null;
    const { file, st } = opened;
    try {
      return await use(
        (async function* () {
          for (let at = 0; ; ) {
            const buffer = Buffer.allocUnsafe(CHUNK);
            const { bytesRead } = await within(file.read(buffer, 0, CHUNK, at));
            if (bytesRead === 0) return;
            at += bytesRead;
            yield buffer.subarray(0, bytesRead);
          }
        })(),
        Number(st.size),
      );
    } finally {
      await file.close().catch(() => undefined);
    }
  }

  /**
   * Écrit un fichier entier ou rien : à côté sous un nom provisoire, vidé sur le disque, puis publié d'un seul geste si le dossier est
   * toujours celui du projet. `null`, rien n'est touché : le nom est pris (`replace: false`), ou `still` a répondu non.
   */
  async write(name: string, parts: Iterable<Uint8Array>, opts: { replace: boolean; still: () => boolean }): Promise<Written | null> {
    const { folder } = this.target;
    if (!(await within(ensureDir(folder, 'app')))) throw new NotNow('notAFolder');
    const path = this.path(name);
    const temp = parseProjectCopyName(name) ? this.path(copyTemp(name)) : temporaryIn(folder);
    this.access.requireOwned();
    await COPY_HOOKS.step?.('copy', path);
    const output = await within(open(temp, 'wx'));
    try {
      const hash = createHash('sha256');
      let size = 0;
      try {
        for (const part of parts) {
          for (let at = 0; at < part.length; ) at += (await within(output.write(part, at, part.length - at))).bytesWritten;
          hash.update(part);
          size += part.length;
          if (!opts.still()) return null;
        }
        await within(output.sync());
      } finally {
        await output.close().catch(() => undefined);
      }
      await COPY_HOOKS.step?.('publish', path);
      const cause = await this.access.contact(this.target, false);
      if (cause !== null) throw new NotNow(cause);
      this.access.requireOwned();
      if (!opts.still() || !(await publish(temp, path, opts.replace))) return null;
      await COPY_HOOKS.step?.('verify', path);
      return { size, sha256: hash.digest('hex') };
    } finally {
      await within(unlink(temp)).catch(() => undefined);
    }
  }

  /**
   * Retire un fichier dont le contenu est encore celui attendu ; `null` : quel que soit son contenu (effacement demandé). `false` : absent,
   * ou changé depuis (il est alors gardé), ou dossier : l'application n'en pose aucun ici.
   */
  async remove(name: string, sha256: string | null): Promise<boolean> {
    const path = this.path(name);
    if (sha256 !== null && (await contentOf(path))?.sha256 !== sha256) return false;
    this.access.requireOwned();
    await COPY_HOOKS.step?.('remove', path);
    try {
      if (sha256 === null && (await within(lstatOrNull(path)))?.isDirectory()) return false;
      await within(unlink(path));
      return true;
    } catch (e) {
      if (isAbsent(e)) return false;
      throw e;
    }
  }

  /** Change de nom ce qui occupe la place d'un fichier de l'application, quoi que ce soit : lien, dossier ou fichier trop gros. */
  async moveAside(name: string, aside: string): Promise<void> {
    this.access.requireOwned();
    await COPY_HOOKS.step?.('aside', this.path(name));
    await within(rename(this.path(name), this.path(aside)));
  }
}

/** `false` : le nom est pris, et il ne fallait pas le remplacer. */
async function publish(temp: string, path: string, replace: boolean): Promise<boolean> {
  if (!replace) {
    try {
      await within(link(temp, path));
      return true;
    } catch (e) {
      if (codeOf(e) === 'EEXIST') return false;
      if (PosError.is(e)) throw e;
    }
    // Pas de lien physique ici (FAT, certains serveurs) : copie exclusive, refusée aussi si le nom est pris.
    try {
      await within(copyFile(temp, path, constants.COPYFILE_EXCL), SHARED_FOLDER_RULES.chunkMs * 10);
      return true;
    } catch (e) {
      if (codeOf(e) === 'EEXIST') return false;
      throw e;
    }
  }
  for (let attempt = 0; ; attempt++) {
    try {
      await within(rename(temp, path));
      return true;
    } catch (e) {
      if (attempt >= SHARED_FOLDER_RULES.renameAttempts || !isTransientFsError(codeOf(e))) throw e;
      await new Promise((done) => setTimeout(done, 50 * (attempt + 1)));
    }
  }
}

function causeOf(e: unknown): ProjectFolderCause | null {
  if (e instanceof NotNow) return e.waiting;
  if (PosError.is(e)) return (e.details as { cause?: unknown } | undefined)?.cause === 'noAnswer' ? 'noAnswer' : null;
  const code = codeOf(e);
  if (code === '') return null;
  if (['ENOSPC', 'EDQUOT'].includes(code)) return 'full';
  return ['EACCES', 'EPERM', 'EROFS', 'EBUSY'].includes(code) ? 'noWrite' : 'location';
}

export class ProjectStore {
  constructor(private readonly access: FolderAccess) {}

  /** Contrôle le dossier, droits d'écriture compris si `write`, puis fait `work`. */
  async enter<T>(target: StoreTarget, write: boolean, work: (dir: AppDir) => Promise<T>): Promise<Entered<T>> {
    const row = this.access.row(target.project_id);
    // Dossier du projet : le contrôle met aussi à jour ce que l'écran en sait. Ancien dossier : contrôle seul.
    const cause = await (row?.folder_id === target.folder_id && row.folder === target.folder ? this.access.probe(row, write) : this.access.contact(target, write));
    if (cause !== null) return { waiting: cause };
    try {
      // Un lien à la place de `.project-os` mènerait lire et retirer des fichiers ailleurs.
      const app = await within(lstatOrNull(join(target.folder, PROJECT_FOLDER_DIRS.app)));
      if (app !== null && !app.isDirectory()) return { waiting: 'notAFolder' };
      return { value: await work(new AppDir(this.access, target)) };
    } catch (e) {
      const waiting = causeOf(e);
      if (waiting === null) throw e;
      return { waiting };
    }
  }
}
