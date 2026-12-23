/**
 * Petits fichiers de l'application posés dans le dossier d'un projet (fichier de clé) : lus et écrits en entier, leur contenu voyage par
 * message. Ce contenu est déjà chiffré, ou n'a rien de secret : jamais une clé en clair. Ce qui est trouvé est jugé par la partie locale.
 */
import { createHash } from 'node:crypto';
import { opendir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { folderIdOfKeyFile } from '../../core/contracts/project-copy';
import { PROJECT_FOLDER_DIRS } from '../../core/contracts/project-folder';
import { sweepLeftovers } from '../util/temp-files';
import { requireDir } from './app-files';
import { codeOf, ensureDir, isAbsent, lstatOrNull, readSmall, writeWhole } from './marker';
import type { Tick } from './tick';

/**
 * Contenu d'un fichier de `max` octets au plus ; `null` : absent ; `unfit` : un lien, un dossier ou un fichier trop gros a pris sa place ;
 * `notAFolder` : son dossier est un lien ou un fichier, rien n'y est lu.
 */
export async function readSmallFile({ path, max }: { path: string; max: number }): Promise<Uint8Array | 'unfit' | 'notAFolder' | null> {
  const dir = await lstatOrNull(dirname(path));
  if (dir === null) return null;
  return dir.isDirectory() ? readSmall(path, max) : 'notAFolder';
}

export interface SmallFile {
  /** Dossier du projet : le provisoire est écrit dans son `.project-os/`, créé s'il manque. */
  folder: string;
  path: string;
  content: string;
  /** Empreinte du fichier que l'on remplace ; `null` : la place doit être libre. */
  over: string | null;
}

/**
 * Pose un petit fichier entier, puis le relit. `changed` : la place n'est plus telle qu'elle a été vue, rien n'est touché ; `unreadable` : il ne
 * se relit pas à l'identique ; `notAFolder` : un fichier ou un lien occupe la place de `.project-os/`.
 */
export async function writeSmallFile({ folder, path, content, over }: SmallFile, tick: Tick): Promise<'written' | 'changed' | 'unreadable' | 'notAFolder'> {
  if (!(await ensureDir(folder, 'app'))) return 'notAFolder';
  const wanted = Buffer.from(content);
  sweepLeftovers(join(folder, PROJECT_FOLDER_DIRS.app));
  tick.alive();
  const present = await readSmall(path, Math.max(wanted.length, SMALL_MAX));
  const isAsSeen = over === null ? present === null : present instanceof Buffer && createHash('sha256').update(present).digest('hex') === over;
  if (!isAsSeen) return 'changed';
  tick.alive();
  try {
    await writeWhole(folder, path, wanted, { replace: over !== null, expired: tick.late });
  } catch (e) {
    if (over === null && codeOf(e) === 'EEXIST') return 'changed';
    throw e;
  }
  tick.alive();
  const written = await readSmall(path, wanted.length);
  return written instanceof Buffer && written.equals(wanted) ? 'written' : 'unreadable';
}
/** Au-delà, un fichier n'est pas un petit fichier de l'application. */
const SMALL_MAX = 1024 * 1024;

/** Identifiants des fichiers de clé d'un dossier, hors de `known` : `max` au plus. `more` : il en reste. */
export async function listKeyFiles({ dir, known, max }: { dir: string; known: readonly string[]; max: number }, tick: Tick): Promise<{ ids: string[]; more: boolean }> {
  await requireDir(dir);
  const ids: string[] = [];
  try {
    for await (const entry of await opendir(dir)) {
      tick.alive();
      const id = folderIdOfKeyFile(entry.name);
      if (id === null || known.includes(id)) continue;
      if (ids.length >= max) return { ids, more: true };
      ids.push(id);
    }
  } catch (e) {
    if (!isAbsent(e)) throw e;
  }
  return { ids, more: false };
}
