/** Lecture par descripteur : allocation bornée et détection d’un changement de taille. */
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { PosError } from '../../core/contracts/errors';

export function readBoundedFile(path: string, max: number, subject = 'Le fichier'): Buffer {
  const fd = openSync(path, 'r');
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
    if (count !== st.size || fstatSync(fd).size !== st.size) throw new PosError('UNSUPPORTED', `${subject} a changé pendant la lecture. Relancez l’aperçu.`);
    return bytes.subarray(0, count);
  } finally { closeSync(fd); }
}
