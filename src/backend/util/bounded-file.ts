/** Lecture par descripteur : allocation bornée et détection d’un changement de taille. */
import { closeSync, constants, fstatSync, openSync, readSync } from 'node:fs';
import { PosError } from '../../core/contracts/errors';

/**
 * Drapeaux d'ouverture en lecture d'un chemin fourni par l'interface : jamais bloquante (POSIX `O_NONBLOCK` — une FIFO
 * sans écrivain ne gèle pas le processus principal, revue du 2026-10-14 zone 1 m-3). Sans effet sur la lecture d'un
 * fichier ordinaire ; l'appelant vérifie le type sur le descripteur ouvert (`fstat`). Sous Windows le drapeau n'existe
 * pas (périphériques et canaux nommés : non vérifié, point ouvert de la revue).
 */
export const READ_NONBLOCK = constants.O_RDONLY | (constants.O_NONBLOCK ?? 0);

export function readBoundedFile(path: string, max: number, subject = 'Le fichier', options: { noFollow?: boolean; checkMtime?: boolean } = {}): Buffer {
  const fd = openSync(path, READ_NONBLOCK | (options.noFollow ? constants.O_NOFOLLOW : 0));
  try {
    const st = fstatSync(fd);
    if (!st.isFile() || st.size > max) throw new PosError('UNSUPPORTED', `${subject} dépasse la limite autorisée ou n’est pas un fichier ordinaire.`);
    const bytes = Buffer.alloc(Math.min(st.size + 1, max + 1));
    let count = 0;
    while (count < bytes.length) {
      const n = readSync(fd, bytes, count, bytes.length - count, null);
      if (n === 0) break;
      count += n;
    }
    const after = fstatSync(fd);
    if (count !== st.size || after.size !== st.size || (options.checkMtime && after.mtimeMs !== st.mtimeMs)) throw new PosError('UNSUPPORTED', `${subject} a changé pendant la lecture. Relancez l’aperçu.`);
    return bytes.subarray(0, count);
  } finally { closeSync(fd); }
}
