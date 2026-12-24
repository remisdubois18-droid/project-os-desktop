/** Profils, partage d'un projet et accès : lot « droits » (D-535). */
import type { TeamApi } from '../../../../core/contracts/api/team';
import type { Handlers, ModuleContext } from '../../types';

type RightsMethod = 'team.saveProfile' | 'team.removeProfile' | 'team.project' | 'team.shareProject' | 'team.unshareProject' | 'team.setAccess';

export function createRightsHandlers(_ctx: ModuleContext): Partial<Handlers<RightsMethod & keyof TeamApi>> {
  return {};
}
