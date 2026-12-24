/** Projets de l'équipe déjà ici avant elle, reçus autrement : les deux copies ne se mélangent pas (`TeamChanges.follow`, D-619). */
import { teamScopeKey } from '../../../../core/contracts/team';
import type { WorkspaceSession } from '../../../workspace/session';
import { teamChangesOf } from '../changes/service';
import { teamHere } from './port';

export interface Double {
  projectId: string;
  scope: string;
  /** Ordinateur qui l'a partagé. */
  by: string;
  sharer: string | null;
}

export function doublesOf(s: WorkspaceSession): Double[] {
  const here = teamHere(s);
  if (!here) return [];
  const { register } = teamChangesOf(s);
  const devices = here.state.listDevices();
  const sharerOf = (by: string): string | undefined => devices.find((d) => d.device.id === by)?.device.memberId;
  const followed = new Set(register.scopes().map((x) => x.project));
  return here.state.listProjects().flatMap((scope) => {
    if (followed.has(scope.id) || !here.state.readersOf(scope).some((d) => d.id === here.deviceId)) return [];
    if (!s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', scope.id)) return [];
    // Partagé de nouveau par la même personne : la copie d'ici en vient, et se reprend.
    const last = register.lastScopeOf(scope.id);
    if (last?.kind === 'project' && sharerOf(last.by) === sharerOf(scope.by)) return [];
    return [{ projectId: scope.id, scope: teamScopeKey(scope), by: scope.by, sharer: here.state.listMembers().find((m) => m.id === sharerOf(scope.by))?.name ?? null }];
  });
}
