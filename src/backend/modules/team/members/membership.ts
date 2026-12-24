/**
 * L'équipe de cet Espace de travail, vue de cet ordinateur (D-533) : sa place, les actes reçus, l'état calculé, les clés, et l'écriture d'un lot
 * d'actes. Les règles viennent de `TeamState` (socle, D-531) ; rien n'en est recopié ici.
 *
 * Un geste est d'abord essayé à blanc : ce que les autres postes refuseraient est refusé ici, avant d'être écrit.
 */
import { PosError } from '../../../../core/contracts/errors';
import { teamScopeKey, type TeamAct, type TeamCut, type TeamHead } from '../../../../core/contracts/team';
import { TeamState, type TeamActOp } from '../../../../core/team/acts';
import type { SecretStore } from '../../../app/secrets';
import { vaultLockedError } from '../../../app/secrets';
import type { WorkspaceSession } from '../../../workspace/session';
import { isDeviceCard, isSignedBy, teamProofs, type ReadEnvelope } from '../keys/envelope';
import { readIdentity, type DeviceIdentity, type IdentityState } from '../keys/identity';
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
  return new PosError('FORBIDDEN', 'Vos droits dans l’équipe ne permettent pas ce geste. Rien n’a changé.', { reason: 'teamActs' });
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
    const count = this.s.db.get<{ n: number; sha: string | null }>('SELECT count(*) AS n, (SELECT sha256 FROM team_acts ORDER BY n DESC LIMIT 1) AS sha FROM team_acts')!;
    const token = JSON.stringify([self?.team_id, self?.root, count.n, count.sha]);
    if (this.known?.token === token) return this.known;
    const ops = this.s.db
      .all<{ device_id: string; seq: number; sha256: string; stamp: string; seen: string; acts: string }>('SELECT * FROM team_acts ORDER BY n')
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

  /** Range un lot de la portée « équipe » reçu, signature et suite contrôlées. Dans la transaction qui le garde. Déjà là : sans effet. */
  receive(op: TeamActOp): void {
    if (op.acts.length === 0) return;
    this.s.db.run(
      'INSERT INTO team_acts (device_id, seq, sha256, stamp, seen, acts) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (device_id, seq) DO NOTHING',
      op.deviceId, op.seq, op.sha256, op.stamp, JSON.stringify(op.seen), JSON.stringify(op.acts),
    );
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
   * Après une réception : complète les retraits à qui il manque une coupure, change et remet les clés dues. `heads` : ce que le transport annonce.
   * Rend vrai si un lot est à envoyer. Coffre verrouillé, ou opération en plusieurs étapes en cours : ne fait rien, ce sera pour un passage suivant.
   */
  settle(heads: readonly TeamHead[]): boolean {
    if (this.s.inBatch || this.standing() !== 'in' || this.identityState().state !== 'ready') return false;
    return this.s.tx(() => {
      const acts = this.missingCuts(heads);
      let plan = this.tryOut(acts);
      // Un acte refusé, ou qui ne referme rien (retrait contesté entre deux ordinateurs d'une même personne), reviendrait à chaque passage.
      const open = new Set(plan.state.openCuts().map((c) => `${c.deviceId} ${teamScopeKey(c.scope)}`));
      const useful = acts.filter((act, i) => !plan.refused.includes(i) && !(act.kind === 'device-remove' && Object.keys(act.cut).some((scope) => open.has(`${act.deviceId} ${scope}`))));
      if (useful.length < acts.length) plan = this.tryOut(useful);
      const due = this.turnsFor(plan);
      if (useful.length + due.turns.length === 0) return false;
      this.write('team.settle', plan, due);
      return true;
    });
  }

  private missingCuts(heads: readonly TeamHead[]): TeamAct[] {
    const state = this.state()!;
    const devices = new Map(state.listDevices().map((d) => [d.device.id, d]));
    const cutAt = (deviceIds: readonly string[], scopes: readonly string[]): TeamCut =>
      Object.fromEntries(scopes.map((scope) => [scope, Object.fromEntries(heads.filter((h) => h.scope === scope && deviceIds.includes(h.deviceId)).map((h) => [h.deviceId, { seq: h.seq, sha256: h.sha256 }]))]));
    const open = state.openCuts();
    const removed = [...new Set(open.map((c) => c.deviceId))].filter((id) => devices.get(id)!.removed);
    const removals = removed.map((deviceId): TeamAct => ({ kind: 'device-remove', deviceId, cut: cutAt([deviceId], open.filter((c) => c.deviceId === deviceId).map((c) => teamScopeKey(c.scope))) }));
    const accesses = new Map<string, TeamAct>();
    for (const { deviceId, scope } of open) {
      const { device, removed: out } = devices.get(deviceId)!;
      if (out || scope.kind === 'team' || scope.kind === 'admins') continue;
      const project = { ...scope, kind: 'project' as const };
      const theirs = [...devices.values()].filter((d) => d.device.memberId === device.memberId).map((d) => d.device.id);
      // Un nouvel accès remplace le précédent : il cite donc le projet et ses temps, même si un seul manquait.
      accesses.set(`${device.memberId} ${teamScopeKey(project)}`, { kind: 'access-set', project, memberId: device.memberId, access: { kind: 'none' }, cut: cutAt(theirs, [teamScopeKey(project), teamScopeKey({ ...project, kind: 'time' })]) });
    }
    return [...removals, ...accesses.values()];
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
    return { turns: dueKeyTurns({ state, ops: [...this.ops(), op], ring, identity, memberId: this.self()!.member_id }), ring };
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
