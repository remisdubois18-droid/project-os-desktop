/** D-531 : qui fait partie de l'équipe et avec quels droits, calculé depuis l'ensemble des lots reçus. */
import { describe, expect, it } from 'vitest';
import type { TeamAct, TeamDevice, TeamProjectScope, TeamScope, TeamSeal, TeamSeen } from '../../src/core/contracts/team';
import { TeamState, type TeamActOp } from '../../src/core/team/acts';

const PROOFS = { device: (d: TeamDevice) => d.proof === `ok ${d.id} ${d.memberId}`, seals: () => true };
const ROOT = 'racine';
const device = (id: string, memberId: string): TeamDevice => ({ id, memberId, label: id, signKey: id, exchangeKey: id, proof: `ok ${id} ${memberId}` });
const member = (id: string, admin = false) => ({ id, name: id, personId: null, admin });
const share = (id: string, by: string): TeamProjectScope => ({ kind: 'project', id, by });

/** Une équipe écrite à la main : chaque ordinateur ne connaît que ce qu'on lui a remis. */
class Story {
  ops: TeamActOp[] = [];
  private readonly seen = new Map<string, TeamSeen>();
  private clock = 100;
  constructor() {
    this.write('d-ana', [{ kind: 'open', name: 'Équipe', member: member('ana', true), device: device('d-ana', 'ana') }], { sha256: ROOT });
  }
  write(deviceId: string, acts: TeamAct[], extra: { stamp?: string; sha256?: string } = {}): TeamActOp {
    const seq = this.ops.filter((o) => o.deviceId === deviceId).length + 1;
    const { [deviceId]: _own, ...seen } = this.seen.get(deviceId) ?? {};
    const op = { deviceId, seq, sha256: `${deviceId}-${seq}`, stamp: String((this.clock += 1)).padStart(6, '0'), seen, acts, ...extra };
    this.ops.push(op);
    return op;
  }
  /** Tous ces ordinateurs reçoivent tout ce qui existe. */
  sync(...deviceIds: string[]): this {
    for (const id of deviceIds) this.seen.set(id, this.now());
    return this;
  }
  now(): TeamSeen {
    return Object.fromEntries(this.ops.map((o) => [o.deviceId, this.ops.filter((x) => x.deviceId === o.deviceId).length]));
  }
  join(by: string, id: string, admin = false): this {
    this.write(by, [{ kind: 'member-add', member: member(id, admin) }, { kind: 'device-add', device: device(`d-${id}`, id) }]);
    return this.sync(`d-${id}`, by);
  }
  state(ops: TeamActOp[] = this.ops): TeamState {
    return new TeamState(ops, ROOT, PROOFS);
  }
  judge(deviceId: string, seq: number, scope: TeamScope, teamSeen: TeamSeen = this.now()) {
    return this.state().judge({ deviceId, seq, scope, teamSeen });
  }
}
const names = (state: TeamState) => state.listMembers().map((m) => `${m.id}${m.admin ? '*' : ''}${m.removed ? '-' : ''}`).sort();
const picture = (state: TeamState) => JSON.stringify([names(state), state.listDevices(), state.listProfiles(), state.listProjects(), [...state.refusedActs]]);

describe('ouverture', () => {
  it('ne part que du lot cité par l’invitation', () => {
    const s = new Story();
    expect(names(s.state())).toEqual(['ana*']);
    expect(() => new TeamState(s.ops, 'autre', PROOFS)).toThrow(/introuvable/);
  });
  it('une seconde ouverture ne fait rien', () => {
    const s = new Story().join('d-ana', 'bo');
    s.write('d-bo', [{ kind: 'open', name: 'Autre', member: member('eve', true), device: device('d-eve', 'eve') }]);
    expect(names(s.state())).toEqual(['ana*', 'bo']);
    expect(s.state().name).toBe('Équipe');
  });
});

describe('qui peut quoi', () => {
  it('un membre n’invite, ne nomme et ne retire personne', () => {
    const s = new Story().join('d-ana', 'bo').join('d-ana', 'cy');
    s.write('d-bo', [{ kind: 'member-add', member: member('eve') }, { kind: 'member-admin', memberId: 'bo', admin: true, cut: {} }, { kind: 'member-remove', memberId: 'cy', cut: {} }, { kind: 'profile-set', profile: { id: 'p', name: 'x', cells: {} }, cut: {} }]);
    expect(names(s.state())).toEqual(['ana*', 'bo', 'cy']);
    expect(s.state().refusedActs.get('d-bo 1')).toEqual([0, 1, 2, 3]);
  });
  it('un membre ajoute son second ordinateur, jamais celui d’un autre ni sans preuve', () => {
    const s = new Story().join('d-ana', 'bo');
    s.write('d-bo', [{ kind: 'device-add', device: device('d-bo2', 'bo') }, { kind: 'device-add', device: device('d-faux', 'ana') }, { kind: 'device-add', device: { ...device('d-ana', 'bo'), proof: 'volée' } }]);
    expect(s.state().listDevices().map((d) => [d.device.id, d.device.memberId])).toEqual([['d-ana', 'ana'], ['d-bo', 'bo'], ['d-bo2', 'bo']]);
  });
  it('un administrateur n’ajoute pas d’ordinateur à quelqu’un de rang supérieur', () => {
    const s = new Story().join('d-ana', 'bo', true);
    s.write('d-bo', [{ kind: 'device-add', device: device('d-faux', 'ana') }]);
    expect(s.state().listDevices()).toHaveLength(2);
  });
});

describe('retraits', () => {
  it('deux retraits croisés : le plus ancien administrateur reste, même si l’autre antidate', () => {
    for (const stamp of ['000105', '999999']) {
      const s = new Story().join('d-ana', 'bo', true);
      s.write('d-ana', [{ kind: 'member-remove', memberId: 'bo', cut: {} }]);
      s.write('d-bo', [{ kind: 'member-remove', memberId: 'ana', cut: {} }], { stamp });
      expect(names(s.state())).toEqual(['ana*', 'bo-']);
    }
  });
  it('un administrateur retiré : ce qu’il a fait avant reste, ce qu’il fait après ne compte pas', () => {
    const s = new Story().join('d-ana', 'bo', true);
    s.write('d-bo', [{ kind: 'member-add', member: member('cy') }]);
    s.sync('d-ana');
    s.write('d-ana', [{ kind: 'member-remove', memberId: 'bo', cut: {} }]);
    s.write('d-bo', [{ kind: 'member-add', member: member('eve', true) }]);
    expect(names(s.state())).toEqual(['ana*', 'bo-', 'cy']);
  });
  it('un administrateur en chaîne tombe avec l’acte qui l’a nommé', () => {
    const s = new Story().join('d-ana', 'bo', true);
    s.write('d-ana', [{ kind: 'member-remove', memberId: 'bo', cut: {} }]);
    s.join('d-bo', 'eve', true);
    s.write('d-eve', [{ kind: 'member-add', member: member('zoe') }]);
    expect(names(s.state())).toEqual(['ana*', 'bo-']);
  });
  it('deux ordinateurs d’une même personne se retirent l’un l’autre : les deux sortent', () => {
    const s = new Story().join('d-ana', 'bo');
    s.write('d-bo', [{ kind: 'device-add', device: device('d-bo2', 'bo') }]);
    s.sync('d-bo2');
    s.write('d-bo', [{ kind: 'device-remove', deviceId: 'd-bo2', cut: {} }]);
    s.write('d-bo2', [{ kind: 'device-remove', deviceId: 'd-bo', cut: {} }]);
    expect(s.state().listDevices().filter((d) => d.removed).map((d) => d.device.id)).toEqual(['d-bo', 'd-bo2']);
    expect(names(s.state())).toEqual(['ana*', 'bo']);
  });
  it('une nomination retirée puis tentée à nouveau par un rang inférieur ne passe pas', () => {
    const s = new Story().join('d-ana', 'bo', true).join('d-ana', 'cy', true);
    s.write('d-ana', [{ kind: 'member-admin', memberId: 'bo', admin: false, cut: {} }]);
    s.sync('d-cy');
    s.write('d-cy', [{ kind: 'member-admin', memberId: 'bo', admin: true, cut: {} }]);
    expect(names(s.state())).toEqual(['ana*', 'bo', 'cy*']);
    s.write('d-cy', [{ kind: 'member-remove', memberId: 'bo', cut: {} }]);
    expect(names(s.state())).toEqual(['ana*', 'bo-', 'cy*']);
  });
});

describe('actes d’un rang supérieur sur ce qu’un rang inférieur a créé', () => {
  it('retirer un membre, retirer un ordinateur, nommer un administrateur', () => {
    const s = new Story().join('d-ana', 'bo', true).join('d-bo', 'cy').join('d-bo', 'dan').join('d-bo', 'eli');
    s.sync('d-ana');
    s.write('d-ana', [{ kind: 'member-remove', memberId: 'cy', cut: {} }, { kind: 'device-remove', deviceId: 'd-dan', cut: {} }, { kind: 'member-admin', memberId: 'eli', admin: true, cut: {} }]);
    s.sync('d-eli');
    s.write('d-eli', [{ kind: 'member-add', member: member('fay') }]);
    expect(names(s.state())).toEqual(['ana*', 'bo*', 'cy-', 'dan', 'eli*', 'fay']);
    expect(s.state().listDevices().filter((d) => d.removed).map((d) => d.device.id)).toEqual(['d-cy', 'd-dan']);
    expect(s.state().refusedActs.size).toBe(0);
  });
});

describe('projets', () => {
  const P = share('p1', 'd-bo');
  const key = 'project.p1.d-bo';
  const shared = () => {
    const s = new Story().join('d-ana', 'bo').join('d-ana', 'cy');
    s.write('d-ana', [{ kind: 'profile-set', profile: { id: 'contrib', name: 'Contributeur', cells: { taches: 'edit' } }, cut: {} }]);
    s.sync('d-bo');
    s.write('d-bo', [{ kind: 'project-share', project: P }, { kind: 'access-set', project: P, memberId: 'cy', access: { kind: 'profile', profileId: 'contrib' }, cut: {} }]);
    return s.sync('d-cy', 'd-ana', 'd-bo');
  };
  it('celui qui partage est responsable, l’invité a son profil, un administrateur n’a rien d’office', () => {
    const s = shared();
    expect(s.judge('d-bo', 1, P)).toMatchObject({ ok: true, access: 'owner' });
    expect(s.judge('d-cy', 1, P)).toMatchObject({ ok: true, access: { taches: 'edit' } });
    expect(s.judge('d-ana', 1, P)).toEqual({ ok: false, reason: 'access' });
    expect(s.state().readersOf({ ...P, kind: 'time' }).map((d) => d.id)).toEqual(['d-bo', 'd-cy']);
  });
  it('un lot de qui ne connaissait pas encore son accès est refusé', () => {
    expect(shared().judge('d-cy', 1, P, { 'd-ana': 3 })).toEqual({ ok: false, reason: 'project' });
  });
  it('personne ne prend la main en partageant le même projet', () => {
    const s = shared();
    s.write('d-cy', [{ kind: 'project-share', project: P }, { kind: 'project-share', project: share('p1', 'd-cy') }], { stamp: '000001' });
    expect(s.state().accessOf(P, 'cy')).toEqual({ kind: 'profile', profileId: 'contrib' });
    expect(s.state().accessOf(P, 'bo')).toEqual({ kind: 'owner' });
  });
  it('retiré puis rendu : chaque lot est jugé selon la règle de son moment', () => {
    const s = shared();
    s.write('d-bo', [{ kind: 'access-set', project: P, memberId: 'cy', access: { kind: 'none' }, cut: { [key]: { 'd-cy': 41 } } }]);
    expect(s.judge('d-cy', 41, P).ok).toBe(true);
    expect(s.judge('d-cy', 42, P)).toEqual({ ok: false, reason: 'access' });
    s.write('d-bo', [{ kind: 'access-set', project: P, memberId: 'cy', access: { kind: 'profile', profileId: 'contrib' }, cut: { [key]: { 'd-cy': 49 } } }]);
    expect([41, 42, 49, 50].map((seq) => s.judge('d-cy', seq, P).ok)).toEqual([true, false, false, true]);
  });
  it('un profil abaissé : la suite est jugée selon les nouveaux droits, pas refusée', () => {
    const s = shared();
    s.write('d-ana', [{ kind: 'profile-set', profile: { id: 'contrib', name: 'Contributeur', cells: { risques: 'edit' } }, cut: { [key]: { 'd-cy': 5 } } }]);
    expect(s.judge('d-cy', 5, P)).toMatchObject({ access: { taches: 'edit' } });
    expect(s.judge('d-cy', 6, P)).toMatchObject({ access: { risques: 'edit' } });
  });
  it('un responsable nommé règle les accès des autres, pas ceux des responsables', () => {
    const s = shared();
    s.join('d-ana', 'dan');
    s.sync('d-bo');
    s.write('d-bo', [{ kind: 'access-set', project: P, memberId: 'cy', access: { kind: 'owner' }, cut: {} }]);
    s.sync('d-cy');
    s.write('d-cy', [
      { kind: 'access-set', project: P, memberId: 'dan', access: { kind: 'profile', profileId: 'contrib' }, cut: {} },
      { kind: 'access-set', project: P, memberId: 'dan', access: { kind: 'owner' }, cut: {} },
      { kind: 'access-set', project: P, memberId: 'bo', access: { kind: 'none' }, cut: {} },
    ]);
    expect(s.state().accessOf(P, 'dan')).toEqual({ kind: 'profile', profileId: 'contrib' });
    expect(s.state().accessOf(P, 'bo')).toEqual({ kind: 'owner' });
    expect([...s.state().refusedActs]).toEqual([['d-cy 1', [1, 2]]]);
  });
  it('clés : neuve par un responsable, remise par qui a accès, refusée sinon', () => {
    const s = shared();
    const turn = (keyId: string): TeamAct => ({ kind: 'key-turn', scope: P, keyId, for: [] });
    s.write('d-bo', [turn('k1')]);
    s.write('d-cy', [turn('k1'), turn('fausse')]);
    expect(s.state().keyIdsOf(P)).toEqual(['k1']);
    expect(s.state().refusedActs.get('d-cy 1')).toEqual([1]);
  });
});

describe('double', () => {
  const seal = (data: string, seq = 7) => ({ header: { teamId: 't', deviceId: 'd-bo', seq, scope: { kind: 'admins' } }, iv: 'i', tag: 't', data, signature: data }) as unknown as TeamSeal;
  it('la preuve écarte l’ordinateur à partir de ce numéro, quel que soit le déposant ; une fausse preuve ne fait rien', () => {
    const s = new Story().join('d-ana', 'bo', true).join('d-ana', 'cy');
    s.write('d-cy', [{ kind: 'device-forked', first: seal('x'), second: seal('x') }, { kind: 'device-forked', first: seal('x', 1), second: seal('y', 2) }]);
    expect(s.judge('d-bo', 7, { kind: 'admins' }).ok).toBe(true);
    s.write('d-cy', [{ kind: 'device-forked', first: seal('x'), second: seal('y') }]);
    expect(s.judge('d-bo', 6, { kind: 'admins' }).ok).toBe(true);
    expect(s.judge('d-bo', 7, { kind: 'admins' })).toEqual({ ok: false, reason: 'forked' });
  });
});

describe('ordre d’arrivée', () => {
  it('même équipe pour tout ordre de réception, à chaque étape', () => {
    const s = new Story().join('d-ana', 'bo', true).join('d-bo', 'cy', true).join('d-cy', 'dan');
    s.sync('d-ana');
    s.write('d-ana', [{ kind: 'member-remove', memberId: 'cy', cut: {} }]);
    s.write('d-cy', [{ kind: 'member-remove', memberId: 'dan', cut: {} }, { kind: 'member-add', member: member('eve') }]);
    s.write('d-bo', [{ kind: 'member-admin', memberId: 'dan', admin: true, cut: {} }]);
    s.sync('d-dan');
    s.write('d-dan', [{ kind: 'project-share', project: share('p', 'd-dan') }, { kind: 'member-remove', memberId: 'bo', cut: {} }]);
    expect(names(s.state())).toEqual(['ana*', 'bo*', 'cy-', 'dan*']);
    let turn = [...s.ops];
    for (let i = 0; i < 50; i += 1) {
      turn = turn.map((op, j) => [(j * 7 + i * 3) % 11, op] as const).sort(([a], [b]) => a - b).map(([, op]) => op);
      expect(picture(s.state(turn))).toBe(picture(s.state()));
    }
  });
});
