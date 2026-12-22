/** Fiche d'identité et sous-dossiers d'un dossier de projet : lecture bornée, écriture entière, jamais à travers un lien. */
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, link, lstat, mkdir, open, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isTransientFsError } from '../../../core/backup/errors';
import { PROJECT_FOLDER_DIRS, PROJECT_FOLDER_MARKER, PROJECT_FOLDER_MARKER_MAX_BYTES, parseProjectFolderMarker, serializeProjectFolderMarker, type MarkerReading, type ProjectFolderDir, type ProjectFolderMarker } from '../../../core/contracts/project-folder';
import { TEMP_SUFFIX } from '../../util/files';
import { SHARED_FOLDER_RULES } from './shared-folder-rules';

export const codeOf = (e: unknown): string => String((e as NodeJS.ErrnoException | undefined)?.code ?? '');
export const isAbsent = (e: unknown): boolean => ['ENOENT', 'ENOTDIR'].includes(codeOf(e));

/** Relevé sans suivre de lien ; `null` si rien ne porte ce nom. Toute autre erreur est rendue. */
export async function lstatOrNull(path: string) {
  try {
    return await lstat(path);
  } catch (e) {
    if (isAbsent(e)) return null;
    throw e;
  }
}

/**
 * Lit un petit fichier de l'application, `max` octets au plus ; `null` s'il est absent. Un lien, un dossier ou un fichier trop gros à sa
 * place : `unfit`, sans lecture. Une erreur du disque ou un accès refusé est rendu tel quel : le fichier n'est alors pas jugé.
 */
export async function readSmall(path: string, max: number): Promise<Buffer | 'unfit' | null> {
  const st = await lstatOrNull(path);
  if (st === null) return null;
  if (!st.isFile() || st.size > max) return 'unfit';
  let file;
  try {
    file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  } catch (e) {
    if (isAbsent(e)) return null;
    if (codeOf(e) === 'ELOOP') return 'unfit';
    throw e;
  }
  try {
    const bytes = Buffer.alloc(max + 1);
    let count = 0;
    while (count < bytes.length) {
      const { bytesRead } = await file.read(bytes, count, bytes.length - count, count);
      if (bytesRead === 0) break;
      count += bytesRead;
    }
    return count > max ? 'unfit' : bytes.subarray(0, count);
  } finally {
    await file.close();
  }
}

/** Lit la fiche d'un dossier ; `null` si elle est absente. */
export async function readMarker(folder: string): Promise<MarkerReading | null> {
  const bytes = await readSmall(join(folder, PROJECT_FOLDER_MARKER), PROJECT_FOLDER_MARKER_MAX_BYTES);
  if (bytes === null) return null;
  return bytes === 'unfit' ? { kind: 'damaged' } : parseProjectFolderMarker(bytes.toString('utf8'));
}

/** Sous-dossiers de l'application déjà présents ; `blocked` : nom du premier qui est un fichier ou un lien. */
export async function inspectDirs(folder: string): Promise<{ existing: ProjectFolderDir[]; blocked: string | null }> {
  const existing: ProjectFolderDir[] = [];
  for (const [key, name] of Object.entries(PROJECT_FOLDER_DIRS) as [ProjectFolderDir, string][]) {
    const st = await lstatOrNull(join(folder, name));
    if (st === null) continue;
    if (!st.isDirectory()) return { existing, blocked: name };
    existing.push(key);
  }
  return { existing, blocked: null };
}

/** Un lien, une jonction ou un fichier a pris la place d'un sous-dossier où l'application range des fichiers de la personne. */
export async function hasLinkedDir(folder: string): Promise<boolean> {
  for (const dir of ['documents', 'minutes', 'attachments'] as const) {
    const st = await lstatOrNull(join(folder, PROJECT_FOLDER_DIRS[dir]));
    if (st !== null && !st.isDirectory()) return true;
  }
  return false;
}

/** Dossiers traversés pour atteindre `name` depuis le sous-dossier `root` : lui-même, puis chaque dossier intermédiaire. */
export function dirsTo(root: string, name: string): string[] {
  const parts = name.split('/').slice(0, -1);
  return [root, ...parts.map((_, i) => join(root, ...parts.slice(0, i + 1)))];
}

/** Crée un sous-dossier de l'application s'il manque ; `false` : un fichier ou un lien occupe sa place. */
export async function ensureDir(folder: string, dir: ProjectFolderDir): Promise<boolean> {
  const path = join(folder, PROJECT_FOLDER_DIRS[dir]);
  try {
    await mkdir(path);
  } catch (e) {
    if (codeOf(e) !== 'EEXIST') throw e;
  }
  return (await lstat(path)).isDirectory();
}

export const temporaryIn = (folder: string): string => join(folder, PROJECT_FOLDER_DIRS.app, `provisoire-${randomUUID()}${TEMP_SUFFIX}`);

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/**
 * Écrit un petit fichier de l'application, `target`, dans le dossier `folder` : fichier provisoire dans `.project-os/`, vidé sur le
 * disque, puis publié d'un seul coup. `replace: false` : échoue (`EEXIST`) si un fichier est déjà là. `.project-os/` doit exister.
 * `expired` est relu juste avant la publication.
 */
export async function writeWhole(folder: string, target: string, content: string | Uint8Array, opts: { replace: boolean; expired: () => boolean }): Promise<void> {
  const temp = temporaryIn(folder);
  try {
    if (opts.expired()) return;
    await writeFile(temp, content, { flag: 'wx', flush: true });
    if (opts.expired()) return;
    if (!opts.replace) {
      try {
        await link(temp, target);
      } catch (e) {
        if (codeOf(e) === 'EEXIST') throw e;
        // Pas de lien physique ici (FAT, certains serveurs) : copie exclusive, refusée aussi si le nom est pris.
        await copyFile(temp, target, constants.COPYFILE_EXCL);
      }
      return;
    }
    for (let attempt = 0; ; attempt++) {
      try {
        await rename(temp, target);
        return;
      } catch (e) {
        if (attempt >= SHARED_FOLDER_RULES.renameAttempts || !isTransientFsError(codeOf(e))) throw e;
        await wait(50 * (attempt + 1));
      }
    }
  } finally {
    await unlink(temp).catch(() => undefined);
  }
}

/** Écrit la fiche du dossier. */
export const writeMarker = (folder: string, marker: ProjectFolderMarker, opts: { replace: boolean; expired: () => boolean }): Promise<void> =>
  writeWhole(folder, join(folder, PROJECT_FOLDER_MARKER), serializeProjectFolderMarker(marker), opts);
