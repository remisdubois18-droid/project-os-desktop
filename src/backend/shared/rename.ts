/** Mise en place d'un fichier préparé à côté. */
import { rename } from 'node:fs/promises';
import { isTransientFsError } from '../../core/backup/errors';
import { SHARED_FOLDER_RULES } from './rules';

export const codeOf = (e: unknown): string => String((e as NodeJS.ErrnoException | undefined)?.code ?? '');

/** Met `temp` à la place de `target`. Un antivirus ou l'indexation peut refuser un instant : quelques nouveaux essais suffisent. */
export async function renameOver(temp: string, target: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await rename(temp, target);
      return;
    } catch (e) {
      if (attempt >= SHARED_FOLDER_RULES.renameAttempts || !isTransientFsError(codeOf(e))) throw e;
      await new Promise((done) => setTimeout(done, 50 * (attempt + 1)));
    }
  }
}
