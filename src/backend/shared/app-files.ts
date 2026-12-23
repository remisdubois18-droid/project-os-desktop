/**
 * Fichiers que Project OS pose dans `.project-os/` d'un dossier de projet : copies chiffrées, clés, marque de passage. Désignés par leur seul
 * nom, jamais atteints à travers un lien mis à la place de ce sous-dossier. Une copie se pose en deux gestes, pour que la partie locale
 * contrôle encore, juste avant de la publier, que le dossier est à ce projet.
 */
import { link, lstat, mkdir, opendir, rename, rmdir, unlink } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { mayBeAppFile, PROJECT_VERSIONS_DIR } from '../../core/contracts/project-copy';
import { PROJECT_FOLDER_CAUSES } from '../../core/contracts/project-folder';
import { removeTemporary, TEMP_SUFFIX } from '../util/temp-files';
import { copyToNew, openFile } from './files-io';
import { codeOf, ensureDir, isAbsent, lstatOrNull } from './marker';
import type { Tick } from './tick';

/** Fichier de `.project-os/` ; `dir` : ce sous-dossier, ou celui des anciennes versions qu'il contient. */
export interface AppFile {
  dir: string;
  name: string;
}

const notAFolder = (path: string): PosError => new PosError('VALIDATION', PROJECT_FOLDER_CAUSES.notAFolder.message, { cause: 'notAFolder', path });
export async function requireDir(dir: string): Promise<void> {
  for (const path of isVersionsDir(dir) ? [dirname(dir), dir] : [dir]) {
    const st = await lstatOrNull(path);
    if (st !== null && !st.isDirectory()) throw notAFolder(path);
  }
}
const isVersionsDir = (dir: string): boolean => basename(dir) === PROJECT_VERSIONS_DIR;

export interface AppFiles {
  /** Noms que l'application emploie ; un double fait par une synchronisation n'en est pas un. */
  names: string[];
  /** Autres fichiers. */
  others: number;
  /** Arrêté avant la fin : le dossier est trop rempli. */
  more: boolean;
}

/** Relevé de `.project-os/`, `forMs` au plus : quelqu'un peut y avoir déposé des milliers de fichiers. */
export async function listAppFiles({ dir, forMs }: { dir: string; forMs: number }, tick: Tick): Promise<AppFiles> {
  await requireDir(dir);
  const found: AppFiles = { names: [], others: 0, more: false };
  const until = Date.now() + forMs;
  try {
    for await (const entry of await opendir(dir)) {
      const { name } = entry;
      tick.alive();
      if (name === PROJECT_VERSIONS_DIR && entry.isDirectory()) continue;
      if (Date.now() > until) return { ...found, more: true };
      if (mayBeAppFile(name) || name.endsWith(TEMP_SUFFIX)) found.names.push(name);
      else found.others += 1;
    }
  } catch (e) {
    if (!isAbsent(e)) throw e;
  }
  return found;
}

/** Taille d'un fichier et ses `max` premiers octets ; `null` : absent. */
export async function readStart({ dir, name, max }: AppFile & { max: number }, tick: Tick): Promise<{ size: number; bytes: Uint8Array } | null> {
  await requireDir(dir);
  const opened = await openFile(join(dir, name));
  if (opened === null) return null;
  const { file, st } = opened;
  try {
    const bytes = Buffer.alloc(Math.min(max, Number(st.size)));
    let count = 0;
    while (count < bytes.length) {
      const { bytesRead } = await file.read(bytes, count, bytes.length - count, count);
      if (bytesRead === 0) break;
      count += bytesRead;
      tick.alive();
    }
    return { size: Number(st.size), bytes: bytes.subarray(0, count) };
  } finally {
    await file.close().catch(() => undefined);
  }
}

/** Écrit `source`, fichier du poste, sous le nom provisoire `temp`, vidé sur le disque. `.project-os/` est créé s'il manque. Rend son empreinte. */
export async function stageAppFile({ source, folder, dir, temp }: { source: string; folder: string; dir: string; temp: string }, tick: Tick): Promise<string> {
  if (!(await ensureDir(folder, 'app'))) throw notAFolder(dir);
  if (isVersionsDir(dir)) {
    await mkdir(dir).catch((e: unknown) => (codeOf(e) === 'EEXIST' ? undefined : Promise.reject(e as Error)));
    await requireDir(dir);
  }
  tick.alive();
  const copied = await copyToNew(source, join(dir, temp), tick);
  if (copied === null) throw new PosError('INTERNAL', 'Le fichier à déposer n’est plus sur ce poste.');
  return copied.sha256;
}

/** Donne son nom à un fichier écrit par `stageAppFile`. `false` : ce nom est pris, rien n'est remplacé. */
export async function publishAppFile({ dir, temp, name }: AppFile & { temp: string }, tick: Tick): Promise<boolean> {
  await requireDir(dir);
  tick.alive();
  const [from, to] = [join(dir, temp), join(dir, name)];
  try {
    await link(from, to);
  } catch (e) {
    if (codeOf(e) === 'EEXIST') return false;
    // Pas de lien physique ici (FAT, certains serveurs) : copie exclusive, refusée aussi si le nom est pris.
    try {
      if ((await copyToNew(from, to, tick)) === null) throw e;
    } catch (again) {
      if (codeOf(again) === 'EEXIST') return false;
      throw again;
    }
  }
  removeTemporary(from);
  return true;
}

/** Retire un fichier, quel que soit son contenu. `false` : absent, ou un dossier (l'application n'en pose aucun ici). */
export async function dropAppFile({ dir, name }: AppFile, tick: Tick): Promise<boolean> {
  await requireDir(dir);
  const path = join(dir, name);
  try {
    if ((await lstat(path)).isDirectory()) return false;
    tick.alive();
    await unlink(path);
    return true;
  } catch (e) {
    if (isAbsent(e)) return false;
    throw e;
  }
}

/** Retire le sous-dossier des anciennes versions, s'il est vide. */
export async function leaveVersionsDir({ dir }: { dir: string }, tick: Tick): Promise<null> {
  if (!isVersionsDir(dir)) return null;
  await requireDir(dir);
  tick.alive();
  // Un dossier qui garde un fichier n'est pas vide : le système refuse de le retirer.
  await rmdir(dir).catch(() => undefined);
  return null;
}

/** Change de nom ce qui occupe la place d'un fichier de l'application, quoi que ce soit : lien, dossier ou fichier trop gros. */
export async function setAsideAppFile({ dir, name, to }: AppFile & { to: string }, tick: Tick): Promise<null> {
  await requireDir(dir);
  tick.alive();
  await rename(join(dir, name), join(dir, to));
  return null;
}
