/**
 * Fichiers copiés vers ou depuis un dossier de projet : lus sans suivre de lien, copiés en flux, relus pour contrôle, jamais posés sur
 * un fichier présent. Tout est asynchrone ; un serveur qui se tait plus longtemps que prévu arrête le geste au lieu de le figer.
 */
import { createHash } from 'node:crypto';
import { constants, lstatSync, type BigIntStats } from 'node:fs';
import { copyFile, link, lstat, mkdir, open, rename, unlink, utimes, writeFile, type FileHandle } from 'node:fs/promises';
import { dirname } from 'node:path';
import { isTransientFsError } from '../../../core/backup/errors';
import { PROJECT_FOLDER_CAUSES } from '../../../core/contracts/project-folder';
import { PosError } from '../../../core/contracts/errors';
import { PROTECTED_ZONE_MIN, zoneMarkIo } from '../../util/zone-mark';
import { codeOf, dirsTo, isAbsent, lstatOrNull } from './marker';
import { SHARED_FOLDER_RULES } from './shared-folder-rules';

const CHUNK = 1024 * 1024;

/** Point d'injection des essais (coupure à une étape précise) ; le produit ne le change jamais. */
export const COPY_HOOKS: { step?: ((name: string, path: string) => void | Promise<void>) | undefined } = {};

/** Attend une opération du disque, mais pas indéfiniment. */
export async function within<T>(work: Promise<T>, ms: number = SHARED_FOLDER_RULES.chunkMs): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const silence = new Promise<never>((_, fail) => {
    timer = setTimeout(() => fail(new PosError('NOT_FOUND', PROJECT_FOLDER_CAUSES.noAnswer.message, { reason: 'notReachable', cause: 'noAnswer' })), ms);
  });
  work.catch(() => undefined);
  try {
    return await Promise.race([work, silence]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Identité et dates d'un fichier : tant qu'elles n'ont pas bougé, son contenu contrôlé reste valable. Toujours relevées par le nom, et
 * sans le volume : Windows ne le numérote pas de la même façon selon que le fichier est désigné par son nom ou déjà ouvert.
 */
const stampOf = (st: BigIntStats): string => `${st.ino}:${st.size}:${st.mtimeNs}:${st.ctimeNs}`;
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
async function openFile(path: string): Promise<{ file: FileHandle; st: BigIntStats } | null> {
  let file: FileHandle;
  try {
    file = await within(open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0)));
  } catch (e) {
    if (isAbsent(e) && (await within(lstatOrNull(path))) === null) return null;
    if (isAbsent(e) || ['ELOOP', 'EISDIR'].includes(codeOf(e))) throw notAFile(path);
    throw e;
  }
  try {
    const opened = await within(file.stat({ bigint: true }));
    const st = await within(lstat(path, { bigint: true }));
    if (!opened.isFile() || !st.isFile()) throw notAFile(path);
    return { file, st };
  } catch (e) {
    await file.close().catch(() => undefined);
    throw e;
  }
}

/** Lit un fichier en entier par morceaux. */
async function readThrough(path: string, use: (chunk: Buffer) => Promise<void>): Promise<Content | null> {
  const opened = await openFile(path);
  if (opened === null) return null;
  const { file, st } = opened;
  try {
    const hash = createHash('sha256');
    const buffer = Buffer.allocUnsafe(CHUNK);
    let size = 0;
    for (;;) {
      const { bytesRead } = await within(file.read(buffer, 0, CHUNK, size));
      if (bytesRead === 0) break;
      size += bytesRead;
      hash.update(buffer.subarray(0, bytesRead));
      await use(buffer.subarray(0, bytesRead));
    }
    return { size, sha256: hash.digest('hex'), mtime: new Date(Number(st.mtimeMs)), stamp: stampOf(st) };
  } finally {
    await file.close().catch(() => undefined);
  }
}

/** Refuse d'atteindre `name`, dans le sous-dossier `root` d'un dossier de projet, à travers un lien ou une jonction. */
export async function requirePlain(root: string, name: string): Promise<void> {
  for (const at of dirsTo(root, name)) {
    const st = await within(lstatOrNull(at));
    if (st !== null && !st.isDirectory()) throw new PosError('VALIDATION', PROJECT_FOLDER_CAUSES.linkedDir.message, { cause: 'linkedDir', path: at });
  }
}

/** Contenu d'un fichier ; `null` s'il est absent. */
export const contentOf = (path: string): Promise<Content | null> => readThrough(path, async () => undefined);

/** Copie `source` vers un fichier neuf `target`, vidé sur le disque, avec la date de la source. */
export async function copyToNew(source: string, target: string): Promise<Content | null> {
  const output = await within(open(target, 'wx'));
  let copied: Content | null = null;
  try {
    try {
      copied = await readThrough(source, async (chunk) => {
        let written = 0;
        while (written < chunk.length) written += (await within(output.write(chunk, written, chunk.length - written))).bytesWritten;
      });
      await within(output.sync());
    } finally {
      await output.close().catch(() => undefined);
    }
    if (copied !== null) await within(utimes(target, copied.mtime, copied.mtime)).catch(() => undefined);
    return copied;
  } finally {
    if (copied === null) await unlink(target).catch(() => undefined);
  }
}

/**
 * Copie contrôlée : fichier provisoire `temp`, publication sous `target` sans jamais remplacer un fichier (`EEXIST`), puis relecture du
 * fichier publié. Rend le contenu copié ; `null` si la source est absente.
 */
export async function copyChecked(source: string, temp: string, target: string): Promise<Content | null> {
  await COPY_HOOKS.step?.('copy', target);
  let copied: Content | null;
  try {
    copied = await copyToNew(source, temp);
    if (copied === null) return null;
    await COPY_HOOKS.step?.('publish', target);
    try {
      await within(link(temp, target));
    } catch (e) {
      if (codeOf(e) === 'EEXIST' || PosError.is(e)) throw e;
      // Pas de lien physique ici (FAT, certains serveurs) : copie exclusive, refusée aussi si le nom est pris.
      await within(copyFile(temp, target, constants.COPYFILE_EXCL), SHARED_FOLDER_RULES.chunkMs * 10);
      await within(utimes(target, copied.mtime, copied.mtime)).catch(() => undefined);
    }
  } finally {
    await unlink(temp).catch(() => undefined);
  }
  await COPY_HOOKS.step?.('verify', target);
  const reread = await contentOf(target);
  if (reread?.sha256 !== copied.sha256) throw new PosError('INTERNAL', 'Un fichier copié ne se relit pas à l’identique. L’original est intact. Vérifiez le disque, puis recommencez.', { path: target });
  return copied;
}

/**
 * Marque « venu d'Internet » (D-377) sur un fichier posé dans un dossier : ouvert depuis l'Explorateur, il l'est comme l'original. Un
 * volume sans cette marque (certains serveurs, FAT) la refuse : le fichier est posé quand même.
 */
export async function markZone(path: string, zone: number): Promise<void> {
  if (zoneMarkIo.platform !== 'win32' || zone < PROTECTED_ZONE_MIN) return;
  await within(writeFile(`${path}:Zone.Identifier`, `[ZoneTransfer]\r\nZoneId=${zone}\r\n`)).catch(() => undefined);
}

/** Déplace `from` vers un emplacement libre : renommage, ou copie contrôlée puis retrait si les deux ne sont pas sur le même disque. */
export async function moveAside(from: string, to: string): Promise<void> {
  await COPY_HOOKS.step?.('aside', from);
  await mkdir(dirname(to), { recursive: true, mode: 0o700 });
  if ((await lstat(to).catch(() => null)) !== null) throw new PosError('CONFLICT', 'Un fichier occupe déjà la place d’un fichier mis de côté.', { path: to });
  for (let attempt = 0; ; attempt++) {
    try {
      await within(rename(from, to));
      return;
    } catch (e) {
      if (codeOf(e) === 'EXDEV') break;
      if (attempt >= 3 || !isTransientFsError(codeOf(e))) throw e;
      await new Promise((done) => setTimeout(done, 50 * (attempt + 1)));
    }
  }
  const copied = await copyChecked(from, `${to}.project-os-tmp`, to);
  if (copied !== null && (await contentOf(from))?.sha256 === copied.sha256) await within(unlink(from));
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
