/** Profils, partage d'un projet et accès : lot « droits » (D-535). */
import type { TeamApi } from '../../../../core/contracts/api/team';
import type { Handlers, ModuleContext } from '../../types';
import { TeamRightsService } from './service';

type RightsMethod = 'team.saveProfile' | 'team.removeProfile' | 'team.project' | 'team.shareProject' | 'team.unshareProject' | 'team.setAccess' | 'team.setMemberAccess';

export function createRightsHandlers(ctx: ModuleContext): Handlers<RightsMethod & keyof TeamApi> {
  const rights = () => ctx.requireSession().service('team.rights', (s) => new TeamRightsService(s));
  return {
    'team.saveProfile': (p) => {
      rights().saveProfile(p);
      return ctx.app.call('team.overview');
    },
    'team.removeProfile': (p) => {
      rights().removeProfile(p);
      return ctx.app.call('team.overview');
    },
    'team.project': (p) => rights().project(p.projectId),
    'team.shareProject': (p) => rights().shareProject(p),
    'team.unshareProject': (p) => rights().unshareProject(p),
    'team.setAccess': (p) => rights().setAccess(p),
    'team.setMemberAccess': (p) => {
      rights().changeAccess(p.memberId, p.access);
      return ctx.app.call('team.overview');
    },
  };
}
