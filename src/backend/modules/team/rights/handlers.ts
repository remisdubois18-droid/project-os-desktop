/** Profils, partage d'un projet et accès : lot « droits » (D-535). */
import type { TeamApi } from '../../../../core/contracts/api/team';
import type { Handlers, ModuleContext } from '../../types';
import { dropProjectCopy } from './departure';
import { TeamRightsService } from './service';
import { takeTeamCopy } from './take-copy';

type RightsMethod = 'team.saveProfile' | 'team.removeProfile' | 'team.project' | 'team.shareProject' | 'team.unshareProject' | 'team.takeTeamCopy' | 'team.dropProjectCopy' | 'team.setAccess' | 'team.setMemberAccess';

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
    'team.takeTeamCopy': (p) => takeTeamCopy(ctx.requireSession(), ctx.app.modules, p.projectId),
    'team.dropProjectCopy': (p) => {
      dropProjectCopy(ctx.requireSession(), p.projectId);
      return ctx.app.call('team.overview');
    },
    'team.setAccess': (p) => rights().setAccess(p),
    'team.setMemberAccess': (p) => {
      rights().changeAccess(p.memberId, p.access);
      return ctx.app.call('team.overview');
    },
  };
}
