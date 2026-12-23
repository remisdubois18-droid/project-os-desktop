/**
 * Écritures d'un geste sur un partage, en deux ordres : poser sous un nom provisoire, puis publier ; et leur retrait, si la base ne les a
 * pas retenues. Un programme arrêté entre les deux ne publie jamais rien plus tard.
 */
import type { BigIntStats } from 'node:fs';
import { chmod, lstat, mkdir, rmdir, stat, unlink } from 'node:fs/promises';
import { dirname } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { removeTemporary, sweepLeftovers } from '../util/temp-files';
import { contentOf, copyToNew, stampOf, type Content } from './files-io';
import { folderPresence } from './folder-probe';
import { fieldsOf, folderIdOf, sameFolder, type FolderId } from './inspect';
import { isAbsent, lstatOrNull } from './marker';
import { codeOf, placeNew, renameOver } from './rename';
import type { Tick } from './tick';

/** Dossiers du chemin tels qu'ils ont été vus : numéro sur leur disque (« 0 » : le serveur n'en donne pas). */
export type SeenDirs = readonly { path: string; ino: string }[];

async function sameDirs(dirs: SeenDirs): Promise<boolean> {
  for (const [i, dir] of dirs.entries()) {
    const st = await lstatOrNull(dir.path);
    // La racine a été choisie par la personne : elle peut être un lien.
    if (st === null || (i > 0 && !st.isDirectory())) return false;
    if (i > 0 && dir.ino !== '0' && String((await lstat(dir.path, { bigint: true })).ino) !== dir.ino) return false;
  }
  return true;
}

/** Lecture seule sous Windows : un tel fichier ne se remplace ni ne se retire. */
const release = (path: string): Promise<unknown> => (process.platform === 'win32' ? chmod(path, 0o666).catch(() => undefined) : Promise.resolve());
/** Un serveur peut ne pas tenir les droits d'un fichier : il est posé quand même. */
const applyMode = (path: string, mode: number): Promise<unknown> => chmod(path, mode).catch(() => undefined);

/** Ce qui fait reconnaître, plus tard, le fichier que nous avons posé : même numéro ou même date, en plus du même contenu. */
export interface OurMark {
  ino: string;
  mtime: string;
}
const markOf = (st: BigIntStats): OurMark => ({ ino: String(st.ino), mtime: String(st.mtimeMs) });

/** Sous Windows, `mkdir` rend le premier dossier créé avec le préfixe « \\?\ », qu'aucun autre chemin ne porte ici : gardé, ce dossier ne serait pas reconnu. */
const plainPath = (path: string): string => path.replace(/^\\\\\?\\(UNC\\)?/i, (_prefix, unc?: string) => (unc === undefined ? '' : '\\\\'));

/** Copie un fichier du poste sous son nom provisoire, vidé sur le disque et relu. `made` : premier dossier créé. */
export async function stage({ source, target, temp, dirs, sha256 }: { source: string; target: string; temp: string; dirs: SeenDirs; sha256: string }, tick: Tick): Promise<'changed' | { made: string | null; mark: OurMark }> {
  if (!(await sameDirs(dirs))) return 'changed';
  tick.alive();
  const first = await mkdir(dirname(target), { recursive: true });
  const made = first === undefined ? null : plainPath(first);
  await mkdir(dirname(temp), { recursive: true });
  sweepLeftovers(dirname(temp));
  tick.alive();
  if ((await copyToNew(source, temp, tick)) === null) throw new Error('Le fichier à poser n’est plus sur ce poste.');
  if ((await contentOf(temp, tick))?.sha256 !== sha256) {
    removeTemporary(temp);
    throw new PosError('INTERNAL', 'Un fichier copié ne se relit pas à l’identique. L’original est intact. Vérifiez le disque, puis recommencez.', { path: target });
  }
  return { made, mark: markOf(await lstat(temp, { bigint: true })) };
}

export type ToPublish = { op: 'put'; path: string; temp: string; mode: number; old: string | null; dirs: SeenDirs } | { op: 'remove'; path: string; old: string; dirs: SeenDirs };
/** `done` : nombre de fichiers publiés. `taken` : la place vient d'être prise ; `changed` : le partage n'est plus tel qu'il a été vu. */
export type Published = { done: number; refused?: 'taken' | 'changed' | { code: string }; path?: string };

export async function publish({ files }: { files: readonly ToPublish[] }, tick: Tick): Promise<Published> {
  let done = 0;
  for (const f of files) {
    const refuse = (refused: Published['refused']): Published => ({ done, refused, path: f.path });
    tick.alive();
    if (!(await sameDirs(f.dirs))) return refuse('changed');
    const present = await lstat(f.path, { bigint: true }).catch((e: unknown) => {
      if (isAbsent(e)) return null;
      throw e;
    });
    if (f.old === null ? present !== null : present === null || stampOf(present) !== f.old) return refuse(f.old === null ? 'taken' : 'changed');
    tick.alive();
    try {
      if (f.op === 'remove') {
        await release(f.path);
        await unlink(f.path);
      } else if (f.old === null) {
        await placeNew(f.temp, f.path);
        removeTemporary(f.temp);
      }
      else {
        await release(f.path);
        await applyMode(f.temp, f.mode | 0o200);
        await renameOver(f.temp, f.path);
      }
    } catch (e) {
      if (codeOf(e) === 'EEXIST') return refuse('taken');
      if (codeOf(e) === '' || PosError.is(e)) throw e;
      return refuse({ code: codeOf(e) });
    }
    done += 1;
    if (f.op === 'put') await applyMode(f.path, f.mode);
  }
  return { done };
}

export interface ToUndo {
  op: 'put' | 'remove';
  path: string;
  temp: string;
  /** Dossier choisi qui contient le fichier, et ce qui le faisait reconnaître quand l'écriture a commencé. */
  folder: string;
  id: FolderId;
  /** Dossiers du chemin, sous `folder`, présents à ce moment. */
  dirs: readonly string[];
  /** Notre fichier ; `null` : jamais posé, ou un retrait. Sans marque, le contenu suffit : le nom a été tiré pour lui. */
  ours: { sha256: string; mark: OurMark | null } | null;
  /** Ancien contenu, ramené sur le poste ; `null` : la place était libre. */
  old: { source: string; sha256: string; mode: number } | null;
  made: string | null;
}

/**
 * `left` : quelqu'un a changé le fichier depuis, il est laissé tel quel. `gone` : son dossier n'existe plus. `away` : le dossier choisi
 * n'est pas là ; `other` : un autre est à sa place. Le fichier est alors peut-être encore ailleurs. `mark` : fichier qui porte maintenant
 * l'ancien contenu.
 */
export interface Undone {
  state: 'done' | 'left' | 'gone' | 'away' | 'other';
  mark: OurMark | null;
}

/** Remet un fichier comme il était. */
export async function undo({ op, path, temp, folder, id, dirs, ours, old, made }: ToUndo, tick: Tick): Promise<Undone> {
  if ((await folderPresence(folder)) !== null) return { state: 'away', mark: null };
  // Une copie du dossier (miroir, ancienne sauvegarde) porte les mêmes noms : ce qui s'y trouve ne dit rien du nôtre.
  if (!sameFolder(folderIdOf(fieldsOf(await stat(folder, { bigint: true }))), id)) return { state: 'other', mark: null };
  for (const dir of dirs) {
    const st = await lstatOrNull(dir);
    if (st === null) return { state: 'gone', mark: null };
    // Un lien a pris la place du dossier : rien n'est touché à travers lui.
    if (!st.isDirectory()) return { state: 'left', mark: null };
  }
  await unlink(temp).catch((e: unknown) => {
    if (!isAbsent(e)) throw e;
  });
  tick.alive();
  const now = await contentOf(path, tick).catch((e: unknown) => {
    if (PosError.is(e)) return 'notAFile' as const;
    throw e;
  });
  const left = now === 'notAFile' || !(await putBackOld({ op, path, temp, ours, old }, now, tick));
  const mark = left || old === null ? null : markOf(await lstat(path, { bigint: true }));
  // Dossiers créés pour ce fichier : un dossier qui garde quelque chose n'est pas vide, le système refuse de le retirer.
  if (made !== null) for (let at = dirname(path); at.length >= made.length; at = dirname(at)) if (!(await rmdir(at).then(() => true, () => false))) break;
  return { state: left ? 'left' : 'done', mark };
}

/** Faux : le fichier n'est pas celui que nous avions posé, il n'est pas touché. */
async function putBackOld({ op, path, temp, ours, old }: Pick<ToUndo, 'op' | 'path' | 'temp' | 'ours' | 'old'>, now: Content | null, tick: Tick): Promise<boolean> {
  if (old !== null && now?.sha256 === old.sha256) {
    // Sous Windows, la lecture seule est levée avant un remplacement : refusé, il laisse l'ancien contenu sans ses droits.
    await applyMode(path, old.mode);
    return true;
  }
  if (op === 'remove') {
    if (now !== null) return false;
  } else {
    if (now === null) return old === null;
    const mark = markOf(await lstat(path, { bigint: true }));
    // Vide : la place retenue par `placeNew`, avant l'arrêt.
    const empty = now.size === 0 && old === null;
    const same = ours !== null && (ours.mark === null || (ours.mark.ino !== '0' && mark.ino === ours.mark.ino) || mark.mtime === ours.mark.mtime);
    const mine = ours !== null && (empty || (now.sha256 === ours.sha256 && same));
    if (!mine) return ours === null && old === null;
  }
  if (old !== null && (await copyToNew(old.source, temp, tick)) === null) throw new Error('L’ancien contenu n’est plus sur ce poste.');
  tick.alive();
  // La lecture et la copie ont pu durer : quelqu'un a pu enregistrer entre-temps.
  const still = await lstat(path, { bigint: true }).catch((e: unknown) => {
    if (isAbsent(e)) return null;
    throw e;
  });
  if ((still === null ? null : stampOf(still)) !== (now?.stamp ?? null)) {
    removeTemporary(temp);
    return false;
  }
  if (old === null) {
    await release(path);
    await unlink(path);
    return true;
  }
  if (now === null) await placeNew(temp, path);
  else {
    await release(path);
    await renameOver(temp, path);
  }
  removeTemporary(temp);
  await applyMode(path, old.mode);
  return true;
}
