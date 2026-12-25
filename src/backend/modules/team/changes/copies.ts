/** Copies d'un projet partagé sur cet ordinateur (D-548) : en retirer une ne concerne que lui, rien n'en part. */
import { TRASH_PORT, type TrashPort } from '../../../../core/trash/port';
import { newId } from '../../../../core/domain/ids';
import type { WorkspaceSession } from '../../../workspace/session';
import { teamChangesOf } from './service';

const missing = (): never => {
  throw new Error('La corbeille n’est pas prête.');
};

/**
 * Retire de cet ordinateur la copie d'un projet, et ce que le registre en savait : reçue de nouveau, elle se reprend du début. Garder le registre ferait
 * passer cette absence pour des suppressions. Dans la transaction ouverte, s'il y en a une ; appeler ensuite `removeNotedFiles`.
 */
export function dropCopy(s: WorkspaceSession, projectId: string): void {
  teamChangesOf(s).locally(() => eraseHere(s, projectId));
}

/** Le retrait lui-même, sous `locally`. `movedAside` : le contenu est déjà passé sous d'autres identifiants, ne reste à retirer que le Journal d'origine. */
export function eraseHere(s: WorkspaceSession, projectId: string, movedAside = false): void {
  s.service<TrashPort>(TRASH_PORT, missing).eraseCopy(projectId, newId(), movedAside);
  s.db.run("DELETE FROM team_scopes WHERE json_extract(descriptor, '$.id') = ?", projectId);
  s.notify({ entityKind: 'project', entityId: projectId, projectId: null, action: 'purged' });
}

export const removeNotedFiles = (s: WorkspaceSession): void => s.service<TrashPort>(TRASH_PORT, missing).removeNotedFiles();
