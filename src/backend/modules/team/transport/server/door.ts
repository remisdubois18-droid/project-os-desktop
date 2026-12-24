/** Ce que le petit serveur a besoin de savoir de l'équipe (D-541), lu dans la base et le coffre de cet ordinateur. */
import type { TeamSeen } from '../../../../../core/contracts/team';
import type { WorkspaceSession } from '../../../../workspace/session';
import type { ModuleContext } from '../../../types';
import { readIdentity } from '../../keys/identity';
import { teamMembersOf } from '../../members/service';
import type { ServerDoor } from './transport';

export interface TeamDoor extends ServerDoor {
  /** Clé publique d'un ordinateur de l'équipe, même retiré ; `null` : inconnu ici. */
  signKeyOf(deviceId: string): string | null;
  isAdmin(): boolean;
  /** Cet ordinateur sait qu'il est sorti de l'équipe. */
  isOut(): boolean;
  /** Une demande d'entrée d'ici, ou une invitation faite ici, attend une réponse : elle arrive par un contenu, qu'aucune fiche n'annonce. */
  isEntering(): boolean;
}

export function teamDoor(session: WorkspaceSession, ctx: ModuleContext, who: { teamId: string; deviceId: string } | null): TeamDoor {
  const { membership, entrance } = teamMembersOf(session, ctx);
  /** Une opération de l'écran en cours peut encore être annulée : ce qu'elle montre de l'équipe ne sort pas d'ici. */
  const self = () => {
    if (who === null || session.isClosed || session.inBatch) return null;
    const found = membership.self();
    return found?.team_id === who.teamId && (membership.sheetInUse() ?? found.device_id) === who.deviceId ? found : null;
  };
  const state = () => (self() !== null && membership.standing() === 'in' ? membership.state() : null);
  return {
    identity: () => {
      const found = who === null ? null : readIdentity(ctx.secrets, who.teamId, who.deviceId);
      return found?.state === 'ready' ? found.identity : null;
    },
    offer: () => (self()?.status === 'joining' ? entrance.offerName() : null),
    access: () => {
      const team = state();
      if (team === null) return null;
      const admins = new Set(team.listMembers().filter((m) => m.admin && !m.removed).map((m) => m.id));
      const seen: TeamSeen = {};
      for (const { deviceId, seq } of membership.ops()) seen[deviceId] = Math.max(seq, seen[deviceId] ?? 0);
      const listed = (removed: boolean) => team.listDevices().filter((d) => d.removed === removed).map(({ device: { id, memberId, signKey } }) => ({ id, memberId, signKey, admin: !removed && admins.has(memberId) }));
      return { memberId: self()!.member_id, seen, devices: listed(false), out: listed(true) };
    },
    isEntering: () => self() !== null && (entrance.offerName() !== null || entrance.invitations().length > 0),
    signKeyOf: (deviceId) => state()?.listDevices().find((d) => d.device.id === deviceId)?.device.signKey ?? (self() === null ? null : entrance.inviterKeyOf(deviceId)),
    isOut: () => self() !== null && membership.standing() === 'out',
    isAdmin: () => {
      const team = state();
      return team !== null && team.listMembers().some((m) => m.id === self()!.member_id && m.admin && !m.removed);
    },
  };
}
