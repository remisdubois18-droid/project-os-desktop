/**
 * Équipe d'essai (D-535) : le vrai état de l'équipe (`TeamState`), sans clés ni échanges. Une administratrice, Ana, et la personne de cet ordinateur ;
 * les lots de cette personne sont jugés avant leur validation, comme le fera le relevé du produit (D-532).
 */
import { teamScopeKey, type TeamAccess, type TeamAct, type TeamDevice, type TeamProjectScope, type TeamScope } from '../../src/core/contracts/team';
import type { TeamProfileCells } from '../../src/core/team/profiles';
import { TeamState, type TeamActOp } from '../../src/core/team/acts';
import { checkOwnLots } from '../../src/backend/modules/team/rights/gate';
import { provideTeam, type TeamHere } from '../../src/backend/modules/team/rights/port';
import type { WorkspaceSession } from '../../src/backend/workspace/session';
import { DEVICE, startCapture, takeLots } from './droits-releve';

export const ANA = '00000000-0000-4000-8000-0000000000a1';
export const BO = '00000000-0000-4000-8000-0000000000b1';
export const MY_DEVICE = '00000000-0000-4000-8000-000000000002';
export const BO_DEVICE = '00000000-0000-4000-8000-000000000003';
const ROOT = 'f'.repeat(64);

const device = (id: string, memberId: string): TeamDevice => ({ id, memberId, label: id, signKey: id, exchangeKey: id, proof: 'ok' });
export const scopeOf = (projectId: string, by = DEVICE): TeamProjectScope => ({ kind: 'project', id: projectId, by });

export class TeamStory {
  readonly ops: TeamActOp[] = [];
  readonly me: string;
  /** Lots déjà reçus de chaque ordinateur, dans chaque projet. */
  received = 7;
  private profiles = 0;
  constructor(private readonly session: WorkspaceSession, o: { admin?: boolean } = {}) {
    this.me = session.actor.id;
    this.write(DEVICE, [{ kind: 'open', name: 'Équipe', member: { id: ANA, name: 'Ana', personId: null, admin: true }, device: device(DEVICE, ANA) }]);
    this.write(DEVICE, [
      { kind: 'member-add', member: { id: this.me, name: 'Moi', personId: null, admin: o.admin ?? false } },
      { kind: 'device-add', device: device(MY_DEVICE, this.me) },
      { kind: 'member-add', member: { id: BO, name: 'Bo', personId: null, admin: false } },
      { kind: 'device-add', device: device(BO_DEVICE, BO) },
    ]);
    provideTeam(session, () => this.here);
  }

  /** Un lot d'un ordinateur qui a reçu tout ce qui précède. */
  write(deviceId: string, acts: readonly TeamAct[]): void {
    this.ops.push(this.op(deviceId, acts));
  }

  get state(): TeamState {
    return this.stateOf(this.ops);
  }

  get here(): TeamHere {
    return {
      state: this.state,
      memberId: this.me,
      deviceId: MY_DEVICE,
      nextRef: (scope: TeamScope) => ({ deviceId: MY_DEVICE, seq: scope.kind === 'team' ? this.seqOf(MY_DEVICE) + 1 : 50, scope, teamSeen: Object.fromEntries(this.ops.map((o) => [o.deviceId, this.seqOf(o.deviceId)])) }),
      received: () => Object.fromEntries([DEVICE, MY_DEVICE, BO_DEVICE].map((id) => [id, { seq: this.received, sha256: 'b'.repeat(64) }])),
      preview: (acts) => this.stateOf([...this.ops, this.op(MY_DEVICE, acts)]),
      act: (acts) => {
        const op = this.op(MY_DEVICE, acts);
        if (this.stateOf([...this.ops, op]).refusedActs.has(`${op.deviceId} ${op.seq}`)) throw new Error('Acte que les autres ordinateurs refuseraient.');
        this.ops.push(op);
      },
    };
  }

  /** Ana partage un projet et donne cet accès à la personne de cet ordinateur. */
  share(projectId: string, access: TeamProfileCells | 'owner' | 'none'): void {
    const scope = scopeOf(projectId);
    if (!this.state.listProjects().some((p) => teamScopeKey(p) === teamScopeKey(scope))) this.write(DEVICE, [{ kind: 'project-share', project: scope }]);
    this.write(DEVICE, this.accessActs(scope, access));
  }

  profile(name: string, cells: TeamProfileCells): string {
    const id = `00000000-0000-4000-8000-${String((this.profiles += 1)).padStart(12, '0')}`;
    this.write(DEVICE, [{ kind: 'profile-set', profile: { id, name, cells }, cut: {} }]);
    return id;
  }

  /** Juge désormais chaque transaction de l'Espace de travail avant sa validation. */
  guard(): this {
    const db = this.session.db;
    startCapture(db);
    const check = (): void => {
      const { lots, facts } = takeLots(db);
      const shared = new Set(this.state.listProjects().map((p) => p.id));
      checkOwnLots(this.session, lots.filter((l) => shared.has((l.scope as TeamProjectScope).id)), () => facts);
    };
    const transaction = db.transaction.bind(db);
    db.transaction = (fn) => (db.inTransaction ? transaction(fn) : transaction(() => { const r = fn(); check(); return r; }));
    const commit = db.commit.bind(db);
    db.commit = () => { check(); commit(); };
    return this;
  }

  private accessActs(scope: TeamProjectScope, access: TeamProfileCells | 'owner' | 'none'): TeamAct[] {
    const give = (a: TeamAccess): TeamAct => ({ kind: 'access-set', project: scope, memberId: this.me, access: a, cut: {} });
    if (access === 'owner' || access === 'none') return [give({ kind: access })];
    return [give({ kind: 'profile', profileId: this.profile(`Profil ${this.profiles + 1}`, access) })];
  }

  private op(deviceId: string, acts: readonly TeamAct[]): TeamActOp {
    const seq = this.seqOf(deviceId) + 1;
    const seen = Object.fromEntries([...new Set(this.ops.map((o) => o.deviceId))].filter((id) => id !== deviceId).map((id) => [id, { seq: this.seqOf(id), sha256: `${id}-${this.seqOf(id)}` }]));
    return { deviceId, seq, sha256: this.ops.length === 0 ? ROOT : `${deviceId}-${seq}`, stamp: String(this.ops.length + 100).padStart(6, '0'), seen, acts };
  }
  private seqOf(deviceId: string): number {
    return this.ops.filter((o) => o.deviceId === deviceId).length;
  }
  private stateOf(ops: readonly TeamActOp[]): TeamState {
    return new TeamState(ops, { teamId: 't', root: ROOT }, { device: () => true, seals: () => true });
  }
}
