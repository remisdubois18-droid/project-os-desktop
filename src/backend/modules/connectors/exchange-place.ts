/**
 * Fichier d'échange d'une connexion et serveur coupé (D-490). Un même fichier peut se nommer de deux façons (`Z:\x.xlsx` et
 * `\\serveur\partage\x.xlsx`) : les chemins réels sont demandés au programme à part, jamais lus par la partie locale.
 */
import { basename, dirname, join } from 'node:path';
import { sharedFolders } from '../../shared/folders';
import { locationOf } from '../../shared/location';
import { SHARED_FOLDER_RULES } from '../../shared/rules';
import type { WorkspaceSession } from '../../workspace/session';

/** Chemin réel d'un fichier, qui peut ne pas exister encore ; `null` : son serveur ne répond pas, ou le refuse. */
async function realPlace(s: WorkspaceSession, path: string): Promise<string | null> {
  // Un raccourci du poste mène peut-être à un serveur muet : ce silence n'est pas celui du disque qui le porte.
  const location = locationOf(path) === locationOf(s.info.directory) ? `poste:${path}` : locationOf(path);
  const real = (paths: string[]) => sharedFolders.ask(location, dirname(path), 'realPaths', { paths }, { silenceMs: SHARED_FOLDER_RULES.probeMs }).then(([p]) => p!);
  const found = await real([path]).catch(() => real([dirname(path)]).then((dir) => join(dir, basename(path)), () => null));
  return found !== null && process.platform === 'win32' ? found.toLowerCase() : found;
}

/**
 * Connexion qui a déjà ce fichier sous un chemin d'un autre emplacement ; `null` : aucune. Rendu tout de suite quand rien n'est à
 * demander : les chemins d'un même emplacement sont comparés par les contrôles communs.
 */
export function twinOf(s: WorkspaceSession, filePath: string | undefined, selfId: string | null): Promise<string | null> | null {
  if (filePath === undefined) return null;
  const others = s.db
    .all<{ id: string; file_path: string }>("SELECT id, file_path FROM connector_connections WHERE archived_at IS NULL AND transport <> 'webdav'")
    .filter((c) => c.id !== selfId && c.file_path !== '' && locationOf(c.file_path) !== locationOf(filePath));
  if (others.length === 0) return null;
  return Promise.all([realPlace(s, filePath), ...others.map((c) => realPlace(s, c.file_path))]).then(([mine, ...theirs]) => (mine === null ? null : (others[theirs.indexOf(mine)]?.id ?? null)));
}
