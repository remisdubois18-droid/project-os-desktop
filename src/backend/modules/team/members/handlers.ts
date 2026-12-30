/** Membres, invitations et ordinateurs de l'équipe : lot « membres et clés » (D-533). */
import type { TeamApi, TeamOverview } from '../../../../core/contracts/api/team';
import type { Handlers, ModuleContext } from '../../types';
import { placeText, readable } from '../transport/places';
import { changeMember, createTeam, knowReturn, overviewOf, rename, teamMembersOf } from './service';

type MembersMethod =
  | 'team.overview' | 'team.create' | 'team.invite' | 'team.cancelInvitation' | 'team.join' | 'team.cancelJoin' | 'team.close'
  | 'team.sheetPrepare' | 'team.sheetConfirm' | 'team.sheetCancel' | 'team.sheetUse' | 'team.sheetFinish' | 'team.knowReturn' | 'team.answerRequest' | 'team.setAdmin' | 'team.setSuppliersRight' | 'team.removeMember' | 'team.removeDevice' | 'team.rename';

/** Une demande d'entrée lit le dossier de l'équipe : au-delà, il ne répond pas. */
const JOIN_MS = 60_000;

export function createMembersHandlers(ctx: ModuleContext): Partial<Handlers<MembersMethod & keyof TeamApi>> {
  const members = () => teamMembersOf(ctx.requireSession(), ctx);
  const entrance = () => members().entrance;
  const after = (_done: void): TeamOverview => overviewOf(ctx.requireSession(), ctx);
  return {
    'team.overview': () => overviewOf(ctx.requireSession(), ctx),
    'team.create': async (p) => after(await createTeam(ctx.requireSession(), ctx, { ...p, folderPath: placeText(p) })),
    'team.invite': (p) => entrance().invite(p.who),
    'team.cancelInvitation': (p) => after(entrance().cancel(p.invitationId)),
    'team.join': async (p) => after(await readable(() => entrance().join({ ...p, folderPath: placeText(p) }, AbortSignal.timeout(JOIN_MS)))),
    'team.cancelJoin': async () => {
      if (members().rescue.view()) return after(members().rescue.giveUp());
      await entrance().withdraw();
      return after(entrance().cancelJoin());
    },
    'team.close': () => after(entrance().close()),
    'team.sheetPrepare': (p) => members().sheets.prepare(p.password),
    'team.sheetConfirm': async (p) => {
      await members().sheets.requireUnused(members().sheets.cancelledBy('mine'));
      return after(members().sheets.confirm(p.mark));
    },
    'team.sheetCancel': async (p) => {
      await members().sheets.requireUnused(members().sheets.cancelledBy({ sheetId: p.sheetId }));
      return after(members().sheets.cancel(p.sheetId, p.password));
    },
    'team.sheetUse': async (p) => after(await readable(() => members().rescue.begin({ words: p.passphrase, deviceLabel: p.deviceLabel, folderPath: placeText(p) }, AbortSignal.timeout(JOIN_MS)))),
    'team.sheetFinish': (p) => after(members().rescue.choose(p)),
    'team.knowReturn': (p) => after(knowReturn(ctx.requireSession(), ctx, p.deviceId)),
    'team.answerRequest': (p) => after(entrance().answer(p.requestId, p.accept)),
    'team.setAdmin': (p) => after(changeMember(ctx.requireSession(), ctx, { kind: 'admin', ...p })),
    'team.setSuppliersRight': (p) => after(changeMember(ctx.requireSession(), ctx, { kind: 'suppliers', ...p })),
    'team.removeMember': async (p) => {
      const { sheets, membership } = members();
      // Partir annule sa propre feuille ; retirer quelqu'un d'autre ne passe pas par elle.
      if (p.memberId === membership.self()?.member_id) await sheets.requireUnused(sheets.cancelledBy('mine'));
      return after(changeMember(ctx.requireSession(), ctx, { kind: 'remove', ...p }));
    },
    'team.removeDevice': async (p) => {
      const { sheets } = members();
      await sheets.requireUnused(sheets.cancelledBy({ deviceId: p.deviceId }), true);
      return after(changeMember(ctx.requireSession(), ctx, { kind: 'removeDevice', ...p }));
    },
    'team.rename': (p) => after(rename(ctx.requireSession(), ctx, p.target, p.name)),
  };
}
