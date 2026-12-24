/** Écritures du serveur : un fichier est posé entier ou pas du tout, et tient à une coupure de courant. */
import { randomBytes } from 'node:crypto';
import { open, rename, rm, type FileHandle } from 'node:fs/promises';
import { join } from 'node:path';
import { isTransientFsError } from '../core/backup/errors';

export const TEMPORARY = '.en-cours-';

/** Le dossier aussi garde la trace du nouveau nom ; Windows ne sait pas le demander et n'en a pas besoin. */
async function syncDir(dir: string): Promise<void> {
  if (process.platform === 'win32') return;
  const handle = await open(dir, 'r');
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

const RENAME_ATTEMPTS = 8;
/** Sous Windows, un antivirus tient parfois un instant le fichier neuf, ou un autre programme lit l'ancien : quelques nouveaux essais suffisent. */
async function renameOver(from: string, to: string): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await rename(from, to);
    } catch (e) {
      if (attempt >= RENAME_ATTEMPTS || !isTransientFsError((e as NodeJS.ErrnoException).code)) throw e;
      await new Promise((done) => setTimeout(done, 50 * (attempt + 1)));
    }
  }
}

/** `fill` écrit le contenu ; s'il lève, rien n'est posé. Le fichier du même nom est remplacé. */
export async function placeFile(dir: string, name: string, fill: (file: FileHandle) => Promise<void>): Promise<void> {
  const temporary = join(dir, `${TEMPORARY}${randomBytes(8).toString('hex')}`);
  try {
    const file = await open(temporary, 'wx', 0o600);
    try {
      await fill(file);
      await file.sync();
    } finally {
      await file.close();
    }
    await renameOver(temporary, join(dir, name));
  } catch (e) {
    await rm(temporary, { force: true });
    throw e;
  }
  await syncDir(dir);
}
export const placeBytes = (dir: string, name: string, parts: readonly (Uint8Array | string)[]): Promise<void> =>
  placeFile(dir, name, async (file) => {
    for (const part of parts) await file.writeFile(part);
  });

/** Un travail à la fois par clé, dans l'ordre des demandes. */
export class Turns {
  private readonly last = new Map<string, Promise<unknown>>();
  take<T>(key: string, work: () => Promise<T>): Promise<T> {
    const run = (this.last.get(key) ?? Promise.resolve()).then(work, work);
    const settled = run.catch(() => undefined).then(() => {
      if (this.last.get(key) === settled) this.last.delete(key);
    });
    this.last.set(key, settled);
    return run;
  }
}
