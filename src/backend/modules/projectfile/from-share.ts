/**
 * Fichier de projet lu depuis le dossier partagé : apporté d'abord dans l'Espace de travail par le programme à part, puis lu là. Un fichier
 * choisi ailleurs (disque du poste, clé) est lu à sa place.
 */
import { basename, dirname } from 'node:path';
import { sharedFolders, silence } from '../../shared/folders';
import type { Content } from '../../shared/files-io';
import { locationOf } from '../../shared/location';
import { relationOf } from '../../util/folder-relation';
import { isSilent } from '../../util/temp-files';
import { documentsFolderOf } from '../../workspace/integrity';
import { withPassage } from '../../workspace/passage';
import type { WorkspaceSession } from '../../workspace/session';
import { PosError } from '../../../core/contracts/errors';
import { PROJECT_FILE_LIMITS } from '../../../core/contracts/project-file';
import { fileError } from './read';

/** Un lien, un dossier ou un accès refusé à cette place : le même refus que pour tout fichier illisible. Une coupure se dit comme telle. */
function refusalOf(e: unknown): unknown {
  if (isSilent(e)) return silence('location');
  if (PosError.is(e)) return e.code !== 'VALIDATION' ? e : fileError((e.details as { tooBig?: boolean } | undefined)?.tooBig ? 'too_big' : 'unreadable_source');
  return fileError('unreadable_source');
}

/** `content` : le fichier tel qu'il a été apporté ; `null` s'il est lu à sa place. */
export function readFromShare<T>(session: WorkspaceSession, path: string, use: (local: string, content: Content | null) => Promise<T>): Promise<T> {
  const folder = documentsFolderOf(session.db);
  if (folder === null || relationOf(path, folder) !== 'inside') return use(path, null);
  return withPassage(session.info.directory, async (local) => {
    const from = { root: dirname(path), name: basename(path), judged: true };
    const answer = await sharedFolders.run(locationOf(folder), folder, 'bring', { from, target: local, reread: false, maxBytes: PROJECT_FILE_LIMITS.fileBytes }).catch((e: unknown) => {
      throw refusalOf(e);
    });
    if ('silent' in answer) throw silence(answer.silent);
    if (answer.value === null) throw fileError('unreadable_source');
    return use(local, answer.value);
  });
}
