/**
 * Fichier de projet lu depuis le dossier partagé : apporté d'abord dans l'Espace de travail par le programme à part, puis lu là. Un fichier
 * choisi ailleurs (disque du poste, clé) est lu à sa place.
 */
import { basename, dirname } from 'node:path';
import { sharedFolders, silence } from '../../shared/folders';
import type { Content } from '../../shared/files-io';
import { locationOf } from '../../shared/location';
import { isWithinDirectory } from '../../util/paths';
import { documentsFolderOf } from '../../workspace/integrity';
import { withPassage } from '../../workspace/passage';
import type { WorkspaceSession } from '../../workspace/session';
import { PROJECT_FILE_LIMITS } from '../../../core/contracts/project-file';
import { fileError } from './read';

/** `content` : le fichier tel qu'il a été apporté ; `null` s'il est lu à sa place. */
export function readFromShare<T>(session: WorkspaceSession, path: string, use: (local: string, content: Content | null) => Promise<T>): Promise<T> {
  const folder = documentsFolderOf(session.db);
  if (folder === null || !isWithinDirectory(folder, path)) return use(path, null);
  return withPassage(session.info.directory, async (local) => {
    const from = { root: dirname(path), name: basename(path) };
    // Un lien, un dossier ou un accès refusé à cette place : le même refus que pour tout fichier illisible.
    const answer = await sharedFolders.run(locationOf(folder), folder, 'bring', { from, target: local, reread: false, maxBytes: PROJECT_FILE_LIMITS.fileBytes }).catch(() => ({ value: null }));
    if ('silent' in answer) throw silence(answer.silent);
    if (answer.value === null) throw fileError('unreadable_source');
    return use(local, answer.value);
  });
}
