/** Emplacement d'un dossier : ce qui se coupe d'un seul coup (un serveur, un lecteur, un disque monté). */
import { sep, win32 } from 'node:path';

/** Disques et partages montés sous Linux et macOS : le dossier du disque lui-même. */
const POSIX_MOUNTS: readonly RegExp[] = [/^\/run\/media\/[^/]+\/[^/]+/, /^\/run\/user\/[^/]+\/gvfs\/[^/]+/, /^\/media\/[^/]+\/[^/]+/, /^\/mnt\/[^/]+/, /^\/Volumes\/[^/]+/];

/** Essais seulement : dossiers du poste qui jouent un serveur. */
export const TEST_SERVERS: string[] = [];

/** Emplacement d'un dossier : lecteur (`Z:\`), partage (`\\serveur\partage\`), disque monté, sinon la racine. Texte seul. */
export function locationOf(folder: string, platform: NodeJS.Platform = process.platform): string {
  const played = TEST_SERVERS.find((server) => folder === server || folder.startsWith(`${server}${sep}`));
  if (played !== undefined) return played;
  if (platform === 'win32') return win32.parse(win32.normalize(folder)).root.toLowerCase();
  for (const re of POSIX_MOUNTS) {
    const found = re.exec(folder);
    if (found) return found[0];
  }
  return '/';
}
