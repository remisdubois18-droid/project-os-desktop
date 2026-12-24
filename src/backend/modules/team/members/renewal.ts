/**
 * Base restaurée ou copiée (D-533). Le coffre garde l'identité, la base garde le compteur : une base plus ancienne redonnerait un numéro déjà employé,
 * et les autres postes écarteraient l'ordinateur pour double. Avant tout envoi, on compare donc ce que le transport annonce de cet ordinateur à ce
 * que la base sait. En retard, ou différent : l'ordinateur reprend ses propres lots, puis une identité neuve, inscrite par l'ancienne.
 *
 * L'ancienne n'est pas retirée d'office : une seconde copie de l'Espace de travail peut encore s'en servir sur ce même ordinateur.
 */
import { PosError } from '../../../../core/contracts/errors';
import { teamScopeKey, type TeamHead, type TeamTransport } from '../../../../core/contracts/team';
import type { SecretStore } from '../../../app/secrets';
import type { WorkspaceSession } from '../../../workspace/session';
import { deviceCard, isSignedBy, readEnvelope } from '../keys/envelope';
import { drawIdentity, readIdentity, type DeviceIdentity } from '../keys/identity';
import type { Entrance } from './entrance';
import type { Membership } from './membership';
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
    const late = heads.filter((h) => log.ownDigest(h.scope, h.seq) !== h.sha256);
    if (late.length === 0 && self.next_device_id === null) return false;
    for (const head of late) await this.requireOwn(head, found.identity, transport, signal);
    if (late.length > 0) await log.recover(heads, transport, signal);
    // Entre-temps retiré de l'équipe : l'ancienne identité n'a plus rien à inscrire.
    if (this.team.standing() !== 'in') return false;

    const next = this.nextIdentity(found.identity);
    await quietTx(this.s, () => {
      this.s.db.run('UPDATE team_self SET next_device_id = ? WHERE id = 1', next.deviceId);
      const known = this.team.state()!.listDevices().some((d) => d.device.id === next.deviceId);
      if (!known) this.team.commit('team.renewDevice', [{ kind: 'device-add', device: deviceCard(next, self.member_id, self.device_label) }]);
    });
    // L'identité neuve ne sert qu'une fois inscrite chez tous : un arrêt ici reprend au passage suivant, avec la même.
    await log.send(transport, signal);
    await quietTx(this.s, () => {
      this.s.db.run('UPDATE team_self SET device_id = ?, next_device_id = NULL WHERE id = 1 AND device_id = ?', next.deviceId, self.device_id);
      this.entrance.dropAll();
      log.begin({ teamId: self.team_id, deviceId: next.deviceId });
      this.entrance.tell('device_renew', { name: self.name, device: self.device_label });
    });
    return true;
  }

  private nextIdentity(old: DeviceIdentity): DeviceIdentity {
    const id = this.team.self()!.next_device_id;
    const kept = id === null ? null : readIdentity(this.secrets, old.teamId, id);
    return kept?.state === 'ready' ? kept.identity : drawIdentity(this.secrets, old.teamId);
  }

  /** Le transport ne fait pas foi : sans un lot vraiment signé par cet ordinateur, on ne change rien. */
  private async requireOwn(head: TeamHead, identity: DeviceIdentity, transport: TeamTransport, signal: AbortSignal): Promise<void> {
    const [bytes] = await transport.read({ scope: head.scope, deviceId: head.deviceId, from: head.seq, to: head.seq }, signal);
    const read = bytes && readEnvelope(bytes);
    const h = read?.envelope.header;
    if (!read || !h || read.sha256 !== head.sha256 || h.teamId !== identity.teamId || h.deviceId !== identity.deviceId || h.seq !== head.seq || teamScopeKey(h.scope) !== head.scope || !isSignedBy(read.seal, identity.signing.publicKey)) {
      throw new PosError('CONFLICT', 'Le dossier de l’équipe annonce des envois que cet ordinateur n’a pas faits. Rien n’a été envoyé. Prévenez un administrateur de l’équipe.', { reason: 'teamForeignLots' });
    }
  }
}
