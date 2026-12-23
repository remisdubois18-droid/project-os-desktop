/**
 * Écriture d'un nouveau fichier du projet (F1A) : temporaire voisin créé en exclusif (mode 0600 par défaut), contenu synchronisé sur le
 * disque, puis publication **sans jamais remplacer** un fichier existant. Un échec ne laisse ni temporaire ni fichier partiel ; si une
 * coupure en laisse un, il n'empêche pas l'écriture suivante, qui le retire (`util/temp-files.ts`).
 * Le temporaire est dans le dossier de destination (condition d'une publication sans remplacement) : limite écrite à la fiche.
 */
import { closeSync, fchmodSync, fsyncSync, openSync, writeSync } from '../../util/fs';
import { dirname } from 'node:path';
import { publishWithoutReplace } from '../../util/files';
import { removeTemporary, requireNameFits, sweepLeftovers, temporaryFor } from '../../util/temp-files';

/**
 * `mode` : droits du fichier (0600 par défaut, inchangé pour `build` ; le dépôt en dossier partagé passe 0640). Posés **explicitement**
 * sur le descripteur avant publication (l'umask du poste ne le garantit pas) ; sans effet sous Windows (droits du dossier).
 */
export function writeNewFile(target: string, data: Uint8Array, hooks: { beforePublish?: () => void } = {}, mode = 0o600): void {
  requireNameFits(target);
  sweepLeftovers(dirname(target));
  const temp = temporaryFor(target);
  let created = false;
  try {
    const fd = openSync(temp, 'wx', mode);
    created = true;
    try {
      let done = 0;
      while (done < data.length) done += writeSync(fd, data, done, Math.min(data.length - done, 8 * 1024 * 1024));
      if (process.platform !== 'win32') fchmodSync(fd, mode);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    hooks.beforePublish?.();
    publishWithoutReplace(temp, target);
  } catch (e) {
    if (created) removeTemporary(temp);
    throw e;
  }
}
