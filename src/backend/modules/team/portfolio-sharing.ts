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
  const here = teamHere(session);
  if (!here) return null;
  const { db } = session;
  /** Lignes que l'équipe a retenues, et l'ordinateur qui les a créées. */
  const known = (scope: string, table: string): Map<string, string> =>
    new Map(
      db
        .all<{ key: string; by: string }>(
          `SELECT r.key, r.device_id AS by FROM team_rows r JOIN team_ops o ON o.scope = r.scope AND o.device_id = r.device_id AND o.seq = r.seq
           WHERE r.scope = ? AND r.tbl = ? AND r.kind = 'insert' AND o.state = 'accepted' ORDER BY o.stamp DESC`,
          scope,
          table,
        )
        .map((r) => [String((JSON.parse(r.key) as unknown[])[0]), r.by]),
    );
  const criteria = known(teamScopeKey({ kind: 'team' }), 'portfolio_criteria');
  const mine = new Set(here.state.listDevices().flatMap(({ device }) => (device.memberId === here.memberId ? [device.id] : [])));
  const projects = new Set(db.all<{ id: string }>('SELECT of_project AS id FROM team_scopes WHERE of_project IS NOT NULL AND closed_at IS NULL').map((r) => r.id));
  let requests: ReadonlyMap<string, string> | null = null;
  return {
    ids: new Set(criteria.keys()),
    fromOthers: new Set([...criteria].flatMap(([id, by]) => (mine.has(by) ? [] : [id]))),
    isShared: (kind, id) => (kind === 'project' ? projects.has(id) : (requests ??= known(teamScopeKey({ kind: 'admins' }), 'portfolio_requests')).has(id)),
  };
}
