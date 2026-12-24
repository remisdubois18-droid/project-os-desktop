/** Ce que cet ordinateur partage du portefeuille avec les administrateurs de l'équipe (D-543). */
import type { PortfolioSharing } from '../../../core/contracts/api/portfolio-demand';
import { teamScopeKey } from '../../../core/contracts/team';
import type { TeamCriteria } from '../../../core/portfolio/sharing';
import type { WorkspaceSession } from '../../workspace/session';
import { teamHere } from './rights/port';

export function portfolioSharing(session: WorkspaceSession): PortfolioSharing {
  const here = teamHere(session);
  const me = here?.state.listMembers().find((m) => m.id === here.memberId);
  if (!here || !me) return 'none';
  if (!me.admin || me.removed) return session.db.get('SELECT 1 AS x FROM team_scopes WHERE scope = ?', teamScopeKey({ kind: 'admins' })) ? 'stopped' : 'none';
  // Un ordinateur retiré n'échange plus rien, et l'équipe le dit déjà ; son membre, lui, est toujours administrateur.
  return here.state.listDevices().some(({ device, removed }) => device.id === here.deviceId && !removed) ? 'admins' : 'none';
}

/** Les critères de l'équipe, et ce qu'elle partage ici ; une demande partagée le reste chez qui n'administre plus l'équipe. */
export function teamCriteria(session: WorkspaceSession): TeamCriteria | null {
  if (!teamHere(session)) return null;
  const known = (scope: string, table: string): Set<string> =>
    new Set(session.db.all<{ key: string }>('SELECT DISTINCT key FROM team_rows WHERE scope = ? AND tbl = ?', scope, table).map((r) => String((JSON.parse(r.key) as unknown[])[0])));
  const projects = new Set(session.db.all<{ id: string }>('SELECT of_project AS id FROM team_scopes WHERE of_project IS NOT NULL AND closed_at IS NULL').map((r) => r.id));
  let requests: Set<string> | null = null;
  return {
    ids: known(teamScopeKey({ kind: 'team' }), 'portfolio_criteria'),
    isShared: (kind, id) => (kind === 'project' ? projects.has(id) : (requests ??= known(teamScopeKey({ kind: 'admins' }), 'portfolio_requests')).has(id)),
  };
}
