/**
 * Écriture d'un nouveau fichier du projet (F1A) : temporaire voisin créé en exclusif (mode 0600 par défaut), contenu synchronisé sur le
 * disque, puis publication **sans jamais remplacer** un fichier existant. Un échec ne laisse ni temporaire ni fichier partiel.
 * Le temporaire est dans le dossier de destination (condition d'une publication sans remplacement) : limite écrite à la fiche.
 */
import { closeSync, fchmodSync, fsyncSync, openSync, writeSync } from 'node:fs';
import { PosError } from '../../../core/contracts/errors';
import { TEMP_SUFFIX, publishWithoutReplace, removeQuietly } from '../../util/files';

/**
 * `mode` : droits du fichier (0600 par défaut, inchangé pour `build` ; le dépôt en dossier partagé passe 0640). Posés **explicitement**
 * sur le descripteur avant publication (l'umask du poste ne le garantit pas) ; sans effet sous Windows (droits du dossier).
 */
export function writeNewFile(target: string, data: Uint8Array, hooks: { beforePublish?: () => void } = {}, mode = 0o600): void {
  const temp = `${target}${TEMP_SUFFIX}`;
  let created = false;
  try {
    let fd: number;
    try {
      fd = openSync(temp, 'wx', mode);
      created = true;
    } catch (e) {
      // Un temporaire de ce nom existe déjà : une fabrication est en cours ou a été interrompue. Il n'est pas à nous : on n'y touche pas.
      if ((e as NodeJS.ErrnoException).code === 'EEXIST')
        throw new PosError('CONFLICT', 'Une fabrication de ce fichier est déjà en cours ou a été interrompue : choisissez un autre nom, ou supprimez le fichier de même nom qui se termine par « .project-os-tmp ».');
      throw e;
    }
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
    if (created) removeQuietly(temp);
    throw e;
  }
}
