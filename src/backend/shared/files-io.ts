/**
 * Fichiers copiés vers ou depuis un dossier de projet : lus sans suivre de lien, copiés en flux, relus pour contrôle, jamais posés sur
 * un fichier présent. Vers un dossier partagé, ces fonctions tournent dans le programme à part (`gestures.ts`) : `tick` dit à chaque
 * morceau que l'emplacement répond encore, et arrête un travail que plus personne n'attend. Dans l'Espace de travail, sans `tick`.
 */
import { createHash } from 'node:crypto';
import { constants, lstatSync, type BigIntStats } from 'node:fs';
import { chmod, lstat, mkdir, open, rename, unlink, utimes, writeFile, type FileHandle } from 'node:fs/promises';
import { dirname } from 'node:path';
import { isTransientFsError } from '../../core/backup/errors';
import { PROJECT_FOLDER_CAUSES } from '../../core/contracts/project-folder';
import { PosError } from '../../core/contracts/errors';
import { removeTemporary } from '../util/temp-files';
import { PROTECTED_ZONE_MIN, zoneMarkIo } from '../util/zone-mark';
import { placeNew } from './rename';
import { codeOf, dirsTo, isAbsent, lstatOrNull } from './marker';
import { NO_TICK, type Tick } from './tick';

const CHUNK = 1024 * 1024;
/** Écrit pour de bon tous les 32 Mo : un seul vidage à la fin d'un gros fichier durerait assez pour faire croire le serveur muet. */
const FLUSH_EVERY = 32 * CHUNK;

/** Point d'injection des essais (coupure à une étape précise) ; le produit ne le change jamais. */
export const COPY_HOOKS: { step?: ((name: string, path: string) => void | Promise<void>) | undefined } = {};

/**
 * Identité et dates d'un fichier : tant qu'elles n'ont pas bougé, son contenu contrôlé reste valable. Toujours relevées par le nom, et
 * sans le volume : Windows ne le numérote pas de la même façon selon que le fichier est désigné par son nom ou déjà ouvert.
 */
export const stampOf = (st: BigIntStats): string => `${st.ino}:${st.size}:${st.mtimeNs}:${st.ctimeNs}`;
export function stampSync(path: string): string | null {
  const st = lstatSync(path, { bigint: true, throwIfNoEntry: false });
  return st === undefined ? null : stampOf(st);
}

export interface Content {
  size: number;
  sha256: string;
  mtime: Date;
  stamp: string;
}

const notAFile = (path: string) => new PosError('VALIDATION', 'Un lien ou un dossier occupe la place d’un document. Il n’a pas été lu.', { path });

/** Ouvre d'abord, contrôle ensuite ce qui est ouvert : un fichier ordinaire, désigné par un nom qui n'est pas un lien (Windows les suit à l'ouverture). */
export async function openFile(path: string): Promise<{ file: FileHandle; st: BigIntStats } | null> {
  let file: FileHandle;
  try {
    file = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  } catch (e) {
    if (isAbsent(e) && (await lstatOrNull(path)) === null) return null;
    if (isAbsent(e) || ['ELOOP', 'EISDIR'].includes(codeOf(e))) throw notAFile(path);
    throw e;
  }
  try {
    const opened = await file.stat({ bigint: true });
    const st = await lstat(path, { bigint: true });
    if (!opened.isFile() || !st.isFile()) throw notAFile(path);
    return { file, st };
  } catch (e) {
    await file.close().catch(() => undefined);
    // Retiré par son auteur entre l'ouverture et ce contrôle.
    if (isAbsent(e)) return null;
    throw e;
  }
}

/** Lit un fichier en entier par morceaux. */
async function readThrough(path: string, use: (chunk: Buffer) => Promise<void>, tick: Tick, maxBytes = Infinity): Promise<Content | null> {
  const opened = await openFile(path);
  if (opened === null) return null;
  const { file, st } = opened;
  try {
    if (st.size > maxBytes) throw new PosError('VALIDATION', 'Ce fichier est trop gros.', { tooBig: true, path, size: Number(st.size) });
    const hash = createHash('sha256');
    const buffer = Buffer.allocUnsafe(CHUNK);
    let size = 0;
    for (;;) {
      const { bytesRead } = await file.read(buffer, 0, CHUNK, size);
      tick.alive();
      if (bytesRead === 0) break;
      size += bytesRead;
      hash.update(buffer.subarray(0, bytesRead));
      await use(buffer.subarray(0, bytesRead));
      tick.alive(bytesRead);
    }
    return { size, sha256: hash.digest('hex'), mtime: new Date(Number(st.mtimeMs)), stamp: stampOf(st) };
  } finally {
    await file.close().catch(() => undefined);
  }
}

/** Refuse d'atteindre `name`, dans le sous-dossier `root` d'un dossier de projet, à travers un lien ou une jonction. */
export async function requirePlain(root: string, name: string): Promise<void> {
  for (const at of dirsTo(root, name)) {
    const st = await lstatOrNull(at);
    if (st !== null && !st.isDirectory()) throw new PosError('VALIDATION', PROJECT_FOLDER_CAUSES.linkedDir.message, { cause: 'linkedDir', path: at });
  }
}

/** Contenu d'un fichier ; `null` s'il est absent. */
export const contentOf = (path: string, tick: Tick = NO_TICK): Promise<Content | null> => readThrough(path, async () => undefined, tick);

/** Copie `source` vers un fichier neuf `target`, vidé sur le disque, avec la date de la source. */
export async function copyToNew(source: string, target: string, tick: Tick = NO_TICK, maxBytes = Infinity): Promise<Content | null> {
  const output = await open(target, 'wx');
  let copied: Content | null = null;
  let pending = 0;
  try {
    try {
      copied = await readThrough(source, async (chunk) => {
        let written = 0;
        while (written < chunk.length) written += (await output.write(chunk, written, chunk.length - written)).bytesWritten;
        pending += written;
        if (pending < FLUSH_EVERY) return;
        await output.sync();
        pending = 0;
      }, tick, maxBytes);
      await output.sync();
    } finally {
      await output.close().catch(() => undefined);
    }
    if (copied !== null) await utimes(target, copied.mtime, copied.mtime).catch(() => undefined);
    return copied;
  } finally {
    if (copied === null) removeTemporary(target);
  }
}

export interface PublishOptions {
  /** Droits du fichier posé (sans effet sous Windows : ceux du dossier). */
  mode?: number | undefined;
  /** Essais seulement : juste avant la publication. */
  beforePublish?: (() => void) | undefined;
}

/**
 * Copie contrôlée : fichier provisoire `temp`, publication sous `target` sans jamais remplacer un fichier (`EEXIST`), puis relecture du
 * fichier publié. Rend le contenu copié ; `null` si la source est absente.
 */
export async function copyChecked(source: string, temp: string, target: string, tick: Tick = NO_TICK, opts: PublishOptions = {}): Promise<Content | null> {
  await COPY_HOOKS.step?.('copy', target);
  let copied: Content | null;
  try {
    copied = await copyToNew(source, temp, tick);
    if (copied === null) return null;
    if (opts.mode !== undefined && process.platform !== 'win32') await chmod(temp, opts.mode);
    opts.beforePublish?.();
    await COPY_HOOKS.step?.('publish', target);
    tick.alive();
    await placeNew(temp, target);
  } finally {
    removeTemporary(temp);
  }
  await COPY_HOOKS.step?.('verify', target);
  const reread = await contentOf(target, tick);
  if (reread?.sha256 !== copied.sha256) throw new PosError('INTERNAL', 'Un fichier copié ne se relit pas à l’identique. L’original est intact. Vérifiez le disque, puis recommencez.', { path: target });
  return copied;
}

/**
 * Marque « venu d'Internet » (D-377) sur un fichier posé dans un dossier : ouvert depuis l'Explorateur, il l'est comme l'original. Un
 * volume sans cette marque (certains serveurs, FAT) la refuse : le fichier est posé quand même.
 */
export async function markZone(path: string, zone: number): Promise<void> {
  if (zoneMarkIo.platform !== 'win32' || zone < PROTECTED_ZONE_MIN) return;
  await writeFile(`${path}:Zone.Identifier`, `[ZoneTransfer]\r\nZoneId=${zone}\r\n`).catch(() => undefined);
}

/** Déplace `from` vers un emplacement libre : renommage, ou copie contrôlée puis retrait si les deux ne sont pas sur le même disque. */
export async function moveAside(from: string, to: string): Promise<void> {
  await COPY_HOOKS.step?.('aside', from);
  await mkdir(dirname(to), { recursive: true, mode: 0o700 });
  if ((await lstat(to).catch(() => null)) !== null) throw new PosError('CONFLICT', 'Un fichier occupe déjà la place d’un fichier mis de côté.', { path: to });
  for (let attempt = 0; ; attempt++) {
    try {
      await rename(from, to);
      return;
    } catch (e) {
      if (codeOf(e) === 'EXDEV') break;
      if (attempt >= 3 || !isTransientFsError(codeOf(e))) throw e;
      await new Promise((done) => setTimeout(done, 50 * (attempt + 1)));
    }
  }
  const copied = await copyChecked(from, `${to}.project-os-tmp`, to);
  if (copied !== null && (await contentOf(from))?.sha256 === copied.sha256) await unlink(from);
}

/** Refus du disque dit simplement ; une `PosError` est rendue telle quelle. */
export function explainCopy(e: unknown): PosError {
  if (PosError.is(e)) return e;
  const code = codeOf(e);
  if (['ENOSPC', 'EDQUOT'].includes(code)) return new PosError('VALIDATION', PROJECT_FOLDER_CAUSES.full.message, { cause: 'full', code });
  if (code === 'EBUSY') return new PosError('CONFLICT', 'Un fichier est tenu par un autre logiciel. Fermez-le, puis réessayez.', { reason: 'documentOpen', code });
  if (['EACCES', 'EPERM', 'EROFS'].includes(code)) return new PosError('FORBIDDEN', 'Le système refuse l’accès à un fichier : il est ouvert par un autre programme, ou vos droits ne suffisent pas. Fermez-le ou vérifiez vos droits, puis réessayez.', { cause: 'noWrite', code });
  if (code === '') return new PosError('INTERNAL', 'La copie n’a pas pu se faire. Réessayez.', { message: String(e) });
  return new PosError('NOT_FOUND', PROJECT_FOLDER_CAUSES.location.message, { cause: 'location', code });
}
