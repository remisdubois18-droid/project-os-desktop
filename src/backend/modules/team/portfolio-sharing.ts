/** Ce que cet ordinateur partage du portefeuille avec les administrateurs de l'équipe (D-543). */
import type { PortfolioSharing } from '../../../core/contracts/api/portfolio-demand';
import { teamScopeKey } from '../../../core/contracts/team';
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
