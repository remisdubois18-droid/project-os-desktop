/**
 * L'équipe de cet Espace de travail, vue de cet ordinateur (D-533) : sa place, les actes reçus, l'état calculé, les clés, et l'écriture d'un lot
 * d'actes. Les règles viennent de `TeamState` (socle, D-531) ; rien n'en est recopié ici.
 *
 * Un geste est d'abord essayé à blanc : ce que les autres postes refuseraient est refusé ici, avant d'être écrit.
 */
import { PosError } from '../../../../core/contracts/errors';
import { TEAM_LIMITS, teamScopeKey, type TeamAct, type TeamCut, type TeamDevice, type TeamScope } from '../../../../core/contracts/team';
import { TeamState, type TeamActOp } from '../../../../core/team/acts';
import type { SecretStore } from '../../../app/secrets';
import { vaultLockedError } from '../../../app/secrets';
import type { WorkspaceSession } from '../../../workspace/session';
import { isDeviceCard, isSignedBy, teamProofs, type ReadEnvelope } from '../keys/envelope';
import { readIdentity, vaultOutOfService, type DeviceIdentity, type IdentityState } from '../keys/identity';
import { dueKeyTurns, Keyring, type KeyTurn, type ScopeKey } from '../keys/scope-keys';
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
  welcome: string;
}

/** Destinataires de clés dans un même lot (environ 230 octets chacun). Le reste part au passage suivant. */
const WRAPS = 10_000;
/** Retraits complétés d'un même lot. */
const CUTS = 100;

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

const refusal = (acts: readonly TeamAct[]): PosError => {
  const act = acts[0];
  if (act?.kind === 'member-admin' || act?.kind === 'member-remove' || act?.kind === 'device-remove') {
    return new PosError('FORBIDDEN', 'Seul un administrateur nommé avant cette personne peut faire ce changement. Rien n’a changé.', { reason: 'teamRank' });
  }
  return new PosError('FORBIDDEN', 'Votre place dans l’équipe ne permet pas ce geste. Rien n’a changé.', { reason: 'teamActs' });
};

export class Membership {
  private known: Known | null = null;
  private ringOf: { ops: readonly TeamActOp[]; deviceId: string; ring: Keyring } | null = null;
  private readonly signKeys = new Map<string, string>();

  constructor(
    private readonly s: WorkspaceSession,
    private readonly secrets: SecretStore,
  ) {}

  /* ---------------------------------------------------------------- Lecture */

  self(): TeamSelf | null {
    return this.s.db.get<TeamSelf>('SELECT * FROM team_self WHERE id = 1') ?? null;
  }

  private load(): Known {
    const self = this.self();
    const teamId = self?.team_id ?? '';
    const count = this.s.db.get<{ n: number; sha: string | null }>('SELECT count(*) AS n, (SELECT sha256 FROM team_acts WHERE team_id = ? ORDER BY n DESC LIMIT 1) AS sha FROM team_acts WHERE team_id = ?', teamId, teamId)!;
    const token = JSON.stringify([self?.team_id, self?.root, count.n, count.sha]);
    if (this.known?.token === token) return this.known;
    const ops = this.s.db
      .all<{ device_id: string; seq: number; sha256: string; stamp: string; seen: string; acts: string }>('SELECT * FROM team_acts WHERE team_id = ? ORDER BY n', teamId)
      .map((r): TeamActOp => ({ deviceId: r.device_id, seq: r.seq, sha256: r.sha256, stamp: r.stamp, seen: JSON.parse(r.seen), acts: JSON.parse(r.acts) }));
    this.signKeys.clear();
    if (self) {
      for (const act of ops.flatMap((op) => op.acts)) {
        if ((act.kind === 'open' || act.kind === 'device-add') && isDeviceCard(self.team_id, act.device)) this.signKeys.set(act.device.id, act.device.signKey);
      }
    }
    // Sans le lot d'ouverture, aucune équipe : un ordinateur tout juste admis ne l'a pas encore reçu.
    const state = self && ops.some((op) => op.sha256 === self.root) ? this.stateOf(self, ops) : null;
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
    return new TeamState(ops, { teamId: self.team_id, root: self.root }, teamProofs(self.team_id, (id) => this.signKeys.get(id) ?? null));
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
    const removers = this.removers(state);
    const present = new Set(state.listMembers().filter((m) => !m.removed).map((m) => m.id));
    const out = state.listDevices().filter((d) => d.removed && present.has(d.device.memberId)).map((d) => d.device);
    const rivals = out.filter((d) => out.some((o) => o.id !== d.id && o.memberId === d.memberId && removers.get(d.id)?.has(o.id) && removers.get(o.id)?.has(d.id)));
    return [...new Set(rivals.map((d) => d.memberId))].map((memberId) => rivals.filter((d) => d.memberId === memberId));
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
      return byOthers || ![...devices.values()].some((d) => d.device.memberId === memberId && !d.removed);
    };
  }

  /** Date (temps universel) du retrait de cet ordinateur ou de sa personne. */
  removedAt(): string | null {
    const self = this.self();
    if (!self) return null;
    const op = this.ops().find((o) => o.acts.some((act, i) => ((act.kind === 'member-remove' && act.memberId === self.member_id) || (act.kind === 'device-remove' && act.deviceId === self.device_id)) && !this.state()?.refusedActs.get(`${o.deviceId} ${o.seq}`)?.includes(i)));
    return op ? instantOf(op.stamp) : null;
  }

  identityState(): IdentityState {
    const self = this.self();
    return self ? readIdentity(this.secrets, self.team_id, self.device_id) : { state: 'none' };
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
    throw new PosError('VALIDATION', 'Les clés de l’équipe sont illisibles dans le coffre de cet ordinateur. Demandez un code d’invitation pour l’ajouter de nouveau.', { reason: 'teamVault' });
  }

  /** Clés de portée tenues ici. Demande le coffre ; en mémoire seulement. */
  ring(): Keyring {
    const { ops } = this.load();
    const identity = this.identity();
    if (this.ringOf?.ops !== ops || this.ringOf.deviceId !== identity.deviceId) this.ringOf = { ops, deviceId: identity.deviceId, ring: this.freshRing(identity) };
    return this.ringOf.ring;
  }
  private freshRing(identity: DeviceIdentity): Keyring {
    const ring = new Keyring();
    ring.learn(identity, JSON.parse(this.self()?.welcome ?? '[]') as KeyTurn[]);
    ring.learn(identity, this.ops().flatMap((op) => op.acts));
    return ring;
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
    const key = this.signKeys.get(seal.header.deviceId);
    return key === undefined ? 'unknown' : isSignedBy(seal, key) ? 'ok' : 'bad';
  }

  /* ---------------------------------------------------------------- Écriture */

  /**
   * Range un lot de la portée « équipe », signature et suite contrôlées, dans la transaction qui le garde. Tous y passent, même sans acte : le calcul de
   * l'équipe a besoin de la suite entière. Déjà là : sans effet.
   */
  receive(op: TeamActOp): void {
    this.s.db.run(
      'INSERT INTO team_acts (team_id, device_id, seq, sha256, stamp, seen, acts) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (team_id, device_id, seq) DO NOTHING',
      this.self()!.team_id, op.deviceId, op.seq, op.sha256, op.stamp, JSON.stringify(op.seen), JSON.stringify(op.acts),
    );
  }

  /** Retire les lots d'un ordinateur à partir de `from`, avant de ranger la version qui compte (`TeamState.wantedVersions`, `TeamLog.recover`). */
  drop(deviceId: string, from: number): void {
    this.s.db.run('DELETE FROM team_acts WHERE team_id = ? AND device_id = ? AND seq >= ?', this.self()!.team_id, deviceId, from);
  }

  /** Signe et range ces actes, avec les clés à remettre ou à changer à cause d'eux, en un seul lot. Dans la transaction en cours. */
  commit(method: string, acts: readonly TeamAct[]): { op: TeamActOp; state: TeamState } {
    if (this.standing() !== 'in') throw new PosError('CONFLICT', 'Cet ordinateur ne fait pas partie de l’équipe. Rien n’a changé.', { reason: 'teamOut' });
    const plan = this.tryOut(acts);
    if (plan.refused.length > 0) throw refusal(plan.refused.map((i) => acts[i]!));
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
   */
  settle(): boolean {
    if (this.s.inBatch || this.standing() !== 'in' || this.identityState().state !== 'ready') return false;
    return this.s.tx(() => {
      const removals = this.useful(this.missingCuts(this.state()!, 'removals'));
      const acts = [...removals, ...this.useful(this.missingCuts(this.tryOut(removals).state, 'accesses'), removals)];
      const plan = this.tryOut(acts);
      const due = this.turnsFor(plan);
      if (acts.length + due.turns.length === 0) return false;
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
    const log = teamPort(this.s, 'log');
    // Une portée non suivie ici ne se cite pas : la dire vide effacerait le travail honnête. Qui la suit complétera.
    const cutAt = (scopes: readonly TeamScope[], counts: (deviceId: string) => boolean): TeamCut =>
      Object.fromEntries(
        scopes.map(teamScopeKey).flatMap((scope) => {
          const received = log.received(scope);
          return received ? [[scope, Object.fromEntries(Object.entries(received).filter(([id]) => counts(id)))]] : [];
        }),
      );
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

  /** Le lot que ces actes donneraient, l'équipe qui en résulterait, et les places des actes refusés. Rien n'est écrit. */
  private tryOut(acts: readonly TeamAct[], opening = false): Plan {
    const self = this.self()!;
    const op: TeamActOp = { deviceId: self.device_id, ...teamPort(this.s, 'log').draft(), sha256: 'à venir', acts };
    const state = this.stateOf(opening ? { ...self, root: op.sha256 } : self, [...this.ops(), op]);
    return { op, state, refused: state.refusedActs.get(`${op.deviceId} ${op.seq}`) ?? [] };
  }
  /** Clés dues après ce lot. Un trousseau neuf reçoit les clés tirées : le geste peut encore être annulé. */
  private turnsFor({ op, state }: Plan): { turns: KeyTurn[]; ring: Keyring } {
    const identity = this.identity();
    const ring = this.freshRing(identity);
    const turns: KeyTurn[] = [];
    let wraps = 0;
    for (const turn of dueKeyTurns({ state, ops: [...this.ops(), op], ring, identity, memberId: this.self()!.member_id })) {
      wraps += turn.for.length;
      if (turns.length > 0 && (op.acts.length + turns.length >= TEAM_LIMITS.acts || wraps > WRAPS)) break;
      turns.push(turn);
    }
    return { turns, ring };
  }

  private write(method: string, { op }: Plan, { turns, ring }: { turns: readonly KeyTurn[]; ring: Keyring }): TeamActOp {
    const before = this.state();
    // Fermé avec la clé d'avant : qui est retiré par ce lot peut encore le lire, et l'apprendre. Le premier lot l'est avec la clé qu'il crée.
    const first = turns.find((t) => t.scope.kind === 'team');
    const drawn = first && ring.get(first.scope, first.keyId);
    const key = before ? this.lastHeld(before, ring) : first && drawn ? { keyId: first.keyId, key: drawn } : null;
    if (!key) throw new PosError('CONFLICT', 'Les clés de l’équipe ne sont pas encore arrivées sur cet ordinateur. Réessayez après le prochain échange.', { reason: 'teamKeys' });
    const written = teamPort(this.s, 'log').write({ method, acts: [...op.acts, ...turns], memberId: this.self()!.member_id, identity: this.identity(), key });
    this.receive(written);
    return written;
  }
  /** Clé de l'équipe pour un lot d'actes : la clé en service, sinon la plus récente tenue ici, le temps d'en remettre une neuve. */
  private lastHeld(state: TeamState, ring: Keyring): ScopeKey | null {
    const scope = { kind: 'team' } as const;
    const current = ring.current(state, scope);
    if (current) return current;
    const keyId = state.keyIdsOf(scope).findLast((id) => ring.get(scope, id) !== null);
    return keyId === undefined ? null : { keyId, key: ring.get(scope, keyId)! };
  }
}

/** Date logique en date ordinaire (temps universel). */
export const instantOf = (stamp: string): string => new Date(Number(stamp.slice(0, 15))).toISOString();
