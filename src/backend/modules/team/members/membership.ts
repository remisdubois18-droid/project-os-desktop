/**
 * L'équipe de cet Espace de travail, vue de cet ordinateur (D-533) : sa place, les actes reçus, l'état calculé, les clés, et l'écriture d'un lot
 * d'actes. Les règles viennent de `TeamState` (socle, D-531) ; rien n'en est recopié ici.
 *
 * Un geste est d'abord essayé à blanc : ce que les autres postes refuseraient est refusé ici, avant d'être écrit.
 */
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { PosError } from '../../../../core/contracts/errors';
import { TEAM_ENVELOPE_FORMAT, TEAM_ENVELOPE_VERSION, TEAM_LIMITS, teamScopeKey, type TeamAct, type TeamCut, type TeamDevice, type TeamHead, type TeamHeader, type TeamHeads, type TeamScope } from '../../../../core/contracts/team';
import { TeamState, type TeamActOp } from '../../../../core/team/acts';
import { admittedDevices, boundedHeads, maybeAdmins, REFILLS, type Admitted } from '../../../../core/team/devices';
import { RULES, rulesStart } from '../../../../core/team/editions';
import { formatHlc, parseHlc } from '../../../../core/team/hlc';
import { covers, seqsOf } from '../../../../core/team/merge';
import type { SecretStore } from '../../../app/secrets';
import { vaultLockedError } from '../../../app/secrets';
import type { WorkspaceSession } from '../../../workspace/session';
import { schemaOf } from '../changes/engine';
import { deviceCard, isDeviceCard, isSignedBy, sealDigest, sealOp, teamProofs, type ReadEnvelope } from '../keys/envelope';
import { readIdentity, vaultOutOfService, type DeviceIdentity, type IdentityState } from '../keys/identity';
import { closeScopeKey, dueKeyTurns, Keyring, scopesOf, type KeyTurn, type ScopeKey } from '../keys/scope-keys';
import { teamPort } from './ports';

export interface TeamSelf {
  status: 'joining' | 'active';
  team_id: string;
  name: string;
  root: string;
  member_id: string;
  device_id: string;
  next_device_id: string | null;
  device_label: string;
  since: string;
  entry: string | null;
  rescue: string | null;
  known_returns: string;
  welcome: string;
}

/** Place tenue avant une demande d'entrée (base remise sur un ordinateur neuf, ordinateur retiré) : gardée dans la demande, elle revient si la personne y renonce. */
export const placeSchema = z.strictObject({ team_id: z.string(), name: z.string(), root: z.string(), member_id: z.string(), device_id: z.string(), next_device_id: z.string().nullable(), device_label: z.string(), since: z.string(), welcome: z.string() });

/** Retour de cet ordinateur avec une feuille de secours (D-547) : il lit l'équipe au nom de la feuille, jusqu'à ce qu'elle l'y inscrive (`rescue.ts`). */
const rescueSchema = z.strictObject({
  /** La feuille : un ordinateur de la personne. */
  deviceId: z.string(),
  memberName: z.string(),
  printedAt: z.string(),
  /** Un premier passage a tout lu. */
  read: z.boolean(),
  /** Ordinateurs qui ont reçu plus que ce que la place a encore, ou dont un envoi ne se lit pas. */
  gaps: z.array(z.string()),
  /** Ordinateurs que la personne dit perdus ; `null` : pas encore dit. Et ce qui manquait quand elle a choisi de continuer quand même. */
  lost: z.array(z.string()).nullable(),
  accepted: z.array(z.string()),
  /** Le lot de la feuille, tel que signé (base64). Un seul est jamais signé : un nouvel essai redépose le même. */
  lot: z.string().nullable(),
  /** La feuille a servi : cet ordinateur parle en son propre nom. */
  done: z.boolean(),
  before: placeSchema.nullable(),
});
export type RescueMark = z.infer<typeof rescueSchema>;

/** Destinataires de clés dans un même lot (environ 230 octets chacun). Le reste part au passage suivant. */
const WRAPS = 10_000;
const TEAM = { kind: 'team' } as const;
/** Empreinte provisoire d'un lot essayé à blanc. */
const DRAFT = 'à venir';
const SUSPENDED = 'Un autre administrateur et vous, vous vous êtes retirés l’un l’autre. Vos décisions d’administrateur attendent que ce soit réglé. Rien n’a changé.';
const NO_VOICE = 'Ces personnes ne vous connaissaient pas comme administrateur quand elles se sont retirées. Votre choix ne compterait pas. Rien n’a changé.';
export const SENIOR_DEVICE = 'Cette personne a été nommée administrateur avant vous : elle ajoute elle-même ses ordinateurs. Si elle n’en a plus, retirez-la, puis invitez-la de nouveau.';
/** Retraits complétés d'un même lot. */
const CUTS = 100;
/** Un envoi présent dans le dossier mais illisible ne retient pas plus le départ de nouvelles règles (D-1206). */
const START_WAIT_MS = 10 * 60_000;
/** Preuves de double d'un même lot, en octets : chacune peut citer un millier d'ordinateurs. */
const PROOF_BYTES = TEAM_LIMITS.opBytes / 4;
const NONE: Admitted = { shares: new Map(), members: new Map(), spent: new Set(), refills: new Map() };

interface Known {
  token: string;
  ops: TeamActOp[];
  state: TeamState | null;
}

interface Plan {
  op: TeamActOp;
  state: TeamState;
  refused: readonly number[];
}

const refusal = (act: TeamAct): PosError => {
  if (act.kind === 'member-admin') {
    return new PosError('FORBIDDEN', 'Seul un administrateur nommé avant cette personne peut faire ce changement. Rien n’a changé.', { reason: 'teamRank' });
  }
  if (act.kind === 'device-add') {
    return new PosError('FORBIDDEN', 'Trop d’ordinateurs ont été ajoutés à partir de celui-ci. Un administrateur de l’équipe peut en ajouter. Sinon, réessayez après son prochain échange. Rien n’a changé.', { reason: 'teamDevices' });
  }
  return new PosError('FORBIDDEN', 'Votre place dans l’équipe ne permet pas ce geste. Rien n’a changé.', { reason: 'teamActs' });
};

/**
 * Ce qui était tenu d'un ordinateur retiré en apprenant son retrait ; `after` : dernier lot que le dossier annonçait alors de lui, projet par projet, tenu
 * ou non (`null` : le dossier n'a pas encore été lu en entier depuis).
 */
interface Held {
  then: TeamCut;
  after: Record<string, number> | null;
}
/** Retraits ôtés pour être reçus de nouveau : ils ne sont pas appris de nouveau. */
const dropped = new WeakMap<WorkspaceSession, Map<string, string>>();

export class Membership {
  private known: Known | null = null;
  private startDueAt: number | null = null;
  private ringOf: { ops: readonly TeamActOp[]; mark: string; at: string; ring: Keyring } | null = null;
  /** Clés de signature vues dans l'équipe, et celles des seuls ordinateurs admis. */
  private readonly signKeys = new Map<string, string>();
  private admitted: Admitted = NONE;
  /** Lots écrits par un administrateur, d'après ce qu'il avait reçu. */
  private readonly byAdmin = new Map<string, boolean>();
  /** Lots déjà lus, par empreinte ; fiches déjà contrôlées ; remises de clé déjà essayées. */
  private readonly parsed = new Map<string, TeamActOp>();
  private readonly cards = new Map<string, boolean>();
  private readonly seals = new Map<string, boolean>();
  private readonly tried = new Map<string, Buffer | null>();

  /** `writing` : pendant une demande d'entrée, montre la place d'avant. C'est sous elle que ce poste écrit encore, jusqu'à son entrée. */
  constructor(
    private readonly s: WorkspaceSession,
    private readonly secrets: SecretStore,
    private readonly writing = false,
  ) {}

  /* ---------------------------------------------------------------- Lecture */

  self(): TeamSelf | null {
    const self = this.s.db.get<TeamSelf>('SELECT * FROM team_self WHERE id = 1') ?? null;
    if (!this.writing || self?.status !== 'joining') return self;
    const before = placeSchema.nullable().parse((JSON.parse(self.entry!) as { before: unknown }).before);
    return before && { ...before, status: 'active', entry: null, rescue: null, known_returns: '[]' };
  }
  rescueMark(): RescueMark | null {
    const text = this.self()?.rescue;
    return text ? rescueSchema.parse(JSON.parse(text)) : null;
  }
  /** Feuille de secours au nom de laquelle cet ordinateur échange pour l'instant ; `null` : en son propre nom. */
  sheetInUse(): string | null {
    const mark = this.rescueMark();
    return mark === null || mark.done ? null : mark.deviceId;
  }

  private load(): Known {
    const self = this.self();
    const teamId = self?.team_id ?? '';
    const count = this.s.db.get<{ n: number; sha: string | null }>('SELECT count(*) AS n, (SELECT sha256 FROM team_acts WHERE team_id = ? ORDER BY n DESC LIMIT 1) AS sha FROM team_acts WHERE team_id = ?', teamId, teamId)!;
    const token = JSON.stringify([self?.team_id, self?.root, count.n, count.sha]);
    if (this.known?.token === token) return this.known;
    const ops = this.s.db
      .all<{ n: number; sha256: string }>('SELECT n, sha256 FROM team_acts WHERE team_id = ? ORDER BY n', teamId)
      .map(({ n, sha256 }): TeamActOp => {
        const known = this.parsed.get(sha256);
        if (known) return known;
        const r = this.s.db.get<{ device_id: string; seq: number; stamp: string; seen: string; acts: string }>('SELECT * FROM team_acts WHERE team_id = ? AND n = ?', teamId, n)!;
        const op: TeamActOp = { deviceId: r.device_id, seq: r.seq, sha256, stamp: r.stamp, seen: JSON.parse(r.seen), acts: JSON.parse(r.acts) };
        this.parsed.set(sha256, op);
        return op;
      });
    this.signKeys.clear();
    if (self) {
      for (const act of ops.flatMap((op) => op.acts)) {
        if ((act.kind === 'open' || act.kind === 'device-add') && this.isCard(self.team_id, act.device)) this.signKeys.set(act.device.id, act.device.signKey);
      }
    }
    // Sans le lot d'ouverture, aucune équipe : un ordinateur tout juste admis ne l'a pas encore reçu.
    const state = self && ops.some((op) => op.sha256 === self.root) ? this.stateOf(self, ops) : null;
    this.admitted = self ? this.admittedIn(self, ops) : NONE;
    this.known = { token, ops, state };
    return this.known;
  }
  /** L'équipe que donnent ces lots ; `null` : sans son ouverture, il n'y en a pas. */
  stateFrom(ops: readonly TeamActOp[]): TeamState | null {
    this.load();
    const self = this.self();
    return self && ops.some((op) => op.sha256 === self.root) ? this.stateOf(self, ops) : null;
  }
  private stateOf(self: Pick<TeamSelf, 'team_id' | 'root'>, ops: readonly TeamActOp[]): TeamState {
    const { shares } = this.admittedIn(self, ops);
    const proofs = this.proofs(self.team_id);
    return new TeamState(ops, { teamId: self.team_id, root: self.root }, { ...proofs, device: (device) => shares.has(device.id) && proofs.device(device) });
  }
  private isCard(teamId: string, device: TeamDevice): boolean {
    const at = JSON.stringify([teamId, device.id, device.memberId, device.label, device.signKey, device.exchangeKey, device.proof, device.rescue]);
    let known = this.cards.get(at);
    if (known === undefined) this.cards.set(at, (known = isDeviceCard(teamId, device)));
    return known;
  }
  private proofs(teamId: string): ReturnType<typeof teamProofs> {
    return { ...teamProofs(teamId, (id) => this.signKeys.get(id) ?? null), device: (device) => this.isCard(teamId, device) };
  }
  private admittedIn(self: Pick<TeamSelf, 'team_id' | 'root'>, ops: readonly TeamActOp[]): Admitted {
    const proofs = this.proofs(self.team_id);
    const held = new Map(ops.map((o) => [`${o.deviceId} ${o.seq}`, o.sha256]));
    const maybe = maybeAdmins(ops, self.root);
    return admittedDevices(ops, self.root, proofs.device, (op) => {
      if (!maybe.has(op.deviceId)) return false;
      const past = { ...seqsOf(op.seen), [op.deviceId]: op.seq };
      // Un essai à blanc n'a pas encore d'empreinte à lui. Après un double, la version tenue ici peut changer : elle compte dans la clé.
      const id = op.sha256 === DRAFT ? null : JSON.stringify([self.root, op.sha256, Object.entries(past).map(([d, seq]) => held.get(`${d} ${seq}`) ?? '')]);
      const known = id === null ? undefined : this.byAdmin.get(id);
      if (known !== undefined) return known;
      const before = ops.filter((o) => covers(past, { [o.deviceId]: o.seq }));
      const verdict = before.some((o) => o.sha256 === self.root) ? new TeamState(before, { teamId: self.team_id, root: self.root }, proofs).judge({ deviceId: op.deviceId, seq: op.seq, scope: TEAM, teamSeen: past }) : null;
      const admin = verdict?.ok === true && verdict.admin;
      if (id !== null) this.byAdmin.set(id, admin);
      return admin;
    });
  }

  /** Équipe calculée ; `null` : pas d'équipe, ou ouverture pas encore reçue. */
  state(): TeamState | null {
    return this.load().state;
  }
  ops(): readonly TeamActOp[] {
    return this.load().ops;
  }

  /** `out` : ordinateur ou personne retirés. `waiting` : admis, mais l'inscription n'est pas encore arrivée ici. */
  standing(): 'none' | 'joining' | 'waiting' | 'in' | 'out' {
    const self = this.self();
    if (!self) return 'none';
    if (self.status === 'joining') return 'joining';
    const here = this.state()?.listDevices().find((d) => d.device.id === self.device_id);
    return !here ? 'waiting' : here.removed ? 'out' : 'in';
  }

  /** Qui a retiré chaque ordinateur, par des actes acceptés. */
  private removers(state: TeamState): Map<string, Set<string>> {
    const found = new Map<string, Set<string>>();
    for (const op of this.ops()) {
      const refused = state.refusedActs.get(`${op.deviceId} ${op.seq}`) ?? [];
      op.acts.forEach((act, i) => {
        if (act.kind === 'device-remove' && !refused.includes(i)) found.set(act.deviceId, (found.get(act.deviceId) ?? new Set<string>()).add(op.deviceId));
      });
    }
    return found;
  }
  /** Ordinateurs d'une même personne qui se sont retirés l'un l'autre, par personne : un administrateur dit lequel est perdu, et l'autre revient. */
  rivals(): TeamDevice[][] {
    const state = this.state();
    if (!state) return [];
    const devices = new Map(state.listDevices().map(({ device }) => [device.id, device]));
    const byMember = new Map<string, Map<string, TeamDevice>>();
    for (const { memberId, deviceIds } of state.listConflicts()) {
      const rivals = byMember.get(memberId) ?? new Map<string, TeamDevice>();
      for (const id of deviceIds) rivals.set(id, devices.get(id)!);
      byMember.set(memberId, rivals);
    }
    return [...byMember.values()].map((rivals) => [...rivals.values()]);
  }
  /**
   * Un retrait fait par un autre ordinateur de la même personne ne se complète pas de l'extérieur : signé par un administrateur, il deviendrait
   * définitif, alors qu'un voleur a pu le faire. Un autre ordinateur de cette personne le complète ; un administrateur, seulement s'il n'en reste aucun.
   */
  private mayComplete(state: TeamState): (device: TeamDevice) => boolean {
    const devices = new Map(state.listDevices().map((d) => [d.device.id, d]));
    const removers = this.removers(state);
    const rivals = new Set(this.rivals().flat().map((d) => d.id));
    const gone = new Set(state.listMembers().filter((m) => m.removed).map((m) => m.id));
    const me = this.self()!.member_id;
    return ({ id, memberId }) => {
      if (memberId === me || gone.has(memberId)) return true;
      if (rivals.has(id)) return false;
      const byOthers = [...(removers.get(id) ?? [])].some((by) => devices.get(by)?.device.memberId !== memberId);
      return byOthers || !state.listComputers().some((d) => d.device.memberId === memberId && !d.removed);
    };
  }

  /** Où en est une feuille de secours. `used` : son lot est là ; `out` : annulée, ou personne retirée ; `unknown` : son inscription n'est pas lue ici. */
  sheetState(id: string): 'unknown' | 'ready' | 'used' | 'out' {
    const known = this.state()?.listDevices().find((d) => d.device.id === id);
    if (this.ops().some((op) => op.deviceId === id)) return 'used';
    return known === undefined ? 'unknown' : known.removed ? 'out' : 'ready';
  }
  /** Feuilles encore bonnes, de toute l'équipe. */
  sheets(): TeamDevice[] {
    const state = this.state();
    return state === null ? [] : state.listDevices().flatMap(({ device, removed }) => (!removed && state.isSheet(device.id) ? [device] : []));
  }
  /** Celles que cet ordinateur a inscrites. */
  sheetsAddedBy(deviceId: string): string[] {
    const added = new Set(this.ops().flatMap((op) => (op.deviceId === deviceId ? op.acts : [])).flatMap((act) => (act.kind === 'device-add' ? [act.device.id] : [])));
    return this.sheets().flatMap(({ id }) => (added.has(id) ? [id] : []));
  }

  /** Premier retrait de cet ordinateur ou de sa personne : quand (temps universel), et la personne qui l'a fait. */
  removal(): { at: string; memberId: string | null } | null {
    const self = this.self();
    const state = this.state();
    if (!self || !state) return null;
    const isMine = (act: TeamAct): boolean => (act.kind === 'member-remove' && act.memberId === self.member_id) || (act.kind === 'device-remove' && act.deviceId === self.device_id);
    const [first] = this.ops()
      .filter((op) => op.acts.some((act, i) => isMine(act) && !state.refusedActs.get(`${op.deviceId} ${op.seq}`)?.includes(i)))
      .sort((a, b) => (a.stamp < b.stamp ? -1 : 1));
    return first ? { at: instantOf(first.stamp), memberId: this.memberOf(first.deviceId) ?? null } : null;
  }

  /**
   * Un administrateur vient d'être retiré, et aucun lot d'ici ne dit encore qu'on l'a su. En écrire un, même sans acte, témoigne de l'ordre où cet ordinateur
   * a reçu les choses : c'est ce qui empêche la personne retirée de prétendre, plus tard, que c'est elle qui avait commencé (D-545). Un seul lot par retrait,
   * jamais en réponse à un autre témoignage.
   */
  private owesReceipt(state: TeamState): boolean {
    const own = this.self()!.device_id;
    const ops = this.ops();
    const said = ops.reduce<TeamActOp | null>((last, op) => (op.deviceId === own && op.seq > (last?.seq ?? 0) ? op : last), null)?.seen ?? {};
    const devices = new Map(state.listDevices().map(({ device }) => [device.id, device.memberId]));
    const wasSaid = (op: TeamActOp): boolean => op.deviceId === own || (said[op.deviceId]?.seq ?? 0) >= op.seq;
    const removalsIn = (op: TeamActOp): { act: TeamAct; what: string; target: string }[] =>
      op.acts.flatMap((act) => {
        const target = act.kind === 'member-remove' || (act.kind === 'member-admin' && !act.admin) ? act.memberId : act.kind === 'device-remove' ? devices.get(act.deviceId) : undefined;
        if (target === undefined) return [];
        // Démis, nommé de nouveau, puis encore démis : c'est un autre geste.
        const named = act.kind === 'member-admin' ? ops.filter((o) => (o.deviceId === op.deviceId ? o.seq < op.seq : (op.seen[o.deviceId]?.seq ?? 0) >= o.seq) && o.acts.some((a) => a.kind === 'member-admin' && a.admin && a.memberId === target)).length : 0;
        return [{ act, target, what: `${op.deviceId} ${act.kind} ${act.kind === 'device-remove' ? act.deviceId : target} ${String(named)}` }];
      });
    // Le même ordinateur redit parfois son retrait, pour le compléter : seul le premier compte.
    const known = new Set(ops.filter(wasSaid).flatMap((op) => removalsIn(op).map((r) => r.what)));
    return ops.some((op) => {
      if (wasSaid(op)) return false;
      const at = `${op.deviceId} ${op.seq}`;
      const refused = (state.refusedActs.get(at) ?? []).filter((i) => !state.pendingActs.get(at)?.includes(i));
      return removalsIn(op).some(({ act, target, what }) => !known.has(what) && target !== devices.get(op.deviceId) && state.wasAdmin(target) && !refused.includes(op.acts.indexOf(act)));
    });
  }

  identityState(): IdentityState {
    const self = this.self();
    return self ? readIdentity(this.secrets, self.team_id, self.device_id) : { state: 'none' };
  }

  /** Dans l'équipe, mais sans clés : base remise d'un autre ordinateur, coffre vidé (`missing`) ou abîmé (`damaged`). `null` : il les a, ou le coffre ne peut pas le dire. */
  relink(): 'missing' | 'damaged' | null {
    const { state } = this.identityState();
    return state === 'none' ? 'missing' : state === 'damaged' ? 'damaged' : null;
  }
  /** Aucun autre ordinateur dans l'équipe, ni deux à départager. Une personne sans ordinateur n'y compte pas. */
  isAlone(): boolean {
    const state = this.state();
    return state !== null && this.rivals().length === 0 && state.listComputers().every((d) => d.removed || d.device.id === this.self()!.device_id);
  }

  /** Clés de cet ordinateur, ou une erreur que la personne peut comprendre. */
  identity(): DeviceIdentity {
    const found = this.identityState();
    if (found.state === 'ready') return found.identity;
    if (found.state === 'locked') throw vaultLockedError();
    if (found.state === 'none') {
      throw new PosError('CONFLICT', 'Cet Espace de travail vient d’un autre ordinateur : celui-ci n’est pas encore dans l’équipe. Demandez un code d’invitation pour l’y ajouter.', { reason: 'teamOtherDevice' });
    }
    if (found.state === 'unavailable') throw vaultOutOfService();
    throw new PosError('VALIDATION', 'Cet ordinateur ne peut plus ouvrir les échanges de l’équipe. Demandez un nouveau code pour l’ajouter.', { reason: 'teamVault' });
  }

  /** Clés de portée tenues ici. Demande le coffre ; en mémoire seulement. */
  ring(): Keyring {
    const { ops } = this.load();
    const identity = this.identity();
    const { mark } = teamPort(this.s, 'log').pending();
    const at = `${identity.deviceId} ${this.sheetInUse() ?? ''}`;
    if (this.ringOf?.ops !== ops || this.ringOf.at !== at || this.ringOf.mark !== mark) this.ringOf = { ops, mark, at, ring: this.freshRing(identity) };
    return this.ringOf.ring;
  }
  private freshRing(own: DeviceIdentity): Keyring {
    const ring = new Keyring(this.tried);
    const sheet = this.sheetIdentity();
    const learn = (acts: readonly TeamAct[]): void => [own, ...(sheet ? [sheet] : [])].forEach((identity) => ring.learn(identity, acts));
    learn(JSON.parse(this.self()?.welcome ?? '[]') as KeyTurn[]);
    learn(this.ops().flatMap((op) => op.acts));
    // Une clé attend parfois dans un lot que retient celui qu'elle ouvrirait.
    const { acts } = teamPort(this.s, 'log').pending();
    for (let size = -1; size !== ring.size; ) {
      size = ring.size;
      learn(acts((keyId) => ring.get(TEAM, keyId)).map((p) => p.act));
    }
    return ring;
  }
  /** Clés de la feuille dont cet ordinateur se sert, gardées dans son coffre le temps du retour. */
  private sheetIdentity(): DeviceIdentity | null {
    const id = this.sheetInUse();
    const found = id === null ? null : readIdentity(this.secrets, this.self()!.team_id, id);
    return found?.state === 'ready' ? found.identity : null;
  }

  /** Cet ordinateur est inscrit, dans la limite de ce que chacun peut ajouter (`admittedDevices`) : ses lots se lisent. */
  isAdmitted(deviceId: string): boolean {
    this.load();
    return this.admitted.shares.has(deviceId);
  }

  /** Personne de cet ordinateur admis, même sorti depuis. */
  memberOf(deviceId: string): string | undefined {
    this.load();
    return this.admitted.members.get(deviceId);
  }

  /**
   * Un lot reçu est-il bien de l'ordinateur qu'il nomme ? `unknown` : ordinateur pas encore inscrit ici ; le lot attend. Le lot d'ouverture se
   * reconnaît à son empreinte, citée par l'invitation.
   */
  verify({ seal, sha256 }: ReadEnvelope): 'ok' | 'bad' | 'unknown' {
    const self = this.self();
    if (!self || seal.header.teamId !== self.team_id) return 'bad';
    if (sha256 === self.root) return 'ok';
    this.load();
    const key = this.admitted.shares.has(seal.header.deviceId) ? this.signKeys.get(seal.header.deviceId) : undefined;
    return key === undefined ? 'unknown' : isSignedBy(seal, key) ? 'ok' : 'bad';
  }

  /* ---------------------------------------------------------------- Écriture */

  /**
   * Range un lot de la portée « équipe », signature et suite contrôlées, dans la transaction qui le garde. Tous y passent, même sans acte : le calcul de
   * l'équipe a besoin de la suite entière. Déjà là : sans effet.
   */
  receive(op: TeamActOp): void {
    const out = op.acts.flatMap((act) => (act.kind === 'device-remove' && act.deviceId !== op.deviceId ? [act.deviceId] : []));
    const held = dropped.get(this.s)?.get(op.sha256) ?? JSON.stringify(Object.fromEntries(out.map((id): [string, Held] => [id, { then: teamPort(this.s, 'log').heldFrom(id), after: null }])));
    this.s.db.run(
      'INSERT INTO team_acts (team_id, device_id, seq, sha256, stamp, seen, acts, held) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (team_id, device_id, seq) DO NOTHING',
      this.self()!.team_id, op.deviceId, op.seq, op.sha256, op.stamp, JSON.stringify(op.seen), JSON.stringify(op.acts), held,
    );
  }

  /** Retire les lots d'un ordinateur à partir de `from`, avant de ranger la version qui compte (`TeamState.wantedVersions`, `TeamLog.recover`). */
  drop(deviceId: string, from: number): void {
    const kept = dropped.get(this.s) ?? new Map<string, string>();
    dropped.set(this.s, kept);
    for (const r of this.s.db.all<{ sha256: string; held: string }>("SELECT sha256, held FROM team_acts WHERE team_id = ? AND device_id = ? AND seq >= ? AND held <> '{}'", this.self()!.team_id, deviceId, from)) kept.set(r.sha256, r.held);
    this.s.db.run('DELETE FROM team_acts WHERE team_id = ? AND device_id = ? AND seq >= ?', this.self()!.team_id, deviceId, from);
  }

  /** L'équipe accepterait-elle ces actes, signés d'ici ? */
  mayCommit(acts: readonly TeamAct[]): boolean {
    return this.tryOut(acts).refused.length === 0;
  }

  /** Signe et range ces actes, avec les clés à remettre ou à changer à cause d'eux, en un seul lot. Dans la transaction en cours. */
  commit(method: string, acts: readonly TeamAct[]): { op: TeamActOp; state: TeamState } {
    if (this.standing() !== 'in') throw new PosError('CONFLICT', 'Cet ordinateur ne fait pas partie de l’équipe. Rien n’a changé.', { reason: 'teamOut' });
    const plan = this.tryOut(acts);
    // Un retrait croisé, ou la voix d'un tiers, attend la fin du litige : l'équipe le garde.
    const waiting = plan.state.pendingActs.get(`${plan.op.deviceId} ${plan.op.seq}`) ?? [];
    const refused = plan.refused.filter((i) => !waiting.includes(i));
    const self = this.self()!;
    if (refused.length > 0) {
      const act = acts[refused[0]!]!;
      const isMine = act.kind === 'device-add' && act.device.memberId === self.member_id;
      if (!isMine && act.kind === 'device-add' && plan.state.isSenior(act.device.memberId, self.member_id)) throw new PosError('FORBIDDEN', SENIOR_DEVICE, { reason: 'teamRank' });
      throw !isMine && plan.state.isSuspended(self.member_id, self.device_id) ? new PosError('CONFLICT', SUSPENDED, { reason: 'teamDispute' }) : refusal(act);
    }
    if (waiting.length > 0 && !plan.state.listDisputes().some((d) => d.voters.includes(self.member_id) || d.removals.some((r) => r.author === self.member_id))) throw new PosError('CONFLICT', NO_VOICE, { reason: 'teamDispute' });
    return { op: this.write(method, plan, this.turnsFor(plan)), state: plan.state };
  }

  /** Premier lot d'une équipe neuve : `team_self` vient d'être écrit dans cette transaction, son empreinte d'ouverture reste à poser. */
  open(method: string, acts: readonly TeamAct[]): void {
    const plan = this.tryOut(acts, true);
    this.s.db.run('UPDATE team_self SET root = ? WHERE id = 1', this.write(method, plan, this.turnsFor(plan)).sha256);
  }

  /**
   * Après une réception : complète les retraits à qui il manque une coupure, d'après les lots reçus et contrôlés ici, change et remet les clés dues.
   * Rend vrai si un lot est à envoyer. Coffre verrouillé, ou opération en plusieurs étapes en cours : ne fait rien, ce sera pour un passage suivant.
   * `hasRead` : tout ce que la place annonce à l'équipe est lu. Sinon, un retour avec une feuille attend : son annulation est peut-être en route.
   * `isBehind` : des envois présents ne se lisent pas encore, donc ce qu'ils disent ne se cite pas.
   */
  settle(hasRead = true, isBehind = false): boolean {
    if (this.s.inBatch || this.standing() !== 'in' || this.identityState().state !== 'ready') return false;
    return this.s.tx(() => {
      const removals = this.useful(this.missingCuts(this.state()!, 'removals'));
      const returns = hasRead ? this.confirmedReturns(removals) : [];
      const acts = [...removals, ...returns, ...this.useful(this.missingCuts(this.tryOut(removals).state, 'accesses'), removals), ...this.refills(this.state()!), ...this.startRules(this.state()!, isBehind)];
      const plan = this.tryOut(acts);
      const due = this.turnsFor(plan);
      if (acts.length + due.turns.length === 0 && !this.owesReceipt(this.state()!)) return false;
      this.write('team.settle', plan, due);
      return true;
    });
  }

  /**
   * Retraits, fins de nomination, arrêts de partage et accès fermés qui ne disent pas quel est le dernier lot de chaque ordinateur écarté : on les redit
   * avec cette coupure. Les accès viennent après le reste, qui suffit souvent : fermer un accès parce que le projet n'est plus partagé l'ôterait pour de bon.
   */
  private missingCuts(state: TeamState, what: 'removals' | 'accesses'): TeamAct[] {
    const devices = new Map(state.listDevices().map((d) => [d.device.id, d]));
    const shared = new Set(state.listProjects().map(teamScopeKey));
    const cutAt = (scopes: readonly TeamScope[], counts: (deviceId: string) => boolean): TeamCut => this.cutAt(scopes, counts);
    const open = state.openCuts();
    const mayComplete = this.mayComplete(state);
    const acts = new Map<string, TeamAct>();
    for (const { deviceId, scope } of open) {
      const { device, removed } = devices.get(deviceId)!;
      const { memberId } = device;
      const theirs = (id: string): boolean => devices.get(id)?.device.memberId === memberId;
      if (removed) {
        if (what === 'removals' && mayComplete(device)) acts.set(deviceId, { kind: 'device-remove', deviceId, cut: cutAt(open.filter((c) => c.deviceId === deviceId).map((c) => c.scope), (id) => id === deviceId) });
      } else if (scope.kind === 'admins') {
        if (what === 'removals') acts.set(memberId, { kind: 'member-admin', memberId, admin: false, cut: cutAt([scope], theirs) });
      } else if (scope.kind !== 'team') {
        const project = { ...scope, kind: 'project' as const };
        const key = teamScopeKey(project);
        // La dernière règle remplace la précédente : elle cite donc le projet et ses temps, même si un seul manquait.
        const both: TeamScope[] = [project, { ...project, kind: 'time' }];
        if (what === 'accesses') acts.set(`${memberId} ${key}`, { kind: 'access-set', project, memberId, access: { kind: 'none' }, cut: cutAt(both, theirs) });
        else if (!shared.has(key)) acts.set(key, { kind: 'project-unshare', project, cut: cutAt(both, () => true) });
      }
    }
    return [...acts.values()].filter((act) => !('cut' in act) || Object.keys(act.cut).length > 0).slice(0, CUTS);
  }

  /** Retours avec une feuille de secours que cet ordinateur peut confirmer, au nom d'un administrateur : voir `listUnconfirmedReturns`. */
  confirmedReturns(after: readonly TeamAct[] = [], entered?: string): Extract<TeamAct, { kind: 'device-remove' }>[] {
    const state = this.state();
    const self = this.self();
    // Tant que l'équipe n'est pas entièrement lue (un envoi manquant ou abîmé dans le dossier partagé), il n'y a aucun retour à confirmer :
    // on attend un passage où tout est lu plutôt que de s'arrêter sur une erreur et de bloquer toute entrée (EQ-4).
    if (!state || !self) return [];
    const me = self.member_id;
    const isDone = (id: string): boolean => after.some((act) => act.kind === 'device-remove' && act.deviceId === id);
    const acts = state.listUnconfirmedReturns(entered).flatMap(({ memberId, deviceId }) => (memberId === me || isDone(deviceId) ? [] : [{ kind: 'device-remove' as const, deviceId, cut: {} }]));
    if (acts.length === 0) return [];
    // Refusé si la personne a été nommée avant celle d'ici : elle seule en décide.
    const { refused } = this.tryOut([...after, ...acts]);
    return acts.filter((_act, i) => !refused.includes(after.length + i)).slice(0, CUTS);
  }

  /**
   * Ordinateurs encore là qui n'en inscrivent plus : une base restaurée plusieurs fois les épuise, et rien ne partirait plus de la personne. L'inscription
   * redite est refusée comme telle, mais rend une part (`admittedDevices`).
   */
  private refills(state: TeamState): TeamAct[] {
    const { member_id: me, device_id: here } = this.self()!;
    if (!state.listMembers().some((m) => m.id === me && m.admin && !m.removed) || state.isSuspended(me, here)) return [];
    const { spent, refills } = this.admitted;
    const given = new Map(refills);
    return state
      .listDevices()
      .filter(({ device: { id, memberId }, removed }) => {
        const had = given.get(memberId) ?? 0;
        if (removed || !spent.has(id) || had >= REFILLS) return false;
        given.set(memberId, had + 1);
        return true;
      })
      .map(({ device }): TeamAct => ({ kind: 'device-add', device }))
      .slice(0, CUTS);
  }

  /**
   * Départ des règles de cette version (D-1206), redit pour les portées qu'aucun départ ne cite encore et que cet ordinateur lit. Un envoi pas encore
   * lisible n'attend que `START_WAIT_MS` : un seul ordinateur muet garderait sinon les anciennes règles à toute l'équipe.
   */
  private startRules(state: TeamState, isBehind: boolean): TeamAct[] {
    const { member_id: me, device_id: here } = this.self()!;
    if (!state.listMembers().some((m) => m.id === me && m.admin && !m.removed) || state.isSuspended(me, here)) return [];
    const { isStarted, unstarted, scopes } = state.scopesBeforeStart();
    const cut = this.cutAt(scopes, () => true);
    if (isStarted && Object.keys(cut).length === 0) return [];
    this.startDueAt ??= performance.now();
    return isBehind && performance.now() - this.startDueAt < START_WAIT_MS ? [] : rulesStart(cut, [...new Set([...unstarted, ...(RULES.edition > 1 ? [RULES.edition] : [])])]);
  }

  /** Derniers lots reçus ici dans ces portées. Une portée non suivie ici ne se cite pas : la dire vide effacerait le travail honnête. Qui la suit complétera. */
  private cutAt(scopes: readonly TeamScope[], counts: (deviceId: string) => boolean): TeamCut {
    const members = new Map(this.state()!.listDevices().map(({ device }) => [device.id, device.memberId]));
    return Object.fromEntries(
      scopes.map(teamScopeKey).flatMap((scope) => {
        const received = teamPort(this.s, 'log').received(scope);
        return received ? [[scope, boundedHeads(Object.fromEntries(Object.entries(received).filter(([id]) => counts(id))), (h) => h.seq, (id) => members.get(id))]] : [];
      }),
    );
  }
  /** Tout ce que cet ordinateur-ci a reçu de celui-là, projet par projet. */
  receivedFrom(deviceId: string): TeamCut {
    return this.cutAt(scopesOf(this.state()!).filter((scope) => scope.kind !== 'team'), (id) => id === deviceId);
  }
  /**
   * Coupure d'un ordinateur que la même personne avait déjà retiré, pour en rendre le travail : la suite a pu être écrite après, elle n'y est pas. Elle cite
   * tous ses projets, même tombés avec lui : aucun poste n'a ensuite à compléter, d'après ce qu'il a reçu depuis. `null` : cet ordinateur-ci a appris le
   * premier retrait avant d'avoir lu ce que l'autre avait déjà envoyé ; il effacerait du travail honnête que d'autres tiennent. `notStolen` : tout ce qui est
   * reçu ici au moment de la réponse ; `null` tant que ce qui était au dossier en apprenant le retrait n'est pas tout lu.
   */
  cutInTime(deviceId: string, notStolen = false): TeamCut | null {
    const state = this.state()!;
    const inTime = this.inTime(deviceId);
    const received = teamPort(this.s, 'log').heldFrom(deviceId);
    const projects = [...state.listProjects(), ...state.sharesToRestate(deviceId)];
    const cut: TeamCut = {};
    for (const scope of projects.flatMap((project) => [project, { ...project, kind: 'time' as const }]).map(teamScopeKey)) {
      const { head: known, after, isSure, isRead } = inTime(scope);
      const last = received[scope]?.[deviceId];
      if (notStolen ? !isRead || Math.max(last?.seq ?? 0, known?.seq ?? 0) < after : !isSure) return null;
      const head = notStolen && last && last.seq > (known?.seq ?? 0) ? last : known;
      cut[scope] = head ? { [deviceId]: head } : {};
    }
    return { ...this.cutAt([{ kind: 'admins' }], (id) => id === deviceId), ...cut };
  }
  /**
   * Dernier lot écrit à temps par un ordinateur que la même personne a retiré : ce qui était tenu ici en apprenant ce retrait, ou ce qu'il cite s'il va plus
   * loin. `isSure` : rien de plus n'était alors au dossier.
   */
  private inTime(deviceId: string): (scope: string) => { head: TeamHeads[string] | null; after: number; isSure: boolean; isRead: boolean } {
    const own = this.state()!.ownCutsOf(deviceId);
    const learnt = this.s.db
      .all<{ device_id: string; seq: number; held: string }>("SELECT device_id, seq, held FROM team_acts WHERE team_id = ? AND held <> '{}' ORDER BY n", this.self()!.team_id)
      .find((r) => own.some(({ by }) => by.deviceId === r.device_id && by.seq === r.seq));
    const held = learnt && (JSON.parse(learnt.held) as Record<string, Held>)[deviceId];
    return (scope) => {
      const mine = held?.then[scope]?.[deviceId];
      const isMine = mine !== undefined && teamPort(this.s, 'log').digestOf(scope, { deviceId, seq: mine.seq }) === mine.sha256;
      const heads = [...(isMine ? [mine] : []), ...own.flatMap((c) => c.cut[scope]?.[deviceId] ?? [])];
      const head = heads.sort((a, b) => b.seq - a.seq)[0] ?? null;
      return { head, after: held?.after?.[scope] ?? 0, isRead: held?.after !== null, isSure: held?.after != null && (head?.seq ?? 0) >= (held.after[scope] ?? 0) };
    };
  }
  /** Numéro du dernier lot qui a pu être écrit avant le premier retrait, projet par projet. */
  lastInTime(deviceId: string): (scope: string) => number {
    if (this.state()!.ownCutsOf(deviceId).length === 0) return () => 0;
    const inTime = this.inTime(deviceId);
    return (scope) => {
      const { head, after } = inTime(scope);
      return Math.max(head?.seq ?? 0, after);
    };
  }
  /** Le dossier vient d'être lu en entier : ce qui était déjà là en apprenant un retrait, et ce qui viendra plus tard, se distinguent désormais. */
  caughtUp(announced: readonly TeamHead[]): void {
    const teamId = this.self()?.team_id;
    if (teamId === undefined) return;
    for (const { n, held } of this.s.db.all<{ n: number; held: string }>("SELECT n, held FROM team_acts WHERE team_id = ? AND held LIKE '%\"after\":null%'", teamId)) {
      const known = JSON.parse(held) as Record<string, Held>;
      for (const [id, h] of Object.entries(known)) h.after ??= Object.fromEntries(announced.filter((a) => a.deviceId === id && a.scope !== 'team').map((a) => [a.scope, a.seq]));
      this.s.db.run('UPDATE team_acts SET held = ? WHERE n = ?', JSON.stringify(known), n);
    }
  }

  /** Parmi ces actes, ceux que les autres accepteraient et qui referment quelque chose : les autres reviendraient à chaque passage. */
  private useful(acts: readonly TeamAct[], after: readonly TeamAct[] = []): TeamAct[] {
    const count = (kept: readonly TeamAct[]): number => this.tryOut([...after, ...kept]).state.openCuts().length;
    let left = count([]);
    const kept: TeamAct[] = [];
    for (const act of acts) {
      const then = count([...kept, act]);
      if (then >= left) continue;
      kept.push(act);
      left = then;
    }
    return kept;
  }

  /**
   * Le seul lot d'une feuille de secours (`TeamState.isSheetLot`), fermé et signé d'ici avec ses clés : cet ordinateur entre, ceux que la personne a perdus
   * sortent, ses feuilles aussi, celle-ci en dernier. Il n'est pas écrit au registre : il se relira comme celui d'un autre ordinateur. Rend ses octets.
   */
  sheetLot(lost: readonly string[]): Buffer {
    const self = this.self()!;
    const state = this.state();
    const sheet = this.sheetIdentity();
    if (!state || !sheet) throw new PosError('CONFLICT', 'Cette feuille de secours ne peut pas servir pour l’instant. Rien n’a changé.', { reason: 'teamSheet' });
    const ring = this.ring();
    const device = deviceCard(this.identity(), self.member_id, self.device_label);
    const others = this.sheets().flatMap((d) => (d.memberId === self.member_id && d.id !== sheet.deviceId ? [d.id] : []));
    const out = [...lost, ...others, sheet.deviceId].map((deviceId): TeamAct => ({ kind: 'device-remove', deviceId, cut: {} }));
    // Aussi celles que l'équipe ne reconnaît pas, si elles ont fermé un lot lu ici (`dueKeyTurns`) : la plus récente d'abord.
    const usable = state.usableKeyId(TEAM);
    const known = new Set([...(usable === null ? [] : [usable]), ...[...state.keyIdsOf(TEAM)].reverse(), ...teamPort(this.s, 'log').closers('team')]);
    const turns = [...known].flatMap((keyId): KeyTurn[] => {
      const key = ring.get(TEAM, keyId);
      return key ? [{ kind: 'key-turn', scope: TEAM, keyId, for: [closeScopeKey({ keyId, key }, { teamId: self.team_id, scope: TEAM }, device)] }] : [];
    });
    const add: TeamAct = { kind: 'device-add', device };
    const acts = [add, ...out, ...turns].slice(0, TEAM_LIMITS.acts);
    const draft = teamPort(this.s, 'log').draft();
    const members = new Map(state.listDevices().map((d) => [d.device.id, d.device.memberId]));
    const stamp = formatHlc({ ...parseHlc(draft.stamp), node: sheet.deviceId });
    const seen = boundedHeads(draft.seen, (h) => h.seq, (id) => members.get(id));
    const after = this.stateOf(self, [...this.ops(), { deviceId: sheet.deviceId, seq: 1, stamp, seen, sha256: DRAFT, acts }]);
    const key = this.keyFor(state, after, acts, ring);
    if (!key || after.refusedActs.get(`${sheet.deviceId} 1`)?.length) throw new PosError('CONFLICT', 'L’équipe n’accepterait pas ce retour. Rien n’a changé.', { reason: 'teamSheet' });
    const header: TeamHeader = { format: TEAM_ENVELOPE_FORMAT, version: TEAM_ENVELOPE_VERSION, teamId: self.team_id, scope: TEAM, deviceId: sheet.deviceId, seq: 1, previous: null, stamp, seen, teamSeen: {}, keyId: key.keyId };
    const op = { id: randomUUID(), gestureId: randomUUID(), memberId: self.member_id, method: 'team.sheetUse', at: instantOf(stamp), schema: schemaOf(this.s.db), part: { n: 1, of: 1 }, rows: [], files: [], acts };
    return sealOp(sheet, header, op, key.key).bytes;
  }

  /** Le lot que ces actes donneraient, l'équipe qui en résulterait, et les places des actes refusés. Rien n'est écrit. */
  private tryOut(acts: readonly TeamAct[], opening = false): Plan {
    const self = this.self()!;
    const op: TeamActOp = { deviceId: self.device_id, ...teamPort(this.s, 'log').draft(), sha256: DRAFT, acts };
    const state = this.stateOf(opening ? { ...self, root: op.sha256 } : self, [...this.ops(), op]);
    return { op, state, refused: state.refusedActs.get(`${op.deviceId} ${op.seq}`) ?? [] };
  }
  /** Clés dues après ce lot. Un trousseau neuf reçoit les clés tirées : le geste peut encore être annulé. */
  private turnsFor({ op, state }: Plan): { turns: KeyTurn[]; ring: Keyring } {
    const identity = this.identity();
    const ring = this.freshRing(identity);
    const pending = teamPort(this.s, 'log').pending().acts((keyId) => ring.get(TEAM, keyId));
    const turns: KeyTurn[] = [];
    let wraps = 0;
    for (const turn of dueKeyTurns({ state, ops: [...this.ops(), op], ring, identity, memberId: this.self()!.member_id, closers: (scope) => teamPort(this.s, 'log').closers(teamScopeKey(scope)), pending: () => pending })) {
      wraps += turn.for.length;
      if (turns.length > 0 && (op.acts.length + turns.length >= TEAM_LIMITS.acts || wraps > WRAPS)) break;
      turns.push(turn);
    }
    return { turns, ring };
  }

  private write(method: string, { op, state }: Plan, { turns, ring }: { turns: readonly KeyTurn[]; ring: Keyring }): TeamActOp {
    const before = this.state();
    // Fermé avec la clé d'avant : qui est retiré par ce lot peut encore le lire, et l'apprendre. Le premier lot l'est avec la clé qu'il crée.
    const first = turns.find((t) => t.scope.kind === 'team');
    const drawn = first && ring.get(first.scope, first.keyId);
    const key = before ? this.keyFor(before, state, [...op.acts, ...turns], ring) : first && drawn ? { keyId: first.keyId, key: drawn } : null;
    if (!key) throw new PosError('CONFLICT', 'Les clés de l’équipe ne sont pas encore arrivées sur cet ordinateur. Réessayez après le prochain échange.', { reason: 'teamKeys' });
    const written = teamPort(this.s, 'log').write({ method, acts: [...op.acts, ...turns], memberId: this.self()!.member_id, identity: this.identity(), key });
    this.receive(written);
    return written;
  }
  /**
   * Clé de l'équipe pour un lot d'actes : la clé en service, sinon la plus récente tenue ici, le temps d'en remettre une neuve. Trois raisons d'en prendre
   * une plus ancienne, que d'autres tiennent peut-être encore : ils n'y liraient que ces actes, et des clés fermées.
   * - Ceux que ce lot écarte ou fait revenir doivent le lire. Un ordinateur qui revient n'a pas les clés tirées en son absence, et les reçoit ici.
   * - De même pour qui reçoit ici une clé et n'en tient que d'anciennes : admis pendant qu'un autre la changeait, ou quand deux administrateurs qui se sont
   *   retirés l'un l'autre ont chacun tiré la leur.
   * - Une clé tirée par quelqu'un que ce lot écarte n'est pas sûre : il a pu en remettre de fausses, et ceux qui les ont reçues doivent lire ce lot.
   */
  private keyFor(before: TeamState, after: TeamState, acts: readonly TeamAct[], ring: Keyring): ScopeKey | null {
    const present = new Set(after.listDevices().filter((d) => !d.removed).map((d) => d.device.id));
    const known = before.keyIdsOf(TEAM);
    const concerned = [
      ...before.listDevices().flatMap(({ device: { id }, removed }) => (removed && present.has(id) ? [id] : [])),
      ...acts.flatMap((act) => (act.kind === 'device-remove' ? [act.deviceId] : [])),
      ...acts.flatMap((act) => (act.kind === 'key-turn' ? act.for.map((w) => w.deviceId).filter((id) => known.some((keyId) => before.isHeldBy(TEAM, keyId, id))) : [])),
    ];
    const isSafe = (keyId: string): boolean => present.has(before.drawerOf(TEAM, keyId) ?? '');
    const isReadable = (keyId: string): boolean => concerned.every((id) => before.isHeldBy(TEAM, keyId, id));
    const held = known.filter((id) => ring.get(TEAM, id) !== null);
    const current = ring.current(before, TEAM)?.keyId;
    // La clé en service d'abord, puis les autres, de la plus récente à la plus ancienne.
    const choice = [...(current === undefined ? [] : [current]), ...held.reverse()];
    const keyId = choice.find((id) => isSafe(id) && isReadable(id)) ?? choice.find(isSafe) ?? choice[0];
    return keyId === undefined ? null : { keyId, key: ring.get(TEAM, keyId)! };
  }

  /**
   * Preuves de double qui attendent dans des lots que cet ordinateur ne peut pas juger, justement parce qu'il tient l'autre version : il les dépose à son tour,
   * et l'attente se lève. `found` : preuves réunies autrement. Rend vrai si un lot a été écrit.
   */
  adoptProofs(found: readonly TeamAct[] = []): boolean {
    if (this.s.inBatch || this.standing() !== 'in' || this.identityState().state !== 'ready') return false;
    const ring = this.ring();
    const forks = (acts: readonly TeamAct[]) => acts.flatMap((act) => (act.kind === 'device-forked' ? [act] : []));
    const at = ({ first: { header } }: Extract<TeamAct, { kind: 'device-forked' }>): string => `${teamScopeKey(header.scope)} ${header.deviceId}`;
    const pending = forks([...found, ...teamPort(this.s, 'log').pending().acts((keyId) => ring.get(TEAM, keyId)).map((p) => p.act)]);
    if (pending.length === 0) return false;
    const known = new Map<string, number>();
    for (const act of forks(this.ops().flatMap((op) => op.acts))) if (this.isProof(act)) known.set(at(act), Math.min(known.get(at(act)) ?? Infinity, act.first.header.seq));
    // La signature d'abord, une seule fois par preuve : une personne écartée peut en laisser des milliers de fausses.
    // Puis la plus ancienne de chaque ordinateur dans une portée de l'équipe, les autres n'y ajoutent rien : il pourrait sinon en écrire sans fin.
    const scopes = new Set(scopesOf(this.state()!).map(teamScopeKey));
    const first = new Map<string, (typeof pending)[number]>();
    for (const act of pending) {
      const { seq } = act.first.header;
      if (seq < Math.min(known.get(at(act)) ?? Infinity, first.get(at(act))?.first.header.seq ?? Infinity) && scopes.has(teamScopeKey(act.first.header.scope)) && this.isProof(act)) first.set(at(act), act);
    }
    let bytes = 0;
    const news = [...first.values()].slice(0, CUTS).filter((act) => (bytes += JSON.stringify(act).length) <= PROOF_BYTES);
    if (news.length === 0) return false;
    const { refused } = this.tryOut(news);
    const kept = news.filter((_, i) => !refused.includes(i));
    if (kept.length === 0) return false;
    this.s.tx(() => void this.commit('team.reportCopy', kept));
    return true;
  }
  private isProof({ first, second }: Extract<TeamAct, { kind: 'device-forked' }>): boolean {
    const key = JSON.stringify([this.signKeys.get(first.header.deviceId), first, second]);
    const id = createHash('sha256').update(key).digest('hex');
    let known = this.seals.get(id);
    if (known === undefined) this.seals.set(id, (known = first.header.deviceId === second.header.deviceId && first.header.seq === second.header.seq && teamScopeKey(first.header.scope) === teamScopeKey(second.header.scope) && sealDigest(first) !== sealDigest(second) && this.proofs(this.self()!.team_id).seals(first, second)));
    return known;
  }
}

/** Date logique en date ordinaire (temps universel). */
export const instantOf = (stamp: string): string => new Date(Number(stamp.slice(0, 15))).toISOString();
