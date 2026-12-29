/**
 * Invitations faites sur cet ordinateur, et demande d'entrée faite par lui (D-533). Les gestes de la personne n'écrivent que la base ; `pass`, mené
 * par la boucle d'échange, dépose et relève les contenus. Chaque étape se reprend : un arrêt au milieu ne perd ni le code, ni la réponse.
 *
 * Échange et raisons : `entry-blobs.ts`.
 */
import { z } from 'zod';
import type { TeamInvitationView, TeamOverview, TeamRequestView } from '../../../../core/contracts/api/team';
import { PosError } from '../../../../core/contracts/errors';
import type { TeamAct, TeamTransport } from '../../../../core/contracts/team';
import { newId } from '../../../../core/domain/ids';
import { mixesConfusableScripts } from '../../../../core/domain/workcal-resolve';
import type { TeamActOp, TeamMemberState, TeamState } from '../../../../core/team/acts';
import { memberNameKey } from '../../../../core/team/names';
import type { SecretStore } from '../../../app/secrets';
import type { WorkspaceSession } from '../../../workspace/session';
import { awayFromQueue } from '../../../shared/call-place';
import { deviceCard, isDeviceCard } from '../keys/envelope';
import { drawIdentity, forgetIdentity, readIdentity } from '../keys/identity';
import {
  commitmentOf, digestOf, drawNonce, entryRef, isAnswerOf, isEndOf, isLeaveOf, offerSchema, openEntry, requestSchema, sealEntry, signAnswer, signClosing, wordsOf,
  type EntryAnswer, type EntryContents, type EntryOffer, type EntryRequest, type EntryStep,
} from './entry-blobs';
import { drawInvitationCode, readInvitationCode } from './invitation-code';
import { lineOf } from '../rights/journal';
import { eachApart, isOneDevice } from '../transport/folder/causes';
import { placeSchema, SENIOR_DEVICE, type Membership } from './membership';
import { teamCards, teamPort } from './ports';
import { forgetOnceKept, onceKept, quietTx } from './quiet';

const DAYS = 7;
const DAY_MS = 24 * 60 * 60_000;
/** Une réponse faite juste avant la fin du code reste à prendre : l'ordinateur accepté est déjà inscrit dans l'équipe. */
const ANSWER_DAYS = 30;
/**
 * Le code s'affiche avant que l'invitation ne soit dans le dossier : elle part au passage suivant, et un partage peut la montrer plus tard encore. Celui
 * qui saisit le code aussitôt l'attend, au lieu d'être refusé. Les essais raccourcissent ces durées.
 */
export const OFFER_WAIT = { forMs: 20_000, everyMs: 1_000 };

interface InvitationRow {
  id: string;
  status: 'open' | 'asked' | 'answered' | 'closed';
  code: string;
  member_id: string;
  name: string;
  person_id: string | null;
  admin: 0 | 1;
  is_new: 0 | 1;
  nonce: string;
  offer: string;
  request: string | null;
  answer: string | null;
  placed: EntryStep | null;
  created_at: string;
  asked_at: string | null;
  expires_at: string;
}

/** Demande d'entrée faite par cet ordinateur. `before` : la place qu'il avait, si elle était encore lisible. */
const entrySchema = z.strictObject({ code: z.string(), offer: offerSchema, request: requestSchema, placed: z.boolean(), words: z.string().nullable(), refused: z.string().nullable(), before: placeSchema.nullable() });
type Entry = z.infer<typeof entrySchema>;

/** Tirages déjà dévoilés, et pour quelle demande : dans le coffre, voir `mayReveal`. */
const REVEALED = 'team/revealed';
const revealedSchema = z.array(z.strictObject({ id: z.string(), request: z.string(), until: z.string() }));
function readRevealed(text: string | null): z.infer<typeof revealedSchema> | null {
  if (text === null) return [];
  try {
    return revealedSchema.parse(JSON.parse(text));
  } catch {
    return null;
  }
}

const EXPIRED = 'Ce code d’invitation n’est plus valable. Demandez-en un autre à un administrateur de l’équipe.';
const REFUSED = 'Un administrateur a refusé cette demande. Demandez-lui un nouveau code si c’est une erreur.';
const CANCELLED = 'Cette invitation a été annulée. Demandez un nouveau code à la personne qui vous a invité.';
const TAKEN = 'Un autre ordinateur a déjà utilisé ce code. Prévenez l’administrateur, et demandez-lui un nouveau code.';

/** Le contenu de cette étape qui convient, parmi ceux déposés sous le même nom : un faux ne doit pas masquer le vrai. */
async function readEntry<K extends EntryStep>(transport: TeamTransport, code: string, step: K, fits: (content: EntryContents[K]) => boolean, signal: AbortSignal): Promise<EntryContents[K] | null> {
  let found: EntryContents[K] | null = null;
  await transport.getBlob(entryRef(code, step), signal, (bytes) => {
    const content = openEntry(code, step, bytes);
    if (content === null || !fits(content)) return false;
    found = content;
    return true;
  });
  return found;
}

/** Personne encore dans l'équipe qui a porté ce nom et en a changé (D-549) ; `null` : personne. */
function formerHolder(state: TeamState, name: string, personId: string | null): string | null {
  return state.holdersOf(name, { id: null, personId }).find((m) => !m.removed && memberNameKey(m.name) !== memberNameKey(name))?.name ?? null;
}

export class Entrance {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly secrets: SecretStore,
    private readonly team: Membership,
  ) {}

  /* ---------------------------------------------------------------- Côté équipe */

  invite(who: { kind: 'new'; name: string; personId: string | null; admin: boolean } | { kind: 'member'; memberId: string }): { code: string; invitation: TeamInvitationView } {
    const state = this.team.state();
    const self = this.team.self();
    if (!state || !self || this.team.standing() !== 'in') throw new PosError('CONFLICT', 'Cet ordinateur ne fait pas partie de l’équipe. Rien n’a changé.', { reason: 'teamOut' });
    const members = state.listMembers();
    const me = members.find((m) => m.id === self.member_id);
    if (me?.admin !== true && !(who.kind === 'member' && who.memberId === self.member_id)) throw new PosError('FORBIDDEN', 'Seul un administrateur de l’équipe peut inviter quelqu’un.', { reason: 'teamActs' });
    const member = who.kind === 'member' ? members.find((m) => m.id === who.memberId && !m.removed) : null;
    if (who.kind === 'member' && !member) throw new PosError('NOT_FOUND', 'Cette personne n’est plus dans l’équipe.');
    if (member && member.id !== self.member_id && state.isSenior(member.id, self.member_id)) throw new PosError('FORBIDDEN', SENIOR_DEVICE, { reason: 'teamRank' });
    if (who.kind === 'new' && who.personId !== null && members.some((m) => !m.removed && m.personId === who.personId)) {
      throw new PosError('CONFLICT', 'Cette personne est déjà dans l’équipe. Pour un ordinateur de plus, choisissez « Ajouter un ordinateur… » dans le menu de sa ligne.', { reason: 'teamAlreadyMember' });
    }
    // Une personne renommée garde ses anciens noms (D-549) : un nouveau venu n'en prend pas un, il répondrait à ce qui lui était demandé.
    const former = who.kind === 'new' ? formerHolder(state, who.name, who.personId) : null;
    if (former) throw new PosError('CONFLICT', `${former} a porté ce nom dans l’équipe. Invitez cette personne sous un autre nom.`, { reason: 'teamNameTaken' });
    // Un nom qui mêle des alphabets sosies (latin, cyrillique, grec) imite celui d'un autre membre sans se laisser distinguer à l'œil (EQ-12).
    if (who.kind === 'new' && mixesConfusableScripts(who.name)) throw new PosError('VALIDATION', 'Ce nom mêle plusieurs alphabets qui se ressemblent (latin, cyrillique, grec) : écrivez-le dans un seul.');
    const identity = this.team.identity();
    const code = drawInvitationCode();
    const nonce = drawNonce();
    const createdAt = this.s.clockNow();
    const expiresAt = new Date(Date.parse(createdAt) + DAYS * DAY_MS).toISOString();
    const memberId = member?.id ?? newId();
    const name = member?.name ?? (who as { name: string }).name;
    const offer: EntryOffer = { v: 1, teamId: self.team_id, teamName: state.name, root: self.root, by: deviceCard(identity, self.member_id, self.device_label), byName: me!.name, memberId, memberName: name, expiresAt, commitment: commitmentOf(nonce) };
    const id = newId();
    this.s.tx(() => {
      this.s.db.run(
        `INSERT INTO team_invitations (id, status, code, member_id, name, person_id, admin, is_new, nonce, offer, created_at, expires_at) VALUES (?, 'open', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id, code, memberId, name, who.kind === 'new' ? who.personId : null, who.kind === 'new' && who.admin ? 1 : 0, who.kind === 'new' ? 1 : 0, nonce, JSON.stringify(offer), createdAt, expiresAt,
      );
      this.tell('invite', { name });
    });
    teamPort(this.s, 'places').soon();
    return { code, invitation: this.invitations().find((i) => i.id === id)! };
  }

  /** Invitations sans demande, encore valables. */
  invitations(): TeamInvitationView[] {
    return this.rows('open').map((r) => ({ id: r.id, name: r.name, forMemberId: r.is_new ? null : r.member_id, admin: r.admin === 1, createdAt: r.created_at, expiresAt: r.expires_at }));
  }
  requests(): TeamRequestView[] {
    return this.rows('asked').map((r) => {
      const request = JSON.parse(r.request!) as EntryRequest;
      return { id: r.id, name: r.name, forMemberId: r.is_new ? null : r.member_id, deviceLabel: request.device.label, controlWord: wordsOf(JSON.parse(r.offer) as EntryOffer, request, r.nonce), askedAt: r.asked_at! };
    });
  }
  private rows(status: InvitationRow['status']): InvitationRow[] {
    return this.s.db.all<InvitationRow>('SELECT * FROM team_invitations WHERE status = ? AND expires_at > ? ORDER BY created_at, id', status, this.s.clockNow());
  }

  cancel(id: string): void {
    this.s.tx(() => {
      const row = this.row(id, 'open');
      // Même jamais déposée : un passage peut être en train de la poser. Le suivant la retire.
      this.s.db.run(`UPDATE team_invitations SET status = 'closed' WHERE id = ?`, id);
      this.tell('invitation_cancel', { name: row.name });
    });
    teamPort(this.s, 'places').soon();
  }

  answer(id: string, accept: boolean): void {
    this.s.tx(() => {
      const row = this.row(id, 'asked');
      const offer = JSON.parse(row.offer) as EntryOffer;
      const request = JSON.parse(row.request!) as EntryRequest;
      const { device } = request;
      let keys: EntryAnswer['keys'] = [];
      let signed: TeamActOp | undefined;
      if (accept) {
        if (!row.is_new && this.team.state()?.listMembers().find((m) => m.id === row.member_id)?.removed !== false) {
          throw new PosError('CONFLICT', 'Cette personne n’est plus dans l’équipe : son ordinateur ne peut pas être ajouté. Refusez la demande.', { reason: 'teamMemberGone' });
        }
        // L'invitation a pu partir avant que quelqu'un de ce nom n'en change.
        const former = row.is_new ? formerHolder(this.team.state()!, row.name, row.person_id) : null;
        if (former) throw new PosError('CONFLICT', `${former} a porté ce nom dans l’équipe depuis l’invitation. Refusez la demande, puis invitez cette personne sous un autre nom.`, { reason: 'teamNameTaken' });
        const cards = row.is_new ? teamCards(this.s) : null;
        const card = cards ? cards.cardOf(row.name, row.person_id) : row.person_id;
        // Un homonyme déjà membre garde sa fiche : celui-ci entre sans fiche, et ses temps se saisissent sous un autre nom.
        // De même pour la fiche d'une personne partie trouvée par un ancien nom : sans l'avoir choisie, ce serait signer à sa place (D-549).
        const isTaken = (m: TeamMemberState): boolean => m.personId === card && (!m.removed || (card !== row.person_id && memberNameKey(m.name) !== memberNameKey(row.name)));
        const personId = this.team.state()!.listMembers().some(isTaken) ? null : card;
        const add: TeamAct = { kind: 'member-add', member: { id: row.member_id, name: row.name, personId, admin: row.admin === 1 } };
        const { op } = this.team.commit('team.answerRequest', [...(row.is_new ? [add] : []), { kind: 'device-add', device }]);
        signed = op;
        if (personId !== null) cards?.share(personId);
        keys = op.acts.flatMap((act) => (act.kind === 'key-turn' && act.scope.kind === 'team' ? [{ ...act, for: act.for.filter((w) => w.deviceId === device.id) }] : [])).filter((act) => act.for.length > 0);
      }
      const answer = signAnswer(this.signerOf(offer), offer, { request: digestOf(request), accepted: accept, keys });
      this.s.db.run(`UPDATE team_invitations SET status = 'answered', answer = ? WHERE id = ?`, JSON.stringify(answer), id);
      this.tell(accept ? 'member_accept' : 'member_refuse', { name: row.name, device: device.label }, signed);
    });
    teamPort(this.s, 'places').soon();
  }
  /** L'invité attend la signature de l'ordinateur qui l'a invité. */
  private signerOf(offer: EntryOffer) {
    const identity = this.team.identity();
    if (identity.deviceId !== offer.by.id) throw new PosError('CONFLICT', 'Cette invitation date d’avant une restauration : refaites-en une.', { reason: 'teamInvitationOld' });
    return identity;
  }
  private row(id: string, status: InvitationRow['status']): InvitationRow {
    const row = this.rows(status).find((r) => r.id === id);
    if (!row) throw new PosError('NOT_FOUND', status === 'asked' ? 'Cette demande n’attend plus de réponse.' : 'Cette invitation a déjà servi, ou n’est plus valable.');
    return row;
  }

  /** Invitations d'une identité qui ne sert plus : l'invité devra recevoir un autre code. */
  dropAll(): void {
    this.s.db.run(`UPDATE team_invitations SET status = 'closed' WHERE status <> 'closed'`);
  }

  /* ---------------------------------------------------------------- Côté invité */

  /** Fait une demande d'entrée. L'offre doit se lire maintenant : sans elle, on ne sait pas dans quelle équipe on entre. */
  async join({ code: typed, deviceLabel, folderPath }: { code: string; deviceLabel: string; folderPath: string }, signal: AbortSignal): Promise<void> {
    const code = readInvitationCode(typed);
    this.requireFree();
    const places = teamPort(this.s, 'places');
    // Une offre écrite avec un autre code, ou mal signée, ne cache pas la bonne ; si rien d'autre n'est là, on dit qu'elle est abîmée.
    const seen = { broken: false, ended: false };
    const isOffer = (bytes: Uint8Array): boolean => {
      const found = openEntry(code, 'offer', bytes);
      const good = found !== null && isDeviceCard(found.teamId, found.by);
      seen.broken ||= !good;
      return good;
    };
    const bytes = await awayFromQueue(async () => {
      const transport = await places.open(folderPath, 'team', { teamId: null, deviceId: null });
      for (const until = performance.now() + OFFER_WAIT.forMs; ; ) {
        const isLast = this.s.isClosed || performance.now() + OFFER_WAIT.everyMs > until;
        try {
          const offer = await transport.getBlob(entryRef(code, 'offer'), signal, isOffer);
          if (offer === null) seen.ended = (await readEntry(transport, code, 'end', () => true, signal)) !== null;
          if (offer !== null || seen.ended || seen.broken || isLast) return offer;
        } catch (e) {
          // Tenue un instant par un antivirus, juste après son dépôt : elle se lira à la recherche suivante.
          if (!isOneDevice(e) || isLast) throw e;
        }
        await new Promise((done) => setTimeout(done, OFFER_WAIT.everyMs));
      }
    });
    if (this.s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', 'L’Espace de travail est fermé.');
    const offer = bytes && openEntry(code, 'offer', bytes);
    if (!offer && seen.broken) throw new PosError('VALIDATION', 'Cette invitation est abîmée. Demandez un nouveau code.', { reason: 'teamBadOffer' });
    if (!offer) throw new PosError('NOT_FOUND', seen.ended ? 'Ce code a déjà servi, ou l’invitation a été annulée. Demandez un nouveau code.' : 'Aucune invitation ne correspond à ce code ici. S’il vient d’être fait, attendez une minute et réessayez. Sinon, vérifiez l’endroit choisi, ou demandez un nouveau code : celui-ci a peut-être déjà servi.', { reason: 'teamNoOffer' });
    const now = this.s.clockNow();
    if (offer.expiresAt <= now) throw new PosError('VALIDATION', EXPIRED, { reason: 'teamCodeExpired' });
    const identity = drawIdentity(this.secrets, offer.teamId);
    const gone = this.goneDevice();
    try {
      await awayFromQueue(() => places.open(folderPath, 'team', { teamId: offer.teamId, deviceId: identity.deviceId }));
      const request: EntryRequest = { v: 1, device: deviceCard(identity, offer.memberId, deviceLabel), nonce: drawNonce(), askedAt: now };
      this.s.tx(() => {
        // Relu dans la transaction : une autre fenêtre a pu créer une équipe pendant la lecture du dossier.
        this.requireFree();
        const before = this.s.db.get('SELECT team_id, name, root, member_id, device_id, next_device_id, device_label, since, welcome FROM team_self') ?? null;
        const entry: Entry = { code, offer, request, placed: false, words: null, refused: null, before: placeSchema.nullable().parse(before) };
        this.leaveBehind();
        this.s.db.run(
          `INSERT INTO team_self (id, status, team_id, name, root, member_id, device_id, device_label, since, entry) VALUES (1, 'joining', ?, ?, ?, ?, ?, ?, ?, ?)`,
          offer.teamId, offer.teamName, offer.root, offer.memberId, identity.deviceId, deviceLabel, now, JSON.stringify(entry),
        );
        places.adopt(folderPath);
        this.tell('join_ask', { name: offer.teamName });
      });
    } catch (e) {
      forgetIdentity(this.secrets, identity.deviceId);
      throw e;
    }
    if (gone !== null) forgetOnceKept(this.s, this.secrets, gone);
    places.soon();
  }

  /** Équipe à créer ou à rejoindre : permis sans équipe, après un retrait, ou quand la base vient d'un autre ordinateur. */
  requireFree(): void {
    const standing = this.team.standing();
    if (standing === 'none' || standing === 'out') return;
    if (standing === 'joining' || standing === 'waiting') throw new PosError('CONFLICT', 'Une demande d’entrée est déjà en cours. Renoncez-y d’abord.', { reason: 'teamJoining' });
    const { state } = this.team.identityState();
    if (state !== 'none' && state !== 'damaged') throw new PosError('CONFLICT', 'Cet Espace de travail a déjà une équipe. Quittez-la d’abord, ou créez un autre Espace de travail.', { reason: 'teamAlready' });
  }

  /** Identité d'un ordinateur retiré : une fois une autre équipe demandée ou créée, plus rien ne s'en sert. */
  goneDevice(): string | null {
    return this.team.standing() === 'out' ? this.team.self()!.device_id : null;
  }
  /** Quitte la place d'avant. Les actes reçus restent, comme les lots du registre, jusqu'à l'entrée dans une autre équipe (`begin`). */
  leaveBehind(): void {
    this.s.db.run('DELETE FROM team_self');
    this.s.db.run('DELETE FROM team_invitations');
  }
  /** L'ordinateur écrit désormais dans cette équipe : ce qui restait d'une autre s'en va, ici et au registre. Dans la transaction en cours. */
  begin(at: { teamId: string; deviceId: string }): void {
    this.s.db.run('DELETE FROM team_acts WHERE team_id <> ?', at.teamId);
    teamPort(this.s, 'log').begin(at);
  }

  entry(): Omit<Extract<TeamOverview, { kind: 'joining' }>, 'kind'> | null {
    const entry = this.readEntry();
    if (!entry) return null;
    const { offer, request, words, refused } = entry;
    return { teamName: offer.teamName, memberName: offer.memberName, deviceLabel: request.device.label, waitingFor: { name: offer.byName, deviceLabel: offer.by.label, me: offer.by.memberId === offer.memberId }, controlWord: words, askedAt: request.askedAt, refused };
  }
  /** Nom de l'invitation à laquelle répond la demande en cours : le petit serveur l'exige d'un ordinateur qu'il ne connaît pas (D-541). */
  offerName(): string | null {
    const entry = this.readEntry();
    return entry && entryRef(entry.code, 'offer').name;
  }
  /** Clé de l'ordinateur qui invite : l'invitation la donne avant que son inscription n'arrive. */
  inviterKeyOf(deviceId: string): string | null {
    this.inviter = this.readEntry()?.offer.by ?? this.inviter;
    return this.inviter?.id === deviceId ? this.inviter.signKey : null;
  }
  /** Reste connu juste après l'entrée, quand la demande est effacée et que l'inscription n'est pas encore lue. */
  private inviter: EntryOffer['by'] | null = null;
  private readEntry(): Entry | null {
    const text = this.team.self()?.entry;
    return text ? entrySchema.parse(JSON.parse(text)) : null;
  }

  /** Avant de renoncer, si la place répond : la demande s'en va, et l'ordinateur qui invite apprend qu'elle n'attend plus. Sinon, elle s'y périme. */
  async withdraw(): Promise<void> {
    const entry = this.readEntry();
    const identity = this.team.identityState();
    if (!entry?.placed || entry.refused !== null || identity.state !== 'ready') return;
    const { code, request } = entry;
    await teamPort(this.s, 'places').aside(async (transport, signal) => {
      await transport.putBlob(entryRef(code, 'leave'), sealEntry(code, 'leave', signClosing(identity.identity, 'leave', request)), signal);
      await transport.removeBlob(entryRef(code, 'request'), signal);
    });
  }
  /**
   * Renonce à la demande, ou à une entrée acceptée que l'équipe n'a jamais confirmée ici (invitation retirée entre-temps, fausse équipe). La place d'avant
   * revient. Entrée déjà acceptée : le registre a changé de main ; ce que l'équipe partageait ici redevient un travail ordinaire.
   */
  cancelJoin(): void {
    const self = this.team.self();
    const standing = this.team.standing();
    if (!self || (standing !== 'joining' && standing !== 'waiting')) return;
    const before = this.readEntry()?.before ?? this.team.rescueMark()?.before;
    // Retour avec une feuille de secours, dans l'équipe de la base remise ici : le registre n'a rien à oublier, il reprend au nom de l'ordinateur d'avant.
    const isBack = this.team.rescueMark() !== null && before?.team_id === self.team_id;
    this.s.tx(() => {
      if (standing === 'waiting' && !isBack) teamPort(this.s, 'log').end();
      this.leaveBehind();
      if (before) {
        const { team_id, name, root, member_id, device_id, next_device_id, device_label, since, welcome } = before;
        this.s.db.run(
          `INSERT INTO team_self (id, status, team_id, name, root, member_id, device_id, next_device_id, device_label, since, welcome) VALUES (1, 'active', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          team_id, name, root, member_id, device_id, next_device_id, device_label, since, welcome,
        );
        if (isBack) teamPort(this.s, 'log').takeBack({ teamId: team_id, deviceId: device_id });
      }
      teamPort(this.s, 'places').forget();
      this.tell('join_cancel', { name: self.name });
    });
    forgetOnceKept(this.s, this.secrets, self.device_id);
  }

  /**
   * Ferme l'équipe sur cet ordinateur, sans rien écrire pour les autres : les projets restent, plus rien ne s'en relève ni ne s'échange. Permis quand aucun
   * autre ordinateur n'y est, ou sans clés (`relink`) : l'équipe continue alors sans cette copie. Le dossier ou le serveur garde ce qu'il a.
   */
  close(): void {
    const { self, invited } = this.s.tx(() => {
      const [self, state] = [this.team.self(), this.team.state()];
      if (!self || !state || this.team.standing() !== 'in') throw new PosError('CONFLICT', 'Cet ordinateur ne fait pas partie de l’équipe. Rien n’a changé.', { reason: 'teamOut' });
      // Coffre verrouillé ou hors service : les clés y sont peut-être, et `identity` dit quoi faire.
      const relink = this.team.relink();
      if (relink === null && this.team.identity() && !this.team.isAlone()) {
        throw new PosError('CONFLICT', 'D’autres ordinateurs sont encore dans l’équipe : elle ne peut pas se fermer d’ici. Vous pouvez la quitter. Rien n’a changé.', { reason: 'teamNotAlone' });
      }
      const invited = this.s.db.all<{ id: string }>('SELECT id FROM team_invitations').map((r) => r.id);
      this.tell(relink === null ? 'close' : 'keep_out', { name: state.name });
      teamPort(this.s, 'log').end();
      this.leaveBehind();
      this.s.db.run('DELETE FROM team_acts');
      teamPort(this.s, 'places').forget();
      return { self, invited };
    });
    for (const id of [self.device_id, self.next_device_id]) if (id !== null) forgetOnceKept(this.s, this.secrets, id);
    onceKept(this.s, () => this.forgetRevealed(invited));
  }
  /** Le coffre est commun à tous les Espaces de travail : seules les invitations d'ici en partent. */
  private forgetRevealed(invited: readonly string[]): void {
    const known = readRevealed(this.secrets.get(REVEALED));
    const kept = known?.filter((r) => !invited.includes(r.id));
    if (kept?.length === 0) this.secrets.delete(REVEALED);
    else if (kept && kept.length < known!.length) this.secrets.set(REVEALED, JSON.stringify(kept));
  }

  /* ---------------------------------------------------------------- Passage */

  /** Dépose et relève ce qui attend. Une panne du transport remonte à la boucle ; ce qui est fait reste fait. */
  async pass(transport: TeamTransport, signal: AbortSignal): Promise<void> {
    if (this.team.self()?.status === 'joining') return this.passAsNewcomer(transport, signal);
    const standing = this.team.standing();
    if (standing === 'out') this.s.tx(() => this.dropAll());
    // Une base copiée sur un autre ordinateur n'a pas à répondre à la place du premier ; coffre verrouillé : au passage suivant.
    else if (standing !== 'in' || this.team.identityState().state !== 'ready') return;
    // Un fichier tenu ou illisible ne gêne que cette invitation.
    const rows = this.s.db.all<InvitationRow>('SELECT * FROM team_invitations ORDER BY created_at, id');
    await eachApart(rows.map((row) => () => this.passInvitation(row, transport, signal)));
  }

  private async passInvitation(row: InvitationRow, transport: TeamTransport, signal: AbortSignal): Promise<void> {
    const now = this.s.clockNow();
    const request = row.request === null ? null : (JSON.parse(row.request) as EntryRequest);
    // Close et dite : elle ne reste que pour ne pas laisser croire que le code attend encore.
    if (row.placed === 'end' && row.expires_at > now) return;
    const arrived = row.status === 'answered' && row.placed === 'answer' && (await transport.signs(signal)).some((sign) => sign.deviceId === request?.device.id);
    const until = new Date(Date.parse(row.expires_at) + (row.status === 'answered' ? ANSWER_DAYS * DAY_MS : 0)).toISOString();
    if (row.status === 'closed' || until <= now || arrived) {
      const said = await this.sayEnd(row, now, transport, signal);
      for (const step of ['offer', 'reveal', 'answer', ...(said ? [] : ['end' as const])] as const) await transport.removeBlob(entryRef(row.code, step), signal);
      await quietTx(this.s, () => {
        if (said) this.s.db.run("UPDATE team_invitations SET status = 'closed', placed = 'end', request = NULL, answer = NULL WHERE id = ?", row.id);
        else this.s.db.run('DELETE FROM team_invitations WHERE id = ?', row.id);
        if (row.placed !== 'end') this.tell('invitation_end', { name: row.name });
      });
      return;
    }
    // Place perdue ou vidée (D-546) : ce qui y était déposé pour cette invitation y est remis.
    await this.placeAgain(row, transport, signal);
    const offer = JSON.parse(row.offer) as EntryOffer;
    if (row.placed === null) await this.place(row, 'offer', sealEntry(row.code, 'offer', offer), transport, signal);
    if (row.status === 'open') {
      const isRequest = ({ device }: EntryRequest) => isDeviceCard(offer.teamId, device) && device.memberId === row.member_id;
      const asked = await readEntry(transport, row.code, 'request', isRequest, signal);
      if (!asked) return;
      // Seule la première demande compte : une seconde, avec le même code, ne remplace jamais celle dont on a dévoilé le tirage.
      const kept = await quietTx(this.s, () => {
        const { changes } = this.s.db.run(`UPDATE team_invitations SET status = 'asked', request = ?, asked_at = ? WHERE id = ? AND status = 'open'`, JSON.stringify(asked), now, row.id);
        if (changes > 0) this.tell('join_receive', { name: row.name, device: asked.device.label });
        return changes > 0;
      });
      if (kept) await this.passInvitation({ ...row, status: 'asked', request: JSON.stringify(asked), placed: 'offer' }, transport, signal);
      return;
    }
    if (row.status === 'asked' && (await readEntry(transport, row.code, 'leave', (found) => isLeaveOf(request!, found), signal))) {
      await quietTx(this.s, () => {
        // La personne a pu répondre pendant la lecture.
        const { changes } = this.s.db.run(`UPDATE team_invitations SET status = 'closed' WHERE id = ? AND status = 'asked'`, row.id);
        if (changes > 0) this.tell('join_withdrawn', { name: row.name });
      });
      return;
    }
    if (row.placed === 'offer' && !this.mayReveal(row, digestOf(request))) {
      await quietTx(this.s, () => this.s.db.run(`UPDATE team_invitations SET status = 'closed' WHERE id = ?`, row.id));
      return this.passInvitation({ ...row, status: 'closed' }, transport, signal);
    }
    if (row.placed === 'offer') await this.place(row, 'reveal', sealEntry(row.code, 'reveal', { v: 1, nonce: row.nonce, request: digestOf(request) }), transport, signal);
    if (row.status === 'answered' && row.placed !== 'answer') await this.place(row, 'answer', sealEntry(row.code, 'answer', JSON.parse(row.answer!) as EntryAnswer), transport, signal);
  }
  /** Laisse à la place de l'offre un mot signé : l'invité qui attend, ou qui essaie le code plus tard, sait qu'il ne sert plus. Faux : rien à dire. */
  private async sayEnd(row: InvitationRow, now: string, transport: TeamTransport, signal: AbortSignal): Promise<boolean> {
    const offer = JSON.parse(row.offer) as EntryOffer;
    const found = this.team.identityState();
    if (row.placed === null || row.expires_at <= now || found.state !== 'ready' || found.identity.deviceId !== offer.by.id) return false;
    await transport.putBlob(entryRef(row.code, 'end'), sealEntry(row.code, 'end', signClosing(found.identity, 'end', offer)), signal);
    return true;
  }
  /**
   * Un contenu déposé n'est plus là : une sauvegarde plus ancienne a été remise, ou l'équipe a changé de place. Il se redépose. Le tirage ne
   * l'est que pour la demande à laquelle il a déjà servi.
   */
  private async placeAgain(row: InvitationRow, transport: TeamTransport, signal: AbortSignal): Promise<void> {
    const { code, placed } = row;
    if (placed === null) return;
    const request = row.request === null ? null : digestOf(JSON.parse(row.request) as EntryRequest);
    const steps: [EntryStep, EntryContents[EntryStep]][] = [['offer', JSON.parse(row.offer) as EntryOffer]];
    if (request !== null && placed !== 'offer') steps.push(['reveal', { v: 1, nonce: row.nonce, request }]);
    if (placed === 'answer') steps.push(['answer', JSON.parse(row.answer!) as EntryAnswer]);
    for (const [step, content] of steps) {
      const wanted = digestOf(content);
      if ((await readEntry(transport, code, step, (found) => digestOf(found) === wanted, signal)) !== null) continue;
      if (step !== 'reveal' || this.mayReveal(row, request!)) await transport.putBlob(entryRef(code, step), sealEntry(code, step, content), signal);
    }
  }
  /**
   * Un tirage ne se dévoile que pour une demande. Le coffre s'en souvient, pas la base : restaurée, elle le dévoilerait pour une seconde demande, choisie
   * par quelqu'un qui connaît déjà le tirage.
   */
  private mayReveal(row: InvitationRow, request: string): boolean {
    const now = this.s.clockNow();
    const known = readRevealed(this.secrets.get(REVEALED));
    const kept = (known ?? []).filter((r) => r.until > now);
    const before = kept.find((r) => r.id === row.id);
    if (before) return before.request === request;
    this.secrets.set(REVEALED, JSON.stringify([...kept, { id: row.id, request, until: row.expires_at }]));
    // Mémoire abîmée : on ne sait plus. Cette invitation se ferme, les suivantes repartent d'une mémoire neuve.
    return known !== null;
  }
  private async place(row: InvitationRow, step: EntryStep, bytes: Uint8Array, transport: TeamTransport, signal: AbortSignal): Promise<void> {
    await transport.putBlob(entryRef(row.code, step), bytes, signal);
    await quietTx(this.s, () => this.s.db.run('UPDATE team_invitations SET placed = ? WHERE id = ?', step, row.id));
    row.placed = step;
  }

  private async passAsNewcomer(transport: TeamTransport, signal: AbortSignal): Promise<void> {
    const entry = this.readEntry();
    // Un code dépassé peut encore recevoir la réponse faite juste avant sa fin.
    if (!entry || (entry.refused !== null && entry.refused !== EXPIRED)) return;
    const { code, offer, request } = entry;
    const keep = async (change: Partial<Entry>, action?: string): Promise<void> => {
      Object.assign(entry, change);
      await quietTx(this.s, () => {
        // La personne a pu renoncer pendant la lecture du dossier.
        this.s.db.run(`UPDATE team_self SET entry = ? WHERE id = 1 AND status = 'joining' AND device_id = ?`, JSON.stringify(entry), request.device.id);
        if (action) this.tell(action, { name: offer.teamName });
      });
    };
    const isEnded = async (): Promise<boolean> => (await readEntry(transport, code, 'end', (found) => isEndOf(offer, found), signal)) !== null;
    // Tant que personne n'y a répondu, elle est remise si la place l'a perdue (D-546). Offre close : un serveur la refuserait.
    if (!entry.placed || (entry.words === null && !(await readEntry(transport, code, 'request', (found) => digestOf(found) === digestOf(request), signal)))) {
      if (entry.refused === null && (await isEnded())) return keep({ refused: CANCELLED }, 'join_refused');
      await transport.putBlob(entryRef(code, 'request'), sealEntry(code, 'request', request), signal);
      await keep({ placed: true });
    }
    if (entry.words === null) {
      // Celui qui répond à notre demande, parmi tous : quelqu'un qui a le code pourrait recopier le tirage pour une autre. Une seule lecture : notre
      // réponse, arrivée entre deux, passerait pour celle faite à un autre.
      const seen = { other: false };
      const isOurs = ({ nonce, request: to }: EntryContents['reveal']): boolean => {
        if (commitmentOf(nonce) !== offer.commitment) return false;
        seen.other ||= to !== digestOf(request);
        return to === digestOf(request);
      };
      const reveal = await readEntry(transport, code, 'reveal', isOurs, signal);
      if (reveal) {
        await keep({ words: wordsOf(offer, request, reveal.nonce) }, 'join_words');
      } else if (seen.other) {
        return keep({ refused: TAKEN }, 'join_refused');
      } else if ((await readEntry(transport, code, 'offer', (found) => digestOf(found) === digestOf(offer), signal)) !== null && !(await readEntry(transport, code, 'request', (found) => digestOf(found) === digestOf(request), signal))) {
        // Perdue avant que l'équipe l'ait lue : une sauvegarde plus ancienne a été remise, ou l'équipe a changé de place.
        await transport.putBlob(entryRef(code, 'request'), sealEntry(code, 'request', request), signal);
      }
    }
    const answer = await readEntry(transport, code, 'answer', (found) => isAnswerOf(offer, request, found), signal);
    if (!answer) {
      if (entry.refused !== null) return;
      if (offer.expiresAt <= this.s.clockNow()) await keep({ refused: EXPIRED }, 'join_refused');
      else if (await isEnded()) await keep({ refused: CANCELLED }, 'join_refused');
      return;
    }
    // La demande a servi : elle ne reste pas dans le dossier.
    await transport.removeBlob(entryRef(code, 'request'), signal);
    if (!answer.accepted) return keep({ refused: REFUSED }, 'join_refused');
    // Des clés remises sans mots de contrôle à comparer ne viennent pas d'un échange honnête.
    if (entry.words === null) return;
    await this.enter(offer, request, answer);
  }

  private async enter(offer: EntryOffer, request: EntryRequest, answer: EntryAnswer): Promise<void> {
    const { state } = readIdentity(this.secrets, offer.teamId, request.device.id);
    if (state !== 'ready') return;
    await quietTx(this.s, () => {
      const { changes } = this.s.db.run(`UPDATE team_self SET status = 'active', entry = NULL, since = ?, welcome = ? WHERE id = 1 AND status = 'joining' AND device_id = ?`, this.s.clockNow(), JSON.stringify(answer.keys), request.device.id);
      if (changes === 0) return;
      this.inviter = offer.by;
      this.begin({ teamId: offer.teamId, deviceId: request.device.id });
      this.tell('join', { name: offer.teamName });
    });
  }

  /** Trace au Journal de cet ordinateur, qui prévient aussi les écrans. Jamais un code ni une clé. */
  tell(action: string, { name, device }: { name: string; device?: string }, op?: TeamActOp): void {
    const summary = device === undefined ? name : `${name} (${device})`;
    // `op` : le lot du geste. Ce que les autres en liront (`rights/journal.ts`) est ainsi déjà dit ici.
    this.s.record({ projectId: null, entityKind: 'team', entityId: this.team.self()?.team_id ?? 'team', action, ...(op ? lineOf(op, summary) : { data: { summary } }) });
  }
}
