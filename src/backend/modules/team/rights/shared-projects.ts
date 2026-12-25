/** Les projets partagés que voit la personne de cet ordinateur, et où en est la copie d'ici (D-548). */
import type { TeamSharedProjectView } from '../../../../core/contracts/api/team';
import { teamScopeKey, type TeamAccess, type TeamAct, type TeamProjectScope } from '../../../../core/contracts/team';
import type { TeamActOp, TeamState } from '../../../../core/team/acts';
import type { WorkspaceSession } from '../../../workspace/session';
import { teamChangesOf } from '../changes/service';
import { instantOf } from '../members/membership';
import { isTeamAdmin, managedScope, namesOwners, presentMembers } from './gate';
import { holdersOf, waitsForKey } from './holders';

export interface SharedProject {
  view: TeamSharedProjectView;
  access: ReadonlyMap<string, TeamAccess>;
}

const byName = (a: string, b: string): number => a.localeCompare(b, 'fr');

/** Un projet jamais reçu n'a pas de nom ici, le partage n'en dit rien : qui l'a partagé, et quand, le distingue des autres. */
export function unnamed(s: WorkspaceSession, state: TeamState, scope: TeamProjectScope): string {
  const sharer = state.listDevices().find((d) => d.device.id === scope.by)?.device.memberId;
  const who = state.listMembers().find((m) => m.id === sharer)?.name;
  const key = teamScopeKey(scope);
  const isShare = (act: TeamAct): boolean => act.kind === 'project-share' && teamScopeKey(act.project) === key;
  const lot = s.db
    .all<{ acts: string; stamp: string }>("SELECT acts, stamp FROM team_ops WHERE scope = 'team' AND state <> 'waiting' AND instr(acts, 'project-share') > 0 AND instr(acts, ?) > 0 ORDER BY stamp DESC", scope.id)
    .find((op) => (JSON.parse(op.acts) as TeamAct[]).some(isShare));
  const at = lot ? new Date(instantOf(lot.stamp)) : null;
  const when = at ? ` le ${at.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })} à ${at.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : '';
  return `Projet partagé${who ? ` par ${who}` : ''}${when}`;
}

/** Effacé pour de bon ici : plus rien à montrer. Le partage n'est pas arrêté tout seul, un ordinateur absent ne recevrait jamais l'effacement. */
export const isErased = (s: WorkspaceSession, scope: TeamProjectScope): boolean =>
  s.db.get('SELECT 1 AS x FROM team_purged WHERE id = ?1 AND scope = ?2 AND NOT EXISTS (SELECT 1 FROM projects WHERE id = ?1)', scope.id, teamScopeKey(scope)) !== undefined;

export function sharedProjects(s: WorkspaceSession, state: TeamState, ops: readonly TeamActOp[], memberId: string): SharedProject[] {
  const me = { state, memberId };
  const { register } = teamChangesOf(s);
  const members = state.listMembers().filter((m) => !m.removed);
  const present = presentMembers(state);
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
      if (isErased(s, scope)) return [];
      const notice = row && !register.isOpen(key) ? 'copy' : row?.deleted_at ? 'trashed' : open ? undefined : 'closed';
      const inside = members.filter((m) => access.get(m.id)?.kind !== 'none');
      const owners = inside.filter((m) => access.get(m.id)?.kind === 'owner' && present.has(m.id));
      return [
        {
          access,
          view: {
            id,
            name: row?.name ?? unnamed(s, state, scope),
            here: row !== undefined && !row.deleted_at,
            ...(notice && { notice }),
            ownerNames: owners.map((m) => m.name).sort(byName),
            ownerIds: owners.map((m) => m.id),
            holderIds: holdersOf(state, ops, scope),
            ...(waitsForKey(state, scope) && { held: true as const }),
            canManage: isTeamAdmin(me) || access.get(memberId)?.kind === 'owner',
            canNameOwners: namesOwners(me, scope),
            access: [...access].map(([id, a]) => ({ memberId: id, access: a })),
            memberCount: inside.length,
          },
        },
      ];
    })
    .sort((a, b) => byName(a.view.name, b.view.name));
}
