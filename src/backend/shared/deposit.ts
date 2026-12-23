/** Fichiers entiers posés dans un dossier partagé hors d'un dossier de projet, et contrôle qu'il s'écrit. */
import { chmod, lstat, mkdir, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isSilent, removeTemporary, sweepLeftovers, temporaryFor } from '../util/temp-files';
import { copyChecked, copyToNew, stampOf } from './files-io';
import { codeOf, renameOver } from './rename';
import type { Tick } from './tick';

/** Pourquoi un dossier ne sert pas : pas un dossier, absent, muet, plein, ou sans droit d'écriture. */
export type FolderRefusal = 'notAFolder' | 'absent' | 'silent' | 'full' | 'noRight';

/** Le dossier existe et s'écrit : fichier témoin posé, puis retiré aussitôt. `null` : tout va bien. */
export async function folderWritable({ folder }: { folder: string }): Promise<FolderRefusal | null> {
  try {
    if (!(await stat(folder)).isDirectory()) return 'notAFolder';
  } catch (e) {
    return isSilent(e) ? 'silent' : 'absent';
  }
  sweepLeftovers(folder);
  const witness = temporaryFor(join(folder, '.projectos-controle'));
  try {
    await writeFile(witness, 'controle', { flag: 'wx' });
    return null;
  } catch (e) {
    if (isSilent(e)) return 'silent';
    return ['ENOSPC', 'EDQUOT'].includes(codeOf(e)) ? 'full' : 'noRight';
  } finally {
    removeTemporary(witness);
  }
}

export interface Deposit {
  /** Fichier du poste. */
  source: string;
  dir: string;
  name: string;
  /** Droits du fichier (sans effet sous Windows) ; absent : ceux d'un fichier ordinaire. */
  mode?: number | undefined;
  /** Nom provisoire noté dans le carnet ; un reste d'un dépôt arrêté y est repris. */
  temp?: string | undefined;
  /** Le dossier est créé s'il manque, et retiré si rien n'a pu y être posé. */
  create: boolean;
  /** Essais seulement (une fonction ne traverse pas un message) : avant la première écriture, puis juste avant la publication. */
  seams?: { beforeWrite?: ((target: string) => void) | undefined; beforePublish?: ((target: string) => void) | undefined } | undefined;
}

/** Pose un fichier neuf, jamais à la place d'un autre. `taken` : ce nom est pris ; `notAFolder` : le dossier est un lien ou un fichier. */
export async function depositNew({ source, dir, name, mode, create, seams, temp: noted }: Deposit, tick: Tick): Promise<'written' | 'taken' | 'notAFolder'> {
  const target = join(dir, name);
  let created = false;
  let written = false;
  try {
    if (create) {
      try {
        await mkdir(dir);
        created = true;
        if (process.platform !== 'win32') await chmod(dir, 0o750);
      } catch (e) {
        // Un autre dépôt vient de le créer : il est à lui, jamais retiré par celui-ci ; il doit être un vrai dossier.
        if (codeOf(e) !== 'EEXIST') throw e;
        if (!(await lstat(dir)).isDirectory()) return 'notAFolder';
      }
    }
    tick.alive();
    seams?.beforeWrite?.(target);
    sweepLeftovers(dir);
    const temp = noted ?? temporaryFor(target);
    if (noted !== undefined) await rm(noted, { force: true });
    if ((await copyChecked(source, temp, target, tick, { mode, beforePublish: () => seams?.beforePublish?.(target) })) === null) throw new Error('Le fichier à déposer n’est plus sur ce poste.');
    written = true;
    return 'written';
  } catch (e) {
    if (codeOf(e) === 'EEXIST') return 'taken';
    throw e;
  } finally {
    // Refuse un dossier non vide : un fichier d'une autre personne n'est jamais retiré.
    if (created && !written) await rmdir(dir).catch(() => undefined);
  }
}

/** Remplace un fichier s'il est resté tel qu'il a été lu (`stamp`) ; `edited` : il a changé, rien n'est touché. */
export async function putBack({ source, target, stamp, mode }: { source: string; target: string; stamp: string; mode: number }, tick: Tick): Promise<'replaced' | 'edited'> {
  const temp = temporaryFor(target);
  try {
    if ((await copyToNew(source, temp, tick)) === null) throw new Error('Le fichier à déposer n’est plus sur ce poste.');
    if (process.platform !== 'win32') await chmod(temp, mode);
    tick.alive();
    if (stampOf(await lstat(target, { bigint: true })) !== stamp) return 'edited';
    await renameOver(temp, target);
    return 'replaced';
  } finally {
    removeTemporary(temp);
  }
}
