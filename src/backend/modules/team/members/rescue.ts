/**
 * Revenir dans l'équipe avec sa feuille de secours (D-547). L'ordinateur neuf prend ses propres clés, et n'est encore personne pour l'équipe : il en lit les
 * lots au nom de la feuille, qui en est un ordinateur. Tout lu, la personne dit lesquels des siens sont perdus ; la feuille signe alors son seul lot, qui le
 * fait entrer à leur place et la retire elle-même. La suite est celle de tout ordinateur admis.
 *
 * Chaque étape se note dans la base avant de se faire (`Membership.rescueMark`) : un arrêt au milieu reprend au même point, avec le même lot. En signer un
 * second passerait pour un double, et laisserait tout le monde dehors.
 */
import type { TeamRescueView } from '../../../../core/contracts/api/team';
import { PosError } from '../../../../core/contracts/errors';
import { TeamTransportError, type TeamTransport } from '../../../../core/contracts/team';
import type { SecretStore } from '../../../app/secrets';
import type { WorkspaceSession } from '../../../workspace/session';
import { readSheetWords } from '../../../workspace/recovery-key';
import { awayFromQueue } from '../../../shared/call-place';
import { readEnvelope } from '../keys/envelope';
import { drawIdentity, forgetIdentity, keepIdentity } from '../keys/identity';
import { ServerTransport } from '../transport/server/transport';
import type { Entrance } from './entrance';
import { placeSchema, type Membership, type RescueMark } from './membership';
import { lastSeenAt, teamPort } from './ports';
import { forgetOnceKept, quietTx } from './quiet';
import { openSheet, sheetRef, sheetSecret, type SheetContent } from './sheet-content';

/** Ce que la boucle d'échange sait de la lecture en cours. */
export interface RescuePass {
  /** Ordinateurs dont un envoi à l'équipe n'a pas pu être lu ou jugé. */
  unread: readonly string[];
  /** Range ce lot comme s'il venait d'être lu. */
  take(deviceId: string, bytes: Uint8Array): Promise<void>;
}

const NOT_NOW = 'Ce retour avec une feuille de secours n’attend plus de réponse.';

export class Rescue {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly secrets: SecretStore,
    private readonly team: Membership,
    private readonly entrance: Entrance,
  ) {}

  /** Commence avec les mots de la feuille. Son contenu doit se lire maintenant : lui seul dit de quelle équipe il s'agit. */
  async begin({ words, deviceLabel, folderPath }: { words: string; deviceLabel: string; folderPath: string }, signal: AbortSignal): Promise<void> {
    const secret = sheetSecret(readSheetWords(words));
    this.entrance.requireFree();
    const places = teamPort(this.s, 'places');
    let content: SheetContent | null = null;
    await awayFromQueue(async () => (await places.open(folderPath, 'team', { teamId: null, deviceId: null })).getBlob(sheetRef(secret.deviceId), signal, (bytes) => (content = openSheet(secret, bytes)) !== null));
    if (content === null) {
      throw new PosError('NOT_FOUND', 'Aucune équipe ne connaît cette feuille à cet endroit. Vérifiez le dossier ou l’adresse du serveur. Une feuille déjà utilisée ou annulée ne sert plus.', { reason: 'teamNoSheet' });
    }
    const { teamId, teamName, root, memberId, memberName, printedAt, keys } = content as SheetContent;
    keepIdentity(this.secrets, { teamId, deviceId: secret.deviceId, signing: secret.signing, exchange: secret.exchange });
    const gone = this.entrance.goneDevice();
    let own: string | null = null;
    try {
      const { deviceId } = drawIdentity(this.secrets, teamId);
      own = deviceId;
      await awayFromQueue(() => places.open(folderPath, 'team', { teamId, deviceId: secret.deviceId }));
      this.s.tx(() => {
        this.entrance.requireFree();
        const before = placeSchema.nullable().parse(this.s.db.get('SELECT team_id, name, root, member_id, device_id, next_device_id, device_label, since, welcome FROM team_self') ?? null);
        const mark: RescueMark = { deviceId: secret.deviceId, memberName, printedAt, read: false, gaps: [], lost: null, accepted: [], lot: null, done: false, before };
        this.entrance.leaveBehind();
        this.s.db.run(
          `INSERT INTO team_self (id, status, team_id, name, root, member_id, device_id, device_label, since, welcome, rescue) VALUES (1, 'active', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          teamId, teamName, root, memberId, deviceId, deviceLabel, this.s.clockNow(), JSON.stringify(keys), JSON.stringify(mark),
        );
        this.entrance.begin({ teamId, deviceId });
        places.adopt(folderPath);
        this.entrance.tell('sheet_use', { name: teamName });
      });
    } catch (e) {
      for (const id of [secret.deviceId, own]) if (id !== null) forgetIdentity(this.secrets, id);
      throw e;
    }
    if (gone !== null) forgetOnceKept(this.s, this.secrets, gone);
    places.soon();
  }

  /** Ordinateurs perdus, dits par la personne. `anyway` : elle a lu ce qui manque, et continue sans l'attendre. */
  choose({ lost, anyway }: { lost: readonly string[]; anyway: boolean }): void {
    this.s.tx(() => {
      const mark = this.team.rescueMark();
      if (!mark || mark.done || mark.lot !== null || !mark.read || this.team.sheetState(mark.deviceId) !== 'ready') throw new PosError('CONFLICT', NOT_NOW, { reason: 'teamSheet' });
      const theirs = new Set(this.computers().map((d) => d.id));
      if (lost.some((id) => !theirs.has(id))) throw new PosError('NOT_FOUND', 'Cet ordinateur n’est plus dans l’équipe.');
      this.write({ ...mark, lost: [...new Set(lost)], accepted: anyway ? mark.gaps : [] });
      if (this.isCovered(this.team.rescueMark()!)) return;
      throw new PosError('CONFLICT', 'Des envois de l’équipe manquent encore. Attendez-les, ou choisissez de continuer sans eux.', { reason: 'teamGaps' });
    });
    teamPort(this.s, 'places').soon();
  }
  private isCovered(mark: RescueMark): boolean {
    return mark.gaps.every((id) => mark.accepted.includes(id) || mark.lost?.includes(id));
  }
  private write(mark: RescueMark): void {
    this.s.db.run('UPDATE team_self SET rescue = ? WHERE id = 1', JSON.stringify(mark));
  }
  /** Change la marque telle qu'elle est maintenant : la personne a pu répondre, ou renoncer, pendant la lecture. */
  private keep(sheet: string, change: (mark: RescueMark) => RescueMark): Promise<void> {
    return quietTx(this.s, () => {
      const mark = this.team.rescueMark();
      if (mark?.deviceId !== sheet || mark.done) return;
      const next = change(mark);
      if (JSON.stringify(next) === JSON.stringify(mark)) return;
      this.write(next);
      this.s.notify({ entityKind: 'team', entityId: this.team.self()!.team_id, projectId: null, action: 'updated' });
    });
  }

  /* ---------------------------------------------------------------- Passage */

  /** Après une lecture. Rend vrai quand la feuille a fini : les échanges reprennent au nom de cet ordinateur. */
  async pass(transport: TeamTransport, signal: AbortSignal, { unread, take }: RescuePass): Promise<boolean> {
    const sheet = this.team.sheetInUse();
    if (sheet === null) return false;
    const gaps = await this.gaps(transport, signal, unread);
    await this.keep(sheet, (mark) => ({ ...mark, read: true, gaps }));
    if (this.team.sheetState(sheet) === 'ready') {
      const lot = await this.sign(sheet);
      if (lot === null) return false;
      try {
        await transport.append('team', 1, [lot], signal);
      } catch (e) {
        // La feuille vient de servir ailleurs : ce lot-là se lira au prochain passage, et l'écran le dira.
        if (e instanceof TeamTransportError && e.reason === 'taken') return teamPort(this.s, 'places').soon(), false;
        throw e;
      }
      await take(sheet, lot);
    }
    const standing = this.team.standing();
    const inside = standing === 'in' || standing === 'out';
    if (transport instanceof ServerTransport) {
      // La feuille doit d'abord dire au serveur qui la remplace : l'ordinateur neuf ne pourrait pas se présenter seul. Déjà écartée, elle n'y peut plus rien.
      if (this.team.sheetState(sheet) !== 'used' || !(await transport.relays(this.team.self()!.device_id, signal))) return false;
    } else if (!inside) return false;
    await this.keep(sheet, (mark) => ({ ...mark, done: true }));
    if (inside) await quietTx(this.s, () => this.entrance.tell('sheet_enter', { name: this.team.self()!.name, device: this.team.self()!.device_label }));
    forgetOnceKept(this.s, this.secrets, sheet);
    return true;
  }

  /** Le lot de la feuille, signé une seule fois et noté avant de partir. `null` : la personne n'a pas encore répondu, ou il manque quelque chose. */
  private async sign(sheet: string): Promise<Buffer | null> {
    let lot: string | null = null;
    await this.keep(sheet, (mark) => {
      lot = mark.lot;
      if (lot !== null || mark.lost === null || !this.isCovered(mark)) return mark;
      const theirs = new Set(this.computers().map((d) => d.id));
      lot = this.team.sheetLot(mark.lost.filter((id) => theirs.has(id))).toString('base64');
      return { ...mark, lot };
    });
    return lot === null ? null : Buffer.from(lot, 'base64');
  }

  /**
   * Ordinateurs encore là qui en savent plus que cette lecture : ils ont reçu un lot que la place n'a pas, ou leur propre envoi ne se lit pas. Un retour signé
   * trop tôt passerait à côté d'un retrait, ou d'une feuille annulée.
   */
  private async gaps(transport: TeamTransport, signal: AbortSignal, unread: readonly string[]): Promise<string[]> {
    const present = new Set((this.team.state()?.listComputers() ?? []).flatMap((d) => (d.removed ? [] : [d.device.id])));
    const heads = teamPort(this.s, 'log').received('team') ?? {};
    const ahead = (await transport.signs(signal)).filter(({ received }) => Object.entries(received.team ?? {}).some(([id, seq]) => seq > (heads[id]?.seq ?? 0))).map((sign) => sign.deviceId);
    return [...new Set([...unread, ...ahead])].filter((id) => present.has(id)).sort();
  }

  /* ---------------------------------------------------------------- Écran */

  /** Ordinateurs que la personne a encore dans l'équipe, hors celui-ci. */
  private computers(): { id: string; label: string }[] {
    const self = this.team.self()!;
    return (this.team.state()?.listComputers() ?? []).filter((d) => !d.removed && d.device.memberId === self.member_id && d.device.id !== self.device_id).map(({ device: { id, label } }) => ({ id, label }));
  }

  /** `null` : pas de retour en cours, ou déjà abouti. */
  view(): TeamRescueView | null {
    const mark = this.team.rescueMark();
    const self = this.team.self();
    if (!mark || !self || (mark.done && this.team.standing() !== 'waiting')) return null;
    const sheet = this.team.sheetState(mark.deviceId);
    const at = { kind: 'rescue' as const, teamName: this.team.state()?.name ?? self.name, memberName: mark.memberName, deviceLabel: self.device_label, printedAt: mark.printedAt };
    if (this.team.standing() !== 'waiting') return { ...at, step: 'finishing', signed: true };
    if (!mark.read && sheet !== 'used' && sheet !== 'out') return { ...at, step: 'reading' };
    if (sheet !== 'ready') return { ...at, step: 'spent', why: this.whySpent(mark, sheet) };
    if (mark.lot !== null || (mark.lost !== null && this.isCovered(mark))) return { ...at, step: 'finishing', signed: mark.lot !== null };
    const members = new Map(this.team.state()!.listMembers().map((m) => [m.id, m.name]));
    const devices = new Map(this.team.state()!.listDevices().map(({ device }) => [device.id, device]));
    return {
      ...at,
      step: 'choose',
      devices: this.computers().map((d) => ({ ...d, lastSeenAt: lastSeenAt(this.s, d.id) })),
      gaps: mark.gaps.map((id) => ({ id, memberName: members.get(devices.get(id)?.memberId ?? '') ?? '', deviceLabel: devices.get(id)?.label ?? '' })),
    };
  }
  private whySpent(mark: RescueMark, sheet: 'unknown' | 'used' | 'out'): Extract<TeamRescueView, { step: 'spent' }>['why'] {
    if (sheet === 'unknown') return 'unknown';
    const state = this.team.state()!;
    if (state.listMembers().find((m) => m.id === this.team.self()!.member_id)?.removed !== false) return 'removed';
    if (sheet === 'out') return 'cancelled';
    if (state.isForkedAt('team', { deviceId: mark.deviceId, seq: 1 })) return 'twice';
    const mine = mark.lot === null ? null : readEnvelope(Buffer.from(mark.lot, 'base64'))?.sha256;
    if (!this.team.ops().some((op) => op.deviceId === mark.deviceId && op.seq === 1 && op.sha256 === mine)) return 'used';
    // Personne ne tranche pour la personne qui a créé l'équipe, ni quand l'ordinateur qui a annulé la feuille est sorti par un autre des siens.
    const isOpen = state.founderId !== this.team.self()!.member_id && state.listConflicts().some((c) => c.deviceIds.includes(mark.deviceId));
    return isOpen ? 'crossed' : 'cancelled';
  }

  /** Y renonce : la place d'avant revient. Pas une fois le lot de la feuille signé : il est peut-être déjà parti. */
  giveUp(): void {
    const mark = this.team.rescueMark();
    if (!mark) return;
    if (!mark.done && mark.lot !== null && this.team.sheetState(mark.deviceId) === 'ready' && this.team.relink() === null) {
      throw new PosError('CONFLICT', 'Votre feuille de secours est en train de servir : ce retour ne s’annule plus. Laissez un échange se faire.', { reason: 'teamSheet' });
    }
    this.entrance.cancelJoin();
    forgetOnceKept(this.s, this.secrets, mark.deviceId);
  }
}
