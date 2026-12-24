/** Une équipe écrite lot par lot, où chacun ne dit avoir reçu que ce qu'il veut bien dire (D-545). */
import type { TeamAct, TeamDevice, TeamHeads, TeamSeal, TeamSeen } from '../../src/core/contracts/team';
import { TeamState, type TeamActOp } from '../../src/core/team/acts';

export const ROOT = 'racine';
export const PROOFS = { device: (d: TeamDevice) => d.proof === `ok ${d.id} ${d.memberId}`, seals: () => true };
export const deviceOf = (id: string, memberId: string): TeamDevice => ({ id, memberId, label: id, signKey: id, exchangeKey: id, proof: `ok ${id} ${memberId}` });
export const remove = (memberId: string): TeamAct => ({ kind: 'member-remove', memberId, cut: {} });
export const removeDevice = (deviceId: string): TeamAct => ({ kind: 'device-remove', deviceId, cut: {} });
export const demote = (memberId: string): TeamAct => ({ kind: 'member-admin', memberId, admin: false, cut: {} });
export const invite = (id: string, admin = false): TeamAct[] => [{ kind: 'member-add', member: { id, name: id, personId: null, admin } }, { kind: 'device-add', device: deviceOf(`d-${id}`, id) }];
export const forked = (deviceId: string, seq: number): TeamAct => {
  const seal = (data: string) => ({ header: { teamId: 't', deviceId, seq, scope: { kind: 'team' } }, iv: 'i', tag: 't', data, signature: data }) as unknown as TeamSeal;
  return { kind: 'device-forked', first: seal('x'), second: seal('y') };
};

export class Histoire {
  ops: TeamActOp[] = [];
  private readonly said = new Map<string, TeamSeen>();
  private clock = 1000;

  /** `ana` crée l'équipe. */
  constructor() {
    this.write('d-ana', [{ kind: 'open', name: 'Équipe', member: { id: 'ana', name: 'ana', personId: null, admin: true }, device: deviceOf('d-ana', 'ana') }], { sha256: ROOT });
  }
  write(deviceId: string, acts: readonly TeamAct[], extra: Partial<Pick<TeamActOp, 'stamp' | 'sha256'>> = {}): TeamActOp {
    const seq = this.lastOf(deviceId) + 1;
    const seen: TeamHeads = Object.fromEntries(Object.entries(this.said.get(deviceId) ?? {}).filter(([id]) => id !== deviceId).map(([id, n]) => [id, { seq: n, sha256: this.op(id, n).sha256 }]));
    const op: TeamActOp = { deviceId, seq, sha256: `${deviceId}-${seq}`, stamp: `${String((this.clock += 1)).padStart(6, '0')} ${deviceId}`, seen, acts, ...extra };
    this.ops.push(op);
    return op;
  }
  lastOf(deviceId: string): number {
    return this.ops.filter((o) => o.deviceId === deviceId).length;
  }
  op(deviceId: string, seq: number): TeamActOp {
    return this.ops.find((o) => o.deviceId === deviceId && o.seq === seq)!;
  }
  /** Ces ordinateurs reçoivent tout ce qui existe. */
  sync(...deviceIds: string[]): this {
    return this.learn(deviceIds, this.ops);
  }
  /** Ces ordinateurs reçoivent ces lots, et tout ce qu'avaient reçu leurs auteurs : un lot ne se lit pas avant ceux qu'il cite. */
  learn(deviceIds: readonly string[], ops: readonly TeamActOp[]): this {
    for (const id of deviceIds) {
      const said = { ...this.said.get(id) };
      for (const op of ops) for (const [d, n] of [...Object.entries(op.seen).map(([x, h]) => [x, h.seq] as const), [op.deviceId, op.seq] as const]) said[d] = Math.max(said[d] ?? 0, n);
      this.said.set(id, said);
    }
    return this;
  }
  /** Cet ordinateur ne dit plus connaître que ce que citent déjà ses lots, ou ceux qui l'ont inscrit. */
  forget(deviceId: string): this {
    this.said.set(deviceId, {});
    const last = this.lastOf(deviceId);
    const entry = this.ops.filter((o) => o.acts.some((a) => a.kind === 'device-add' && a.device.id === deviceId)).slice(0, 1);
    return this.learn([deviceId], last > 0 ? [this.op(deviceId, last)] : entry);
  }
  /** Tout ce qui existe, sauf ce lot et ce qui en découle : ce que dit avoir reçu quelqu'un qui le tait. */
  syncWithout(deviceId: string, ...hidden: readonly TeamActOp[]): this {
    const knows = (op: TeamActOp): boolean => hidden.some((h) => (op.deviceId === h.deviceId ? op.seq >= h.seq : (op.seen[h.deviceId]?.seq ?? 0) >= h.seq));
    return this.learn([deviceId], this.ops.filter((op) => op.deviceId !== deviceId && !knows(op)));
  }
  /** `by` invite cette personne, qui reçoit tout ; tous les autres ordinateurs aussi. */
  join(by: string, id: string, admin = false): this {
    this.write(by, invite(id, admin));
    return this.sync(...this.devices());
  }
  /** Second ordinateur d'une personne. */
  second(by: string, memberId: string, id = `d-${memberId}2`): this {
    this.write(by, [{ kind: 'device-add', device: deviceOf(id, memberId) }]);
    return this.sync(...this.devices());
  }
  devices(): string[] {
    return this.ops.flatMap((op) => op.acts.flatMap((act) => (act.kind === 'open' || act.kind === 'device-add' ? [act.device.id] : [])));
  }
  state(ops: readonly TeamActOp[] = this.ops): TeamState {
    return new TeamState(ops, { teamId: 't', root: ROOT }, PROOFS);
  }
}

/** `*` : administrateur ; `-` : sorti ; `?` : en litige. */
export function people(state: TeamState): string {
  const parties = new Set(state.listDisputes().flatMap((d) => d.parties));
  return state.listMembers().map((m) => `${m.id}${m.admin ? '*' : ''}${m.removed ? '-' : ''}${parties.has(m.id) ? '?' : ''}`).sort().join(' ');
}
export const picture = (state: TeamState): string =>
  JSON.stringify([people(state), state.listDevices(), state.listProfiles(), state.listProjects(), [...state.refusedActs].sort(), [...state.pendingActs].sort(), state.openCuts(), state.listDisputes().map((d) => [d.parties, [...d.voters].sort(), d.removals.map((r) => [r.deviceId, r.seq, r.target, r.device]).sort()])]);

/** Tirage reproductible. */
export const dice = (seed: number): ((n: number) => number) => {
  let x = (seed * 7919) % 2147483647 || 1;
  return (n) => {
    x = (x * 48271) % 2147483647;
    return Math.floor((x / 2147483647) * n);
  };
};
