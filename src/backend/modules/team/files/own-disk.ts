/** Fichiers de l'Espace de travail et du dossier privé de cet ordinateur : jamais un dossier partagé, qui passe par `backend/shared` (D-490). */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync } from 'node:fs';
import { open, rm } from 'node:fs/promises';
import { removeQuietly } from '../../../util/files';
import { sha256File } from '../../../util/hash';

export const isOnDisk = (path: string): boolean => existsSync(path);
export const sizeOnDisk = (path: string): number => lstatSync(path, { throwIfNoEntry: false })?.size ?? 0;
export const removePrivate = (path: string): Promise<void> => rm(path, { force: true });

/** Retire ce fichier s'il a encore ce contenu ; modifié ici, il reste. */
export async function removeIfSame(path: string, sha256: string): Promise<void> {
  if (lstatSync(path, { throwIfNoEntry: false })?.isFile() && (await sha256File(path)) === sha256) removeQuietly(path);
}

/**
 * Écrit un morceau à sa place, et oublie ce qui aurait été écrit après par un passage coupé. Jamais ouvert en ajout (« a ») : Windows refuse alors de
 * raccourcir le fichier (EPERM).
 */
export async function writePart(path: string, offset: number, bytes: Buffer): Promise<void> {
  const out = await open(path, offset === 0 ? 'w' : 'r+', 0o600);
  try {
    if (offset > 0) await out.truncate(offset);
    for (let done = 0; done < bytes.length; ) done += (await out.write(bytes, done, bytes.length - done, offset + done)).bytesWritten;
  } finally {
    await out.close();
  }
}

export async function* blocksOf(path: string): AsyncGenerator<Buffer> {
  const file = await open(path, 'r');
  try {
    for (;;) {
      const { bytesRead, buffer } = await file.read(Buffer.allocUnsafe(1024 * 1024), 0, 1024 * 1024, null);
      if (bytesRead === 0) return;
      yield buffer.subarray(0, bytesRead);
    }
  } finally {
    await file.close();
  }
}

export async function digestOf(path: string, signal: AbortSignal): Promise<string> {
  const hash = createHash('sha256');
  for await (const block of blocksOf(path)) {
    hash.update(block);
    signal.throwIfAborted();
  }
  return hash.digest('hex');
}
