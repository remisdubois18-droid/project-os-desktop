/** Membres, invitations et ordinateurs de l'équipe : lot « membres et clés » (D-533). */
import type { TeamApi, TeamOverview } from '../../../../core/contracts/api/team';
import type { Handlers, ModuleContext } from '../../types';
import { placeText, readable } from '../transport/places';
import { changeMember, createTeam, overviewOf, rename, teamMembersOf } from './service';

type MembersMethod =
  | 'team.overview' | 'team.create' | 'team.invite' | 'team.cancelInvitation' | 'team.join' | 'team.cancelJoin'
  | 'team.answerRequest' | 'team.setAdmin' | 'team.removeMember' | 'team.removeDevice' | 'team.rename';

/** Une demande d'entrée lit le dossier de l'équipe : au-delà, il ne répond pas. */
const JOIN_MS = 60_000;

export function createMembersHandlers(ctx: ModuleContext): Partial<Handlers<MembersMethod & keyof TeamApi>> {
  const entrance = () => teamMembersOf(ctx.requireSession(), ctx).entrance;
  const after = (_done: void): TeamOverview => overviewOf(ctx.requireSession(), ctx);
  return {
    'team.overview': () => overviewOf(ctx.requireSession(), ctx),
    'team.create': async (p) => after(await createTeam(ctx.requireSession(), ctx, { ...p, folderPath: placeText(p) })),
    'team.invite': (p) => entrance().invite(p.who),
    'team.cancelInvitation': (p) => after(entrance().cancel(p.invitationId)),
    'team.join': async (p) => after(await readable(() => entrance().join({ ...p, folderPath: placeText(p) }, AbortSignal.timeout(JOIN_MS)))),
    'team.cancelJoin': () => after(entrance().cancelJoin()),
    'team.answerRequest': (p) => after(entrance().answer(p.requestId, p.accept)),
    'team.setAdmin': (p) => after(changeMember(ctx.requireSession(), ctx, { kind: 'admin', ...p })),
    'team.removeMember': (p) => after(changeMember(ctx.requireSession(), ctx, { kind: 'remove', ...p })),
    'team.removeDevice': (p) => after(changeMember(ctx.requireSession(), ctx, { kind: 'removeDevice', ...p })),
    'team.rename': (p) => after(rename(ctx.requireSession(), ctx, p.target, p.name)),
  };
}
