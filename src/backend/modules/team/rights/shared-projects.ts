/** Les projets partagés que voit la personne de cet ordinateur, et où en est la copie d'ici (D-548). */
import type { TeamSharedProjectView } from '../../../../core/contracts/api/team';
import { teamScopeKey, type TeamAccess } from '../../../../core/contracts/team';
import type { TeamState } from '../../../../core/team/acts';
import type { WorkspaceSession } from '../../../workspace/session';
import { teamChangesOf } from '../changes/service';
import { isTeamAdmin, managedScope, namesOwners } from './gate';

export interface SharedProject {
  view: TeamSharedProjectView;
  access: ReadonlyMap<string, TeamAccess>;
}

const byName = (a: string, b: string): number => a.localeCompare(b, 'fr');

export function sharedProjects(s: WorkspaceSession, state: TeamState, memberId: string): SharedProject[] {
  const me = { state, memberId };
  const { register } = teamChangesOf(s);
  const members = state.listMembers().filter((m) => !m.removed);
  // Ses ordinateurs se sont retirés l'un l'autre : la personne n'est pas partie pour autant, un administrateur va les départager.
  const present = new Set([...state.listDevices().filter((d) => !d.removed).map((d) => d.device.memberId), ...state.listConflicts().map((c) => c.memberId)]);
  const rows = new Map(s.db.all<{ id: string; name: string; deleted_at: string | null }>('SELECT id, name, deleted_at FROM projects').map((p) => [p.id, p]));
  return [...new Set(state.listProjects().map((p) => p.id))]
    .flatMap((id): SharedProject[] => {
      const scope = managedScope(s, me, id);
      if (!scope) return [];
      const key = teamScopeKey(scope);
      const access = new Map(members.map((m) => [m.id, state.accessOf(scope, m.id)]));
      const open = access.get(memberId)?.kind !== 'none';
      if (!open && !isTeamAdmin(me)) return [];
      const row = rows.get(id);
      // Effacé pour de bon : plus rien à montrer. Le partage n'est pas arrêté tout seul, un ordinateur absent ne recevrait jamais l'effacement.
      if (!row && s.db.get('SELECT 1 AS x FROM team_purged WHERE id = ? AND scope = ?', id, key)) return [];
      const notice = row && !register.isOpen(key) ? 'copy' : row?.deleted_at ? 'trashed' : open ? undefined : 'closed';
      const inside = members.filter((m) => access.get(m.id)?.kind !== 'none');
      const owners = inside.filter((m) => access.get(m.id)?.kind === 'owner' && present.has(m.id));
      return [
        {
          access,
          view: {
            id,
            name: row?.name ?? (open ? 'Projet pas encore reçu' : 'Projet qui ne vous est pas ouvert'),
            here: row !== undefined && !row.deleted_at,
            ...(notice && { notice }),
            ownerNames: owners.map((m) => m.name).sort(byName),
            ownerIds: owners.map((m) => m.id),
            canNameOwners: namesOwners(me, scope),
            memberCount: inside.length,
          },
        },
      ];
    })
    .sort((a, b) => byName(a.view.name, b.view.name));
}
