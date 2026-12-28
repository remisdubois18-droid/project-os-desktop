/** Rôles que la personne de cet ordinateur ne peut pas changer dans ce projet, parce qu'ils disent qui peut valider (D-772). Vide pour la personne responsable. */
import { strictRoles } from '../../../core/domain/decider-who';
import type { WorkspaceSession } from '../../workspace/session';

export const ownsHere = (s: WorkspaceSession, projectId: string): boolean => s.teamRightsOf?.(s, projectId)?.owner !== false;

export const guardedRoles = (s: WorkspaceSession, projectId: string): ReadonlySet<string> =>
  ownsHere(s, projectId) ? new Set() : strictRoles(s.projects.methodOf(s.projects.get(projectId)));
