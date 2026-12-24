/** Mise en place d'un fichier préparé à côté. */
import { link, lstat, open, rename, unlink } from 'node:fs/promises';
import { isTransientFsError } from '../../core/backup/errors';
import { SHARED_FOLDER_RULES } from './rules';

export const codeOf = (e: unknown): string => String((e as NodeJS.ErrnoException | undefined)?.code ?? '');

/** Renommage ou retrait : un antivirus ou l'indexation peut refuser un instant, quelques nouveaux essais suffisent. */
export async function withRetries(work: () => Promise<void>): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await work();
      return;
    } catch (e) {
      if (attempt >= SHARED_FOLDER_RULES.renameAttempts || !isTransientFsError(codeOf(e))) throw e;
      await new Promise((done) => setTimeout(done, 50 * (attempt + 1)));
    }
  }
}

/** Met `temp` à la place de `target`. */
export const renameOver = (temp: string, target: string): Promise<void> => withRetries(() => rename(temp, target));

/**
 * Donne à `temp` le nom `target`, sans jamais prendre la place d'un fichier (`EEXIST`). Sans lien physique (FAT, certains serveurs), la place
 * est d'abord retenue par un fichier vide, puis remplacée d'un coup : un arrêt ne laisse jamais un contenu coupé.
 */
export async function placeNew(temp: string, target: string): Promise<void> {
  try {
    await link(temp, target);
  } catch (e) {
    if (codeOf(e) === 'EEXIST') throw e;
    const held = await open(target, 'wx');
    const { ino } = await held.stat({ bigint: true });
    await held.close();
    try {
      await renameOver(temp, target);
    } catch (refused) {
      // La place retenue n'est rendue que si elle est encore vide, et à nous.
      const left = await lstat(target, { bigint: true }).catch(() => null);
      if (left?.isFile() && left.size === 0n && left.ino === ino) await unlink(target).catch(() => undefined);
      throw refused;
    }
  }
}
