/** Membres, invitations et ordinateurs de l'équipe : lot « membres et clés » (D-533). */
import type { TeamApi } from '../../../../core/contracts/api/team';
import type { Handlers, ModuleContext } from '../../types';

type MembersMethod =
  | 'team.overview' | 'team.create' | 'team.invite' | 'team.cancelInvitation' | 'team.join' | 'team.cancelJoin'
  | 'team.answerRequest' | 'team.setAdmin' | 'team.removeMember' | 'team.removeDevice';

export function createMembersHandlers(ctx: ModuleContext): Partial<Handlers<MembersMethod & keyof TeamApi>> {
  return {
    'team.overview': () => {
      ctx.requireSession();
      return { kind: 'none' };
    },
  };
}
