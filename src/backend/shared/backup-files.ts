/**
 * Sauvegardes dans un dossier partagé (`docs/conception/SAUVEGARDE_PARTAGE.md`) : poser une archive finie sur le poste, reconnaître une
 * copie, voir et ranger les anciennes. Aucune clé, et aucun contenu lu hors de l'en-tête.
 */
import { chmod, lstat, mkdir, mkdtemp, rmdir, stat, unlink } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { CREATE_TEMP_PREFIX, cleanStaleTemps, finishTemp, writeMarker } from '../modules/backup/operation';
import { RESERVED_NAME_TRIES, numbered } from '../modules/backup/reserved-name';
import { ON_DISK, recognize, pruneScheduledFiles, type PruneInput, type PruneResult } from '../modules/backup/rotation';
import type { TrackedProject } from '../modules/backup/last-holders';
import type { ScheduleWrittenFile } from '../modules/backup/schedule-store';
import { removeTemporary, sweepLeftovers, temporaryFor } from '../util/temp-files';
import { contentOf, COPY_HOOKS, copyToNew, stampOf } from './files-io';
import { isAbsent, lstatOrNull } from './marker';
import { codeOf, placeNew, renameOver } from './rename';
import type { Tick } from './tick';

/** Dossiers déposés entiers (dossier de projet extrait) : préfixe de leur dossier provisoire, à côté de leur place. */
const TREE_TEMP_PREFIX = '.project-os-depot-';

/** Restes de ce poste dans un dossier, les nôtres seuls : provisoires, et dossiers de travail que les versions précédentes y laissaient. */
function sweep(dir: string): void {
  sweepLeftovers(dir);
  cleanStaleTemps(dir, CREATE_TEMP_PREFIX);
  cleanStaleTemps(dir, TREE_TEMP_PREFIX);
}

/** Copie `source` sous un nom provisoire, puis la relit : la place définitive n'est donnée qu'à un fichier entier et conforme. */
async function copyReread(source: string, temp: string, tick: Tick): Promise<void> {
  const copied = await copyToNew(source, temp, tick);
  if (copied === null) throw new Error('Le fichier à déposer n’est plus sur ce poste.');
  await COPY_HOOKS.step?.('reread', temp);
  if ((await contentOf(temp, tick))?.sha256 !== copied.sha256) throw new PosError('INTERNAL', 'Le fichier copié ne se relit pas à l’identique : il n’a pas été gardé. Vérifiez le disque du serveur, puis recommencez.', { path: temp });
}

export interface WholeDeposit {
  /** Fichier fini, sur le poste. */
  source: string;
  target: string;
  /** Repère du fichier que la personne a accepté de remplacer ; `null` : la place doit être libre. */
  replacing: string | null;
  /** Nom pris : « (2) », « (3) »… au lieu d'un refus. Ne remplace jamais rien. */
  numbered?: boolean | undefined;
}

/** Pose un fichier entier et relu. `taken` : la place est prise ; `edited` : le fichier à remplacer n'est plus celui qui a été vu. */
export async function depositWhole({ source, target, replacing, numbered: others = false }: WholeDeposit, tick: Tick): Promise<{ path: string } | 'taken' | 'edited'> {
  sweep(dirname(target));
  tick.alive();
  const temp = temporaryFor(target);
  try {
    await copyReread(source, temp, tick);
    // Sans effet sous Windows ; un serveur peut ne pas tenir les droits d'un fichier.
    if (process.platform !== 'win32') await chmod(temp, (await stat(source)).mode & 0o777).catch(() => undefined);
    tick.alive();
    if (replacing !== null && !others) {
      const seen = await lstatOrNull(target);
      if (seen === null || stampOf(await lstat(target, { bigint: true })) !== replacing) return 'edited';
      tick.alive();
      await renameOver(temp, target);
      return { path: target };
    }
    for (let n = 1; n <= (others ? RESERVED_NAME_TRIES : 1); n++) {
      const path = numbered(target, n);
      tick.alive();
      try {
        await placeNew(temp, path);
        return { path };
      } catch (e) {
        if (codeOf(e) !== 'EEXIST') throw e;
      }
    }
    return 'taken';
  } finally {
    removeTemporary(temp);
  }
}

/** Pose un dossier entier : il n'apparaît sous son nom que complet et relu. `replacing` : un dossier vide occupe la place. */
export async function depositTree({ source, files, target, replacing }: { source: string; files: readonly string[]; target: string; replacing: boolean }, tick: Tick): Promise<'written' | 'taken'> {
  const parent = dirname(target);
  sweep(parent);
  tick.alive();
  const work = await mkdtemp(join(parent, TREE_TEMP_PREFIX));
  try {
    writeMarker(work, 'dépôt');
    const whole = join(work, 'contenu');
    await mkdir(whole);
    for (const name of files) {
      const to = join(whole, ...name.split('/'));
      await mkdir(dirname(to), { recursive: true });
      await copyReread(join(source, ...name.split('/')), to, tick);
    }
    tick.alive();
    try {
      // Refuse un dossier qui n'est plus vide.
      if (replacing) await rmdir(target);
      else if ((await lstatOrNull(target)) !== null) return 'taken';
    } catch (e) {
      if (!isAbsent(e)) return 'taken';
    }
    await renameOver(whole, target);
    return 'written';
  } finally {
    finishTemp(work);
  }
}

/** Dossiers et fichiers de sauvegardes, tels que l'écran les raconte : attributs seuls. */
export interface CopiesSeen {
  folders: (string | null)[];
  files: ({ size: number; writable: boolean } | null)[];
}
export async function lookAtCopies({ folders, files }: { folders: readonly string[]; files: readonly string[] }, tick: Tick): Promise<CopiesSeen> {
  const each = async <T>(paths: readonly string[], see: (path: string) => T): Promise<T[]> => {
    const out: T[] = [];
    for (const path of paths) {
      out.push(see(path));
      tick.alive();
      await new Promise((done) => setImmediate(done));
    }
    return out;
  };
  return { folders: await each(folders, ON_DISK.folder), files: await each(files, ON_DISK.file) };
}

/**
 * Ce qu'est devenue une sauvegarde programmée dont la fin n'a pas été entendue. `reserved` : nom retenu par un fichier vide, retiré s'il
 * l'est encore ; `copy` : la copie envoyée, reconnue à son en-tête, sous son nom ou un nom voisin « (2) ». Rend le nom qu'elle porte ;
 * `null` : pas arrivée ; `unreadable` : un fichier à cette place ne se laisse pas lire, on ne sait pas.
 */
export async function settleCopy({ reserved, copy }: { reserved: string | null; copy: ScheduleWrittenFile | null }, tick: Tick): Promise<{ name: string } | 'unreadable' | null> {
  let unreadable = false;
  for (let n = 1; copy !== null && n <= RESERVED_NAME_TRIES; n++) {
    const name = basename(numbered(copy.name, n));
    const seen = recognize({ ...copy, name });
    tick.alive();
    if (seen === 'match') return { name };
    if (seen === 'absent') break;
    unreadable ||= seen === 'error';
  }
  if (unreadable) return 'unreadable';
  if (reserved !== null) {
    const st = await lstatOrNull(reserved);
    if (st?.isFile() && st.size === 0) await unlink(reserved);
  }
  return null;
}

/** Rotation « garder les N dernières », d'un trait : elle s'arrête d'elle-même après deux secondes. `now` : en millisecondes. */
export async function rotateCopies(input: Omit<PruneInput, 'now' | 'projects'> & { now: number; projects: readonly TrackedProject[] }, tick: Tick): Promise<PruneResult> {
  tick.alive();
  return pruneScheduledFiles({ ...input, now: new Date(input.now), projects: () => input.projects });
}
