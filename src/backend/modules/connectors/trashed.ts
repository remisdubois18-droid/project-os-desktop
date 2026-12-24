/**
 * Liaisons d'un projet supprimé (A5, UC-37) : hors des listes et sans envoi, elles reviennent avec lui. Elles tiennent encore leur
 * fichier ou leur agenda : un contrôle de doublon lit donc la table entière, et son refus nomme ce projet, seul moyen de les libérer.
 */
import { PosError } from '../../../core/contracts/errors';
import { isProjectTrashed } from '../../../core/domain/project-trash';
import type { WorkspaceSession } from '../../workspace/session';

/** Condition des listes sur une table de liaisons (colonne `project_id`). */
export const LIVE_PROJECT = 'project_id IN (SELECT id FROM projects WHERE deleted_at IS NULL)';

/** Un projet clôturé peut encore envoyer (compte rendu, bilan) ; un projet supprimé, non. */
export function assertCanSend(s: WorkspaceSession, projectId: string): void {
  if (isProjectTrashed(s.projects.get(projectId))) throw new PosError('FORBIDDEN', 'Ce projet est supprimé : restaurez-le avant d’envoyer. Rien n’a été envoyé.');
}

/** « du projet supprimé « X », à restaurer pour la retirer », à la suite du nom d'une liaison qui n'est plus dans les listes ; sinon ''. */
export function ofTrashedProject(s: WorkspaceSession, projectId: string): string {
  const project = s.projects.get(projectId);
  return isProjectTrashed(project) ? ` du projet supprimé « ${project.name} » (restaurez ce projet pour la retirer)` : '';
}
