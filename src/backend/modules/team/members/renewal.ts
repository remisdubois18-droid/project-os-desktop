/**
 * Base restaurée ou copiée (D-533). Le coffre garde l'identité, la base garde le compteur : une base plus ancienne redonnerait un numéro déjà employé,
 * et les autres postes écarteraient l'ordinateur pour double. Avant tout envoi, on compare donc ce que le transport annonce de cet ordinateur à ce
 * que la base sait. En retard, ou différent : l'ordinateur reprend ses propres lots, puis une identité neuve, inscrite par l'ancienne.
 *
 * L'ancienne n'est pas retirée d'office : une seconde copie de l'Espace de travail peut encore s'en servir sur ce même ordinateur.
 */
import { PosError } from '../../../../core/contracts/errors';
import { TeamTransportError, teamScopeKey, type TeamHead, type TeamTransport } from '../../../../core/contracts/team';
import type { SecretStore } from '../../../app/secrets';
import type { WorkspaceSession } from '../../../workspace/session';
import { deviceCard, isSignedBy, readEnvelope } from '../keys/envelope';
import { drawIdentity, forgetIdentity, readIdentity, type DeviceIdentity } from '../keys/identity';
import { ServerTransport } from '../transport/server/transport';
import type { Entrance } from './entrance';
import type { Membership, TeamSelf } from './membership';
import { teamPort } from './ports';
import { quietTx } from './quiet';

export class Renewal {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly secrets: SecretStore,
    private readonly team: Membership,
    private readonly entrance: Entrance,
  ) {}

  /** À mener avant tout envoi. Rend vrai si l'ordinateur a pris une identité neuve. */
  async pass(transport: TeamTransport, signal: AbortSignal): Promise<boolean> {
    const self = this.team.self();
    if (self?.status !== 'active') return false;
    const found = this.team.identityState();
    // Coffre verrouillé : rien ne peut être signé, donc rien ne part non plus. Base venue d'ailleurs : il faut un code d'invitation.
    if (found.state !== 'ready') return false;
    const log = teamPort(this.s, 'log');
    const heads = (await transport.heads(signal)).filter((h) => h.deviceId === self.device_id);
    const late: TeamHead[] = [];
    const foreign = new Set<string>();
    for (const head of heads) {
      if (log.ownDigest(head.scope, head.seq) === head.sha256) continue;
      if (await this.isOwn(head, found.identity, transport, signal)) late.push(head);
      // Dans la portée « équipe », rien ne peut plus partir. Dans un projet, la boucle d'échange le dit, et le reste continue.
      else if (head.scope === 'team') throw new PosError('CONFLICT', 'Le dossier de l’équipe annonce des envois que cet ordinateur n’a pas faits. Rien n’a été envoyé. Prévenez un administrateur de l’équipe.', { reason: 'teamForeignLots' });
      else foreign.add(head.scope);
    }
    if (late.length === 0 && self.next_device_id === null) return false;
    // Notée avant la reprise des lots, qui efface le retard : un arrêt entre les deux ferait garder l'ancienne identité.
    const next = await this.nextIdentity(found.identity);
    if (late.length > 0) await log.recover(heads.filter((h) => !foreign.has(h.scope)), transport, signal);
    // Entre-temps retiré de l'équipe : l'ancienne identité n'a plus rien à inscrire.
    if (this.team.standing() !== 'in') return false;

    await quietTx(this.s, () => {
      const devices = this.team.state()!.listDevices();
      // L'identité neuve porte le nom d'aujourd'hui (D-549).
      const label = devices.find((d) => d.device.id === self.device_id)?.label ?? self.device_label;
      if (!devices.some((d) => d.device.id === next.deviceId)) this.team.commit('team.renewDevice', [{ kind: 'device-add', device: deviceCard(next, self.member_id, label) }]);
    });
    // L'identité neuve ne sert qu'une fois inscrite chez tous : un arrêt ici reprend au passage suivant, avec la même.
    // Un geste fait pendant l'envoi porte encore l'ancienne : il part avant le changement, sinon personne ne le recevrait jamais.
    for (let tries = 0; tries < 5; tries += 1) {
      await log.send(transport, signal);
      // Un petit serveur doit connaître la neuve d'abord : l'ancienne peut encore la lui dire, la neuve ne pourrait pas se présenter seule.
      if (transport instanceof ServerTransport && !(await transport.knows(next.deviceId, signal))) return false;
      if (await this.change(self, next)) return true;
    }
    return false;
  }

  /** Faux : un lot de l'ancienne identité attend encore. */
  private change(self: TeamSelf, next: DeviceIdentity): Promise<boolean> {
    return quietTx(this.s, () => {
      const log = teamPort(this.s, 'log');
      if (log.waiting()) return false;
      const label = this.team.state()!.listDevices().find((d) => d.device.id === next.deviceId)?.device.label ?? self.device_label;
      this.s.db.run('UPDATE team_self SET device_id = ?, device_label = ?, next_device_id = NULL WHERE id = 1 AND device_id = ?', next.deviceId, label, self.device_id);
      this.entrance.dropAll();
      log.begin({ teamId: self.team_id, deviceId: next.deviceId });
      this.entrance.tell('device_renew', { name: self.name, device: label });
      return true;
    });
  }

  private async nextIdentity(old: DeviceIdentity): Promise<DeviceIdentity> {
    const id = this.team.self()!.next_device_id;
    const kept = id === null ? null : readIdentity(this.secrets, old.teamId, id);
    if (kept?.state === 'ready') return kept.identity;
    const next = drawIdentity(this.secrets, old.teamId);
    try {
      await quietTx(this.s, () => this.s.db.run('UPDATE team_self SET next_device_id = ? WHERE id = 1 AND device_id = ?', next.deviceId, old.deviceId));
    } catch (e) {
      forgetIdentity(this.secrets, next.deviceId);
      throw e;
    }
    return next;
  }

  /** Le transport ne fait pas foi : sans un lot vraiment signé par cet ordinateur, on ne change rien. */
  private async isOwn(head: TeamHead, identity: DeviceIdentity, transport: TeamTransport, signal: AbortSignal): Promise<boolean> {
    let bytes: Uint8Array | undefined;
    try {
      [bytes] = await transport.read({ scope: head.scope, deviceId: head.deviceId, from: head.seq, to: head.seq }, signal);
    } catch (e) {
      if (!(e instanceof TeamTransportError && e.reason === 'damaged')) throw e;
    }
    const read = bytes && readEnvelope(bytes);
    if (!read) return false;
    const h = read.envelope.header;
    const isThis = read.sha256 === head.sha256 && h.teamId === identity.teamId && h.deviceId === identity.deviceId && h.seq === head.seq && teamScopeKey(h.scope) === head.scope;
    return isThis && isSignedBy(read.seal, identity.signing.publicKey);
  }
}
