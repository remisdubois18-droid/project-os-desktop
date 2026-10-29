/**
 * Écriture d'un nouveau fichier du projet (F1A) : temporaire voisin créé en exclusif (mode 0600), contenu synchronisé sur le
 * disque, puis publication **sans jamais remplacer** un fichier existant. Un échec ne laisse ni temporaire ni fichier partiel.
 * Le temporaire est dans le dossier de destination (condition d'une publication sans remplacement) : limite écrite à la fiche.
 */
import { closeSync, fsyncSync, openSync, writeSync } from 'node:fs';
import { TEMP_SUFFIX, publishWithoutReplace, removeQuietly } from '../../util/files';

export function writeNewFile(target: string, data: Uint8Array, hooks: { beforePublish?: () => void } = {}): void {
  const temp = `${target}${TEMP_SUFFIX}`;
  try {
    const fd = openSync(temp, 'wx', 0o600);
    try {
      let done = 0;
      while (done < data.length) done += writeSync(fd, data, done, Math.min(data.length - done, 8 * 1024 * 1024));
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    hooks.beforePublish?.();
    publishWithoutReplace(temp, target);
  } catch (e) {
    removeQuietly(temp);
    throw e;
  }
}
