/** Emplacement d'un dossier : ce qui se coupe d'un seul coup (un serveur, un lecteur, un disque monté). */
import { win32 } from 'node:path';

/** Disques et partages montés sous Linux et macOS : le dossier du disque lui-même. Un essai y ajoute son faux serveur. */
export const POSIX_MOUNTS: RegExp[] = [/^\/run\/media\/[^/]+\/[^/]+/, /^\/run\/user\/[^/]+\/gvfs\/[^/]+/, /^\/media\/[^/]+\/[^/]+/, /^\/mnt\/[^/]+/, /^\/Volumes\/[^/]+/];

/** Emplacement d'un dossier : lecteur (`Z:\`), partage (`\\serveur\partage\`), disque monté, sinon la racine. Texte seul. */
export function locationOf(folder: string, platform: NodeJS.Platform = process.platform): string {
  if (platform === 'win32') return win32.parse(win32.normalize(folder)).root.toLowerCase();
  for (const re of POSIX_MOUNTS) {
    const found = re.exec(folder);
    if (found) return found[0];
  }
  return '/';
}
