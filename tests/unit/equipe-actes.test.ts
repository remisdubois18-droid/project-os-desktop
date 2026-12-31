/** D-531 : qui fait partie de l'équipe et avec quels droits, calculé depuis l'ensemble des lots reçus. */
import { describe, expect, it } from 'vitest';
import type { TeamAct, TeamDevice, TeamHeads, TeamProjectScope, TeamScope, TeamSeal, TeamSeen } from '../../src/core/contracts/team';
import { TeamState, type TeamActOp } from '../../src/core/team/acts';
import { RULES, rulesStart } from '../../src/core/team/editions';
import { lotAuthor } from '../../src/core/team/rights/author';

const PROOFS = { device: (d: TeamDevice) => d.proof === `ok ${d.id} ${d.memberId}`, seals: () => true };
const ROOT = 'racine';
const at = (seq: number) => ({ seq, sha256: 'a' });
const device = (id: string, memberId: string): TeamDevice => ({ id, memberId, label: id, signKey: id, exchangeKey: id, proof: `ok ${id} ${memberId}` });
const member = (id: string, admin = false) => ({ id, name: id, personId: null, admin });
const share = (id: string, by: string): TeamProjectScope => ({ kind: 'project', id, by });

/** Une équipe écrite à la main : chaque ordinateur ne connaît que ce qu'on lui a remis. */
class Story {
  ops: TeamActOp[] = [];
  private readonly seen = new Map<string, TeamHeads>();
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
    for (const id of deviceIds) this.seen.set(id, Object.fromEntries(Object.entries(this.now()).map(([d, seq]) => [d, { seq, sha256: this.ops.find((o) => o.deviceId === d && o.seq === seq)!.sha256 }])));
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
    return new TeamState(ops, { teamId: 't', root: ROOT }, PROOFS);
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
    expect(() => new TeamState(s.ops, { teamId: 't', root: 'autre' }, PROOFS)).toThrow(/introuvable/);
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
  it('deux retraits croisés : aucun des deux ne sort, et antidater n’y change rien (D-545)', () => {
    for (const stamp of ['000105', '999999']) {
      const s = new Story().join('d-ana', 'bo', true);
      s.write('d-ana', [{ kind: 'member-remove', memberId: 'bo', cut: {} }]);
      s.write('d-bo', [{ kind: 'member-remove', memberId: 'ana', cut: {} }], { stamp });
      expect(names(s.state())).toEqual(['ana*', 'bo*']);
      expect(s.state().listDisputes().map((d) => d.parties)).toEqual([['ana', 'bo']]);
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
  it('« ni perdu ni volé » : jamais dit par la personne elle-même, ni par qui n’est pas administrateur', () => {
    const s = new Story().join('d-ana', 'bo').join('d-ana', 'cy');
    s.write('d-bo', [{ kind: 'device-add', device: device('d-bo2', 'bo') }]);
    const said = (deviceId: string): TeamAct => ({ kind: 'device-remove', deviceId, cut: {}, notStolen: true });
    const refused = (op: TeamActOp) => s.state().refusedActs.get(`${op.deviceId} ${op.seq}`);
    expect(refused(s.write('d-bo2', [said('d-bo')]))).toEqual([0]);
    s.write('d-bo2', [{ kind: 'device-remove', deviceId: 'd-bo', cut: {} }]);
    expect(refused(s.write('d-cy', [said('d-bo')]))).toEqual([0]);
    expect(refused(s.write('d-ana', [said('d-bo')]))).toBeUndefined();
    // Inscrit par la personne elle-même, ou inconnu de tous.
    s.write('d-bo2', [{ kind: 'device-add', device: device('d-bo3', 'bo') }]);
    expect(refused(s.write('d-ana', [said('d-bo3')]))).toBeUndefined();
    expect(refused(s.write('d-ana', [said('d-nul')]))).toEqual([0]);
    s.write('d-ana', [{ kind: 'device-add', device: device('d-ana2', 'ana') }]);
    expect(refused(s.write('d-ana', [said('d-ana2')]))).toEqual([0]);
  });
  it('deux ordinateurs d’une même personne se retirent l’un l’autre : les deux sortent', () => {
    const s = new Story().join('d-ana', 'bo');
    s.write('d-bo', [{ kind: 'device-add', device: device('d-bo2', 'bo') }]);
    s.sync('d-bo2');
    s.write('d-bo', [{ kind: 'device-remove', deviceId: 'd-bo2', cut: {} }]);
    s.write('d-bo2', [{ kind: 'device-remove', deviceId: 'd-bo', cut: {} }]);
    expect(s.state().listDevices().filter((d) => d.removed).map((d) => d.device.id)).toEqual(['d-bo', 'd-bo2']);
    expect(names(s.state())).toEqual(['ana*', 'bo']);
    expect(s.state().listConflicts()).toEqual([{ memberId: 'bo', deviceIds: ['d-bo', 'd-bo2'] }]);
    s.write('d-ana', [{ kind: 'device-remove', deviceId: 'd-bo', cut: {} }]);
    expect(s.state().listConflicts()).toEqual([]);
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

describe('ordinateur volé', () => {
  const stolen = () => {
    const s = new Story().join('d-ana', 'bo');
    s.write('d-bo', [{ kind: 'device-add', device: device('d-bo2', 'bo') }]);
    return s.sync('d-bo2', 'd-ana');
  };
  const revenge = (s: Story, from = 'd-bo'): TeamActOp => s.write(from, [{ kind: 'member-remove', memberId: 'bo', cut: { admins: {} } }, { kind: 'device-remove', deviceId: 'd-bo2', cut: { admins: {} } }]);
  const out = (s: Story) => s.state().listDevices().filter((d) => d.removed).map((d) => d.device.id);

  it('retiré par un administrateur, il n’exclut plus personne, qu’il le sache ou non', () => {
    for (const aware of [true, false]) {
      const s = stolen();
      s.write('d-ana', [{ kind: 'device-remove', deviceId: 'd-bo', cut: {} }]);
      if (aware) s.sync('d-bo');
      revenge(s);
      expect(names(s.state())).toEqual(['ana*', 'bo']);
      expect(out(s)).toEqual(['d-bo']);
    }
  });
  it('retiré par l’autre ordinateur de la personne : sans effet s’il le sait ; s’il le tait, il sort l’autre, sans exclure la personne', () => {
    const s = stolen();
    s.write('d-bo2', [{ kind: 'device-remove', deviceId: 'd-bo', cut: {} }]);
    s.sync('d-bo');
    revenge(s);
    expect(out(s)).toEqual(['d-bo']);
    const hidden = stolen();
    hidden.write('d-bo2', [{ kind: 'device-remove', deviceId: 'd-bo', cut: {} }]);
    revenge(hidden);
    expect(names(hidden.state())).toEqual(['ana*', 'bo']);
    expect(out(hidden)).toEqual(['d-bo', 'd-bo2']);
  });
  it('un ordinateur ajouté en cachette par le volé ne fait pas mieux que lui, et un administrateur remet tout en ordre', () => {
    for (const aware of [true, false]) {
      const s = stolen();
      s.write('d-bo2', [{ kind: 'project-share', project: share('p', 'd-bo2') }, { kind: 'device-remove', deviceId: 'd-bo', cut: {} }]);
      if (aware) s.sync('d-bo');
      s.write('d-bo', [{ kind: 'device-add', device: device('d-evil', 'bo') }]);
      s.sync('d-evil');
      if (!aware) s.ops.at(-1)!.seen = {};
      const late = s.write('d-evil', [{ kind: 'member-remove', memberId: 'bo', cut: {} }, { kind: 'device-remove', deviceId: 'd-bo2', cut: { 'project.p.d-bo2': {} } }]);
      late.seen = { 'd-bo': { seq: 2, sha256: 'd-bo-2' } };
      const state = s.state();
      expect(names(state)).toEqual(['ana*', 'bo']);
      expect(state.listDevices().some((d) => d.device.id === 'd-evil' && !d.removed)).toBe(false);
      expect(out(s)).toEqual(aware ? ['d-bo'] : ['d-bo', 'd-bo2']);
      // Un administrateur retire l'ordinateur volé : tout ce que le voleur a fait ensuite tombe, le travail écarté revient.
      const settle: TeamAct = { kind: 'device-remove', deviceId: 'd-bo', cut: {} };
      s.write('d-ana', [settle]);
      expect(out(s)).toEqual(['d-bo']);
      // Même s'il avait déjà reçu les actes du voleur.
      s.ops.pop();
      s.sync('d-ana');
      s.write('d-ana', [settle]);
      expect(out(s)).toEqual(['d-bo']);
      expect(s.state().listDevices().map((d) => d.device.id)).not.toContain('d-evil');
      expect(s.judge('d-bo2', 5, share('p', 'd-bo2')).ok).toBe(true);
    }
  });
  it('jusqu’où valent ses lots d’un projet : ce qu’en dit un administrateur l’emporte sur son autre ordinateur', () => {
    const P = share('p1', 'd-bo');
    const key = 'project.p1.d-bo';
    const s = stolen();
    s.write('d-bo', [{ kind: 'project-share', project: P }]);
    s.sync('d-bo', 'd-bo2', 'd-ana');
    s.write('d-bo2', [{ kind: 'device-remove', deviceId: 'd-bo', cut: { [key]: {} } }]);
    s.sync('d-ana');
    expect(s.judge('d-bo', 1, P)).toMatchObject({ ok: false });
    expect(s.state().isCutByOwn('d-bo')).toBe(true);
    s.write('d-ana', [{ kind: 'device-remove', deviceId: 'd-bo', cut: { [key]: { 'd-bo': at(2) } } }]);
    expect(s.judge('d-bo', 2, P)).toMatchObject({ ok: true });
    expect(s.judge('d-bo', 3, P)).toMatchObject({ ok: false });
    expect(s.state().isCutByOwn('d-bo')).toBe(false);
    expect(out(s)).toEqual(['d-bo']);
  });
  it('un ordinateur qui s’est retiré lui-même ne retire plus les autres', () => {
    const s = stolen();
    s.write('d-bo', [{ kind: 'device-remove', deviceId: 'd-bo', cut: {} }]);
    s.write('d-bo', [{ kind: 'device-remove', deviceId: 'd-bo2', cut: {} }]);
    expect(out(s)).toEqual(['d-bo']);
  });
  it('personne ne se démet ni ne se retire lui-même comme membre : un voleur le ferait', () => {
    const s = stolen();
    s.write('d-ana', [{ kind: 'member-admin', memberId: 'ana', admin: false, cut: {} }, { kind: 'member-remove', memberId: 'ana', cut: {} }]);
    revenge(s);
    expect(names(s.state())).toEqual(['ana*', 'bo']);
  });
  it('retirer son propre ordinateur ne défait pas son travail, et ne couvre pas un double', () => {
    const s = new Story().join('d-ana', 'bo');
    const P = share('p', 'd-bo');
    s.write('d-bo', [{ kind: 'project-share', project: P }]);
    s.write('d-bo', [{ kind: 'device-remove', deviceId: 'd-bo', cut: { 'project.p.d-bo': {} } }]);
    const before = { 'd-ana': 2, 'd-bo': 1 };
    expect(s.judge('d-bo', 500, P, before).ok).toBe(true);
    expect(s.judge('d-bo', 6, P)).toEqual({ ok: false, reason: 'removed' });
    expect(s.state().openCuts()).toContainEqual({ deviceId: 'd-bo', scope: P });
    const seal = (data: string) => ({ header: { teamId: 't', deviceId: 'd-bo', seq: 7, scope: P }, iv: 'i', tag: 't', data, signature: data }) as unknown as TeamSeal;
    s.write('d-ana', [{ kind: 'device-forked', first: seal('x'), second: seal('y') }]);
    expect(s.judge('d-bo', 500, P, before)).toEqual({ ok: false, reason: 'forked' });
    expect(s.judge('d-bo', 6, P, before).ok).toBe(true);
  });
});

describe('projet partagé d’un ordinateur retiré par un autre de la même personne', () => {
  const TEAM: TeamScope = { kind: 'team' };
  const P = share('p', 'd-bo');
  const access = (memberId: string, kind: 'owner' | 'none' = 'owner', project = P): TeamAct => ({ kind: 'access-set', project, memberId, access: { kind }, cut: {} });
  const removal = (cut = {}): TeamAct => ({ kind: 'device-remove', deviceId: 'd-bo', cut });
  /** Lot 2 de d-bo : le partage. Lot 3 : sa méthode, des lignes sans acte. d-bo2 ne connaît que `known` de ces lots quand il retire d-bo. */
  const shared = (known = 1, then: TeamAct[] = [], admin = false): Story => {
    const s = new Story().join('d-ana', 'eve', true).join('d-ana', 'cy');
    s.join('d-ana', 'bo', admin).write('d-bo', [{ kind: 'device-add', device: device('d-bo2', 'bo') }]);
    s.sync('d-bo2');
    for (const [i, acts] of [[{ kind: 'project-share', project: P } as TeamAct, access('cy')], [], ...then.map((act) => [act])].entries()) {
      s.write('d-bo', acts);
      if (i + 2 <= known) s.sync('d-bo2');
    }
    s.sync('d-ana', 'd-eve', 'd-cy');
    s.write('d-bo2', [removal()]);
    return s;
  };
  const seen = (s: Story, seq: number, scope: TeamScope = TEAM) => s.judge('d-bo', seq, scope, { 'd-ana': 4, 'd-bo': seq }).ok;

  it('un administrateur le rend, avec ses accès et sa méthode, en redisant le retrait et un accès ; rien d’autre ne le rend', () => {
    const s = shared();
    const has = () => [s.state().listProjects(), s.state().accessOf(P, 'cy').kind, seen(s, 3), seen(s, 9, P)];
    const none = [[], 'none', false, false];
    expect(has()).toEqual(none);
    // Sans redire d'accès, ou sans être administrateur.
    s.sync('d-ana', 'd-eve', 'd-cy');
    s.write('d-ana', [removal()]);
    s.write('d-ana', [removal(), access('eve', 'none')]);
    s.write('d-cy', [removal(), access('bo')]);
    expect(has()).toEqual(none);
    expect([s.state().isCutByOwn('d-bo'), s.state().sharesToRestate('d-bo')]).toEqual([true, [P]]);
    s.write('d-eve', [removal(), access('bo')]);
    expect(has()).toEqual([[P], 'owner', true, true]);
    expect([s.state().isCutByOwn('d-bo'), s.state().sharesToRestate('d-bo')]).toEqual([false, []]);
    // Il reste à dire jusqu'où ont été reçus ses lots du projet ; l'autre ordinateur ne peut plus rien y couper.
    expect(s.state().openCuts()).toContainEqual({ deviceId: 'd-bo', scope: P });
    s.write('d-bo2', [removal({ 'project.p.d-bo': {} })]);
    expect(has()).toEqual([[P], 'owner', true, true]);
    expect(s.state().openCuts()).toContainEqual({ deviceId: 'd-bo', scope: P });
  });
  it('partage connu de l’autre ordinateur, mais pas la méthode : elle revient de même', () => {
    const s = shared(2).sync('d-ana');
    expect([s.state().listProjects(), seen(s, 2), seen(s, 3)]).toEqual([[P], true, false]);
    expect(s.state().sharesToRestate('d-bo')).toEqual([P]);
    s.write('d-ana', [removal(), access('bo')]);
    expect([seen(s, 3), s.state().sharesToRestate('d-bo')]).toEqual([true, []]);
  });
  it('ce qu’un administrateur a reçu après avoir appris le retrait ne revient pas', () => {
    const Q = share('q', 'd-bo');
    const s = shared().sync('d-eve');
    s.write('d-eve', []);
    s.write('d-bo', [access('ana'), { kind: 'project-share', project: Q }, { kind: 'project-share', project: P }]);
    s.sync('d-ana');
    expect(s.state().sharesToRestate('d-bo')).toEqual([P]);
    s.write('d-ana', [removal(), access('bo'), access('bo', 'owner', Q)]);
    const has = () => [s.state().listProjects(), s.state().accessOf(P, 'ana').kind, seen(s, 3), seen(s, 4)];
    expect(has()).toEqual([[P], 'none', true, false]);
    // Un lot d'un administrateur, inconnu de celle qui a redit le retrait, n'y change rien : le projet ne disparaît pas selon ce qui arrive.
    s.write('d-eve', []).seen = { 'd-bo': at(1), 'd-bo2': at(1), 'd-ana': at(4) };
    expect(has()).toEqual([[P], 'none', true, false]);
  });
  it('arrêté par cet ordinateur, avant ou après son retrait, il ne revient pas, même partagé de nouveau', () => {
    const stop: TeamAct = { kind: 'project-unshare', project: P, cut: {} };
    for (const late of [false, true]) {
      const s = shared(1, late ? [] : [stop]).sync('d-ana');
      s.write('d-ana', []);
      s.write('d-bo', late ? [stop] : [{ kind: 'project-share', project: P }]);
      s.sync('d-ana');
      expect(s.state().sharesToRestate('d-bo')).toEqual([]);
      s.write('d-ana', [removal(), access('bo')]);
      expect(s.state().listProjects()).toEqual([]);
    }
  });
  it('un lot du projet écrit en connaissant le retrait ne revient pas, même cité par un administrateur', () => {
    const s = shared(3).sync('d-ana');
    const ok = () => [seen(s, 8, P), s.judge('d-bo', 8, P).ok];
    expect(ok()).toEqual([true, false]);
    s.write('d-ana', [removal({ 'project.p.d-bo': { 'd-bo': at(9) } })]);
    expect(ok()).toEqual([true, false]);
  });
  it('partagé par un administrateur : son autre ordinateur ne témoigne pas de ce que les autres avaient reçu', () => {
    const s = shared(1, [], true).sync('d-ana');
    s.write('d-ana', [removal(), access('bo')]);
    expect([s.state().listProjects(), seen(s, 3)]).toEqual([[P], true]);
  });
  it('un accès que cet ordinateur avait retiré le reste', () => {
    const s = shared(1, [access('cy', 'none')]).sync('d-ana');
    s.write('d-ana', [removal(), access('bo')]);
    expect([s.state().listProjects(), s.state().accessOf(P, 'cy').kind]).toEqual([[P], 'none']);
  });
});

describe('ancien administrateur', () => {
  const demoted = () => {
    const s = new Story().join('d-ana', 'bo', true).join('d-ana', 'cy', true);
    s.write('d-ana', [{ kind: 'member-admin', memberId: 'bo', admin: false, cut: {} }]);
    return s.sync('d-cy', 'd-bo');
  };
  it('ce qu’un autre a fait pour lui entre-temps tient quand il est nommé à nouveau', () => {
    const s = demoted();
    s.write('d-cy', [{ kind: 'device-remove', deviceId: 'd-bo', cut: {} }, { kind: 'device-add', device: device('d-bo2', 'bo') }]);
    s.sync('d-ana', 'd-bo2');
    s.write('d-ana', [{ kind: 'member-admin', memberId: 'bo', admin: true, cut: {} }]);
    s.sync('d-bo2');
    s.write('d-bo2', [{ kind: 'project-share', project: share('p', 'd-bo2') }, { kind: 'device-add', device: device('d-bo3', 'bo') }]);
    expect(s.state().refusedActs.size).toBe(0);
    expect(s.state().listDevices().map((d) => `${d.device.id}${d.removed ? '-' : ''}`).sort()).toEqual(['d-ana', 'd-bo-', 'd-bo2', 'd-bo3', 'd-cy']);
  });
  it('un acte refusé ne se réveille pas quand la personne cesse d’être administrateur', () => {
    const s = new Story().join('d-ana', 'bo', true).join('d-ana', 'cy', true);
    s.write('d-cy', [{ kind: 'device-add', device: device('d-bo2', 'bo') }]);
    s.sync('d-ana');
    s.write('d-ana', [{ kind: 'member-admin', memberId: 'bo', admin: false, cut: {} }]);
    expect(names(s.state())).toEqual(['ana*', 'bo', 'cy*']);
    expect(s.state().listDevices().map((d) => d.device.id)).not.toContain('d-bo2');
  });
  it('un administrateur en retire un plus ancien, le créateur compris, mais ne le démet pas (D-545)', () => {
    const s = new Story().join('d-ana', 'bo', true).join('d-ana', 'cy', true);
    s.write('d-cy', [{ kind: 'member-admin', memberId: 'ana', admin: false, cut: {} }, { kind: 'member-admin', memberId: 'bo', admin: false, cut: {} }]);
    expect(names(s.state())).toEqual(['ana*', 'bo*', 'cy*']);
    s.write('d-cy', [{ kind: 'member-remove', memberId: 'ana', cut: {} }]);
    expect(names(s.state())).toEqual(['ana-', 'bo*', 'cy*']);
  });
  it('son ordinateur volé, retiré par un administrateur de rang inférieur, ne retire plus l’autre', () => {
    const s = new Story().join('d-ana', 'bo', true).join('d-ana', 'cy', true);
    s.write('d-bo', [{ kind: 'device-add', device: device('d-bo2', 'bo') }]);
    s.sync('d-ana', 'd-bo2');
    s.write('d-ana', [{ kind: 'member-admin', memberId: 'bo', admin: false, cut: {} }]);
    s.sync('d-cy');
    s.write('d-cy', [{ kind: 'device-remove', deviceId: 'd-bo', cut: {} }]);
    s.write('d-bo', [{ kind: 'device-remove', deviceId: 'd-bo2', cut: {} }]);
    expect(s.state().listDevices().filter((d) => d.removed).map((d) => d.device.id)).toEqual(['d-bo']);
  });
  it('son ordinateur retiré n’en ajoute pas d’autre', () => {
    const s = demoted();
    s.write('d-cy', [{ kind: 'device-remove', deviceId: 'd-bo', cut: {} }]);
    s.write('d-bo', [{ kind: 'device-add', device: device('d-evil', 'bo') }]);
    s.sync('d-evil');
    s.write('d-evil', [{ kind: 'project-share', project: share('p', 'd-evil') }]);
    expect(s.state().readersOf({ kind: 'team' }).map((d) => d.id)).toEqual(['d-ana', 'd-cy']);
    expect(s.state().listProjects()).toEqual([]);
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
    s.write('d-bo', [{ kind: 'access-set', project: P, memberId: 'cy', access: { kind: 'none' }, cut: { [key]: { 'd-cy': at(41) } } }]);
    expect(s.judge('d-cy', 41, P).ok).toBe(true);
    expect(s.judge('d-cy', 42, P)).toEqual({ ok: false, reason: 'access' });
    s.write('d-bo', [{ kind: 'access-set', project: P, memberId: 'cy', access: { kind: 'profile', profileId: 'contrib' }, cut: { [key]: { 'd-cy': at(49) } } }]);
    expect([41, 42, 49, 50].map((seq) => s.judge('d-cy', seq, P).ok)).toEqual([true, false, false, true]);
  });
  it('un profil abaissé : la suite est jugée selon les nouveaux droits, pas refusée', () => {
    const s = shared();
    s.write('d-ana', [{ kind: 'profile-set', profile: { id: 'contrib', name: 'Contributeur', cells: { risques: 'edit' } }, cut: { [key]: { 'd-cy': at(5) } } }]);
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
  it('nommer quelqu’un responsable ne défait pas l’accès qu’un autre responsable lui avait donné', () => {
    const s = shared();
    s.join('d-ana', 'dan').sync('d-bo');
    s.write('d-bo', [{ kind: 'access-set', project: P, memberId: 'cy', access: { kind: 'owner' }, cut: {} }]);
    s.sync('d-cy');
    s.write('d-cy', [{ kind: 'access-set', project: P, memberId: 'dan', access: { kind: 'profile', profileId: 'contrib' }, cut: {} }]);
    s.sync('d-bo', 'd-dan');
    const worked = s.now();
    s.write('d-bo', [{ kind: 'access-set', project: P, memberId: 'dan', access: { kind: 'owner' }, cut: { [key]: { 'd-dan': at(9) } } }]);
    expect(s.judge('d-dan', 9, P, worked)).toMatchObject({ access: { taches: 'edit' } });
    expect(s.judge('d-dan', 10, P)).toMatchObject({ access: 'owner' });
    // Cy tait la nomination : elle tient quand même.
    s.write('d-cy', [{ kind: 'access-set', project: P, memberId: 'dan', access: { kind: 'none' }, cut: { [key]: {} } }]);
    expect(s.state().accessOf(P, 'dan')).toEqual({ kind: 'owner' });
  });
  it('partager à nouveau : oui par le responsable, non s’il ne l’est plus', () => {
    const s = shared();
    s.write('d-bo', [{ kind: 'project-unshare', project: P, cut: {} }]);
    expect(s.state().listProjects()).toEqual([]);
    s.write('d-bo', [{ kind: 'project-unshare', project: P, cut: {} }, { kind: 'project-share', project: P }]);
    expect(s.state().listProjects()).toEqual([P]);
    s.sync('d-ana');
    s.write('d-ana', [{ kind: 'project-unshare', project: P, cut: {} }, { kind: 'access-set', project: P, memberId: 'bo', access: { kind: 'none' }, cut: {} }]);
    s.write('d-bo', [{ kind: 'project-share', project: P }]);
    expect(s.state().listProjects()).toEqual([]);
  });
  it('dit quelles portées un retrait a oubliées', () => {
    const s = shared();
    s.write('d-ana', [{ kind: 'member-remove', memberId: 'cy', cut: { [key]: { 'd-cy': at(4) } } }]);
    expect(s.state().openCuts()).toEqual([{ deviceId: 'd-cy', scope: { kind: 'admins' } }, { deviceId: 'd-cy', scope: { ...P, kind: 'time' } }]);
    s.write('d-ana', [{ kind: 'member-remove', memberId: 'cy', cut: { admins: {}, 'time.p1.d-bo': {} } }]);
    expect(s.state().openCuts()).toEqual([]);
  });
  it('une clé remise à quelqu’un d’écarté ne sert plus', () => {
    const s = new Story().join('d-ana', 'bo', true).join('d-ana', 'cy').join('d-ana', 'dan');
    s.sync('d-bo');
    const turn = (keyId: string, ...ids: string[]): TeamAct => ({ kind: 'key-turn', scope: { kind: 'team' }, keyId, for: ids.map((deviceId) => ({ deviceId, ephemeral: '', iv: '', data: '', tag: '' })) });
    s.write('d-ana', [{ kind: 'member-remove', memberId: 'cy', cut: {} }, turn('k1', 'd-ana', 'd-bo', 'd-dan')]);
    expect(s.state().usableKeyId({ kind: 'team' })).toBe('k1');
    s.write('d-bo', [{ kind: 'member-remove', memberId: 'dan', cut: {} }, turn('k2', 'd-ana', 'd-bo', 'd-cy')]);
    expect(s.state().usableKeyId({ kind: 'team' })).toBeNull();
  });
  it('une clé se tire en se nommant ; qui ne se nomme pas la transmet, sans la mettre en service', () => {
    const s = new Story().join('d-ana', 'bo', true);
    const pour = (keyId: string, ...ids: string[]): TeamAct => ({ kind: 'key-turn', scope: { kind: 'team' }, keyId, for: ids.map((deviceId) => ({ deviceId, ephemeral: '', iv: '', data: '', tag: '' })) });
    s.write('d-bo', [pour('k0', 'd-ana')]);
    expect(s.state().keyIdsOf({ kind: 'team' })).toEqual([]);
    s.write('d-bo', [pour('k1', 'd-bo', 'd-ana')]);
    expect(s.state().usableKeyId({ kind: 'team' })).toBe('k1');
    expect(s.state().drawerOf({ kind: 'team' }, 'k1')).toBe('d-bo');
    s.sync('d-ana').write('d-ana', [{ kind: 'member-remove', memberId: 'bo', cut: {} }]);
    expect(s.state().usableKeyId({ kind: 'team' })).toBeNull();
  });
  it('remettre la clé en service à un ordinateur déjà retiré, en taisant ce retrait, ne la met pas hors service', () => {
    const s = new Story().join('d-ana', 'bo').join('d-ana', 'cy');
    s.sync('d-bo').write('d-ana', [{ kind: 'member-remove', memberId: 'cy', cut: {} }]);
    const pour = (...ids: string[]): TeamAct => ({ kind: 'key-turn', scope: { kind: 'team' }, keyId: 'k1', for: ids.map((deviceId) => ({ deviceId, ephemeral: '', iv: '', data: '', tag: '' })) });
    s.write('d-ana', [pour('d-ana', 'd-bo')]);
    s.write('d-bo', [pour('d-cy')]);
    expect(s.state().usableKeyId({ kind: 'team' })).toBe('k1');
  });
  it('de même pour un ordinateur dont le double est déjà prouvé ; inconnu de tous, il compte', () => {
    const s = shared().sync('d-cy');
    s.write('d-cy', [{ kind: 'device-add', device: device('d-cy2', 'cy') }]);
    const scelle = (data: string): TeamSeal => ({ header: { teamId: 't', deviceId: 'd-cy2', seq: 1, scope: { kind: 'team' } }, data }) as unknown as TeamSeal;
    const pour = (keyId: string, ...ids: string[]): TeamAct => ({ kind: 'key-turn', scope: P, keyId, for: ids.map((deviceId) => ({ deviceId, ephemeral: '', iv: '', data: '', tag: '' })) });
    s.write('d-cy', [{ kind: 'device-forked', first: scelle('a'), second: scelle('b') }]);
    s.sync('d-bo').write('d-bo', [pour('k1', 'd-bo', 'd-cy')]);
    s.sync('d-cy').write('d-cy', [pour('k1', 'd-cy2')]);
    expect(s.state().usableKeyId(P)).toBe('k1');
    const avant = shared().sync('d-cy');
    avant.write('d-cy', [{ kind: 'device-add', device: device('d-cy2', 'cy') }]);
    avant.sync('d-bo').write('d-bo', [pour('k1', 'd-bo', 'd-cy', 'd-cy2')]);
    avant.write('d-cy', [{ kind: 'device-forked', first: scelle('a'), second: scelle('b') }]);
    expect(avant.state().usableKeyId(P)).toBeNull();
  });
  it('un administrateur qui n’a pas reçu un retrait remet la clé à la personne écartée : elle ne sert plus', () => {
    const s = new Story().join('d-ana', 'eve', true).join('d-ana', 'bo').sync('d-ana', 'd-eve');
    const pour = (...ids: string[]): TeamAct => ({ kind: 'key-turn', scope: { kind: 'team' }, keyId: 'k1', for: ids.map((deviceId) => ({ deviceId, ephemeral: '', iv: '', data: '', tag: '' })) });
    s.write('d-eve', [{ kind: 'member-remove', memberId: 'bo', cut: {} }]);
    s.write('d-eve', [pour('d-eve', 'd-ana')]);
    expect(s.state().usableKeyId({ kind: 'team' })).toBe('k1');
    s.write('d-ana', [pour('d-bo')]);
    expect(s.state().usableKeyId({ kind: 'team' })).toBeNull();
  });
  it('une clé reste tenue par qui l’a reçue, même si son ordinateur passe ensuite au nom d’une autre personne', () => {
    for (const complice of [false, true]) {
      const s = shared().join('d-ana', 'dan').sync('d-bo', 'd-cy');
      s.write('d-cy', [{ kind: 'device-add', device: device('d-x', 'cy') }]);
      s.sync('d-bo').write('d-bo', [{ kind: 'key-turn', scope: P, keyId: 'k1', for: ['d-bo', 'd-x'].map((deviceId) => ({ deviceId, ephemeral: '', iv: '', data: '', tag: '' })) }]);
      if (complice) s.write('d-dan', [{ kind: 'device-add', device: device('d-x', 'dan') }], { stamp: '000101' });
      s.sync('d-ana').write('d-ana', [{ kind: 'member-remove', memberId: 'cy', cut: {} }]);
      expect(s.state().usableKeyId(P)).toBeNull();
    }
  });
  it('accès retiré, puis personne exclue : elle n’écrit plus nulle part, et l’exclusion cite chaque portée où elle le pouvait', () => {
    const s = shared();
    s.write('d-bo', [{ kind: 'access-set', project: P, memberId: 'cy', access: { kind: 'none' }, cut: { [key]: { 'd-cy': at(2) } } }]);
    s.sync('d-ana').write('d-ana', [{ kind: 'member-remove', memberId: 'cy', cut: {} }]);
    const ouvertes = s.state().openCuts().filter((c) => c.deviceId === 'd-cy').map((c) => c.scope.kind).sort();
    expect(ouvertes).toEqual(['admins', 'time']);
    const cut = Object.fromEntries(['admins', key, 'time.p1.d-bo'].map((k) => [k, {}]));
    s.write('d-ana', [{ kind: 'member-remove', memberId: 'cy', cut }]);
    expect(s.state().openCuts()).toEqual([]);
    // Il tait ce qu'il sait : la suite est refusée partout quand même.
    for (const scope of [{ kind: 'team' }, { kind: 'admins' }, P, { ...P, kind: 'time' }] as TeamScope[]) expect(s.judge('d-cy', 3, scope, { 'd-ana': 1 }).ok).toBe(false);
  });
  it('une inscription redite ne change pas le moment où l’ordinateur est entré', () => {
    const s = new Story().join('d-ana', 'eve', true).join('d-eve', 'bo');
    s.write('d-bo', [{ kind: 'device-add', device: device('d-bo2', 'bo') }]);
    s.sync('d-ana').write('d-ana', [{ kind: 'device-add', device: device('d-bo', 'bo') }]);
    expect(s.state().listDevices().map((d) => d.device.id)).toContain('d-bo2');
  });
  it('une clé remise à un ordinateur inconnu, ou qui ne lit pas le projet, sert encore', () => {
    const s = shared().join('d-ana', 'dan').sync('d-bo');
    const pour = (...ids: string[]): TeamAct => ({ kind: 'key-turn', scope: P, keyId: 'k1', for: ids.map((deviceId) => ({ deviceId, ephemeral: '', iv: '', data: '', tag: '' })) });
    s.write('d-bo', [pour('d-bo', 'd-cy')]);
    s.sync('d-cy').write('d-cy', [pour('d-inventé', 'd-dan')]);
    expect(s.state().usableKeyId(P)).toBe('k1');
    expect(s.state().isHeldBy(P, 'k1', 'd-dan')).toBe(false);
  });
  it('clés : neuve par un responsable, remise par qui a accès, refusée sinon', () => {
    const s = shared();
    const turn = (keyId: string): TeamAct => ({ kind: 'key-turn', scope: P, keyId, for: [{ deviceId: 'd-bo', ephemeral: '', iv: '', data: '', tag: '' }] });
    s.write('d-bo', [turn('k1')]);
    s.write('d-cy', [turn('k1'), turn('fausse')]);
    // Une remise refusée ne brûle pas la clé.
    s.write('d-ana', [{ kind: 'key-turn', scope: share('p1', 'd-x'), keyId: 'k1', for: [{ deviceId: 'd-x', ephemeral: '', iv: '', data: '', tag: '' }] }]);
    expect(s.state().usableKeyId(P)).toBe('k1');
    expect(s.state().keyIdsOf(P)).toEqual(['k1']);
    expect(s.state().refusedActs.get('d-cy 1')).toEqual([1]);
  });
});

describe('double', () => {
  const teamSeal = (data: string, seq: number) => ({ header: { teamId: 't', deviceId: 'd-bo', seq, scope: { kind: 'team' } }, iv: 'i', tag: 't', data, signature: data }) as unknown as TeamSeal;
  it('deux versions d’un même lot : même équipe chez qui tient l’une ou l’autre', () => {
    const build = (acts: TeamAct[]) => {
      const s = new Story().join('d-ana', 'bo').join('d-ana', 'cy');
      s.write('d-bo', acts);
      s.write('d-cy', [{ kind: 'device-forked', first: teamSeal('x', 1), second: teamSeal('y', 1) }]);
      const state = s.state();
      return [names(state), state.listDevices(), state.openCuts()];
    };
    expect(build([{ kind: 'device-remove', deviceId: 'd-bo', cut: {} }])).toEqual(build([{ kind: 'device-add', device: device('d-bo2', 'bo') }]));
  });
  it('un administrateur retiré n’efface pas son passé en produisant lui-même un double', () => {
    const s = new Story().join('d-ana', 'bo', true);
    s.write('d-bo', [{ kind: 'member-add', member: member('cy') }]);
    s.sync('d-ana');
    s.write('d-ana', [{ kind: 'member-remove', memberId: 'bo', cut: {} }]);
    s.write('d-bo', [{ kind: 'device-forked', first: teamSeal('x', 1), second: teamSeal('y', 1) }]);
    expect(names(s.state())).toEqual(['ana*', 'bo-', 'cy']);
  });
  it('la version qui compte est celle que le retrait cite ; qui tient l’autre la réclame', () => {
    const s = new Story().join('d-ana', 'bo', true);
    s.write('d-bo', [{ kind: 'member-add', member: member('cy') }]);
    s.sync('d-ana');
    s.write('d-ana', [{ kind: 'member-remove', memberId: 'bo', cut: {} }, { kind: 'device-forked', first: teamSeal('x', 1), second: teamSeal('y', 1) }]);
    expect(names(s.state())).toEqual(['ana*', 'bo-', 'cy']);
    const other = s.ops.map((op) => (op.deviceId === 'd-bo' ? { ...op, sha256: 'autre', acts: [{ kind: 'member-add', member: member('eve', true) } as TeamAct] } : op));
    expect(names(s.state(other))).toEqual(['ana*', 'bo-']);
    expect(s.state(other).wantedVersions({ kind: 'team' })).toEqual([{ deviceId: 'd-bo', seq: 1, sha256: 'd-bo-1' }]);
    expect(() => s.state([...s.ops, other.find((op) => op.sha256 === 'autre')!])).toThrow(/Deux versions/);
  });
  it('qui écrit deux versions ne choisit pas la bonne avec son second ordinateur', () => {
    const s = new Story().join('d-ana', 'bo', true);
    s.write('d-ana', [{ kind: 'device-add', device: device('d-bo2', 'ana') }]);
    s.write('d-bo', [{ kind: 'device-add', device: device('d-bo3', 'bo') }]);
    s.write('d-bo', [{ kind: 'member-add', member: member('cy') }]);
    s.sync('d-ana', 'd-bo3');
    const b = s.write('d-bo3', [{ kind: 'device-remove', deviceId: 'd-bo', cut: {} }]);
    b.seen = { ...b.seen, 'd-bo': { seq: 2, sha256: 'autre' } };
    s.write('d-ana', [{ kind: 'member-admin', memberId: 'bo', admin: false, cut: {} }, { kind: 'device-forked', first: teamSeal('x', 2), second: teamSeal('y', 2) }]);
    expect(s.state().wantedVersions({ kind: 'team' })).toEqual([{ deviceId: 'd-bo', seq: 2, sha256: 'd-bo-2' }]);
    expect(names(s.state())).toEqual(['ana*', 'bo', 'cy']);
  });
  it('un administrateur démis n’efface pas non plus son passé', () => {
    const s = new Story().join('d-ana', 'bo', true);
    s.write('d-bo', [{ kind: 'member-add', member: member('cy') }]);
    s.sync('d-ana');
    s.write('d-ana', [{ kind: 'member-admin', memberId: 'bo', admin: false, cut: {} }]);
    expect(s.state().openCuts()).toEqual([{ deviceId: 'd-bo', scope: { kind: 'admins' } }]);
    s.write('d-bo', [{ kind: 'device-forked', first: teamSeal('x', 1), second: teamSeal('y', 1) }]);
    expect(names(s.state())).toEqual(['ana*', 'bo', 'cy']);
  });
  it('un double se dit même si le lot tait l’inscription de son ordinateur, ou si cet ordinateur n’est plus connu', () => {
    const s = new Story().join('d-ana', 'bo').join('d-ana', 'cy');
    s.write('d-bo', []);
    expect(s.judge('d-bo', 1, { kind: 'team' }, {})).toEqual({ ok: false, reason: 'unknown' });
    s.write('d-cy', [{ kind: 'device-forked', first: teamSeal('x', 1), second: teamSeal('y', 1) }]);
    expect(s.judge('d-bo', 1, { kind: 'team' }, {})).toEqual({ ok: false, reason: 'forked' });
    expect(s.state().isForkedAt('team', { deviceId: 'd-bo', seq: 1 })).toBe(true);
    const sans = s.state(s.ops.map((op) => ({ ...op, acts: op.acts.filter((act) => act.kind !== 'device-add' || act.device.id !== 'd-bo') })));
    expect(sans.judge({ deviceId: 'd-bo', seq: 1, scope: { kind: 'team' }, teamSeen: s.now() })).toEqual({ ok: false, reason: 'forked' });
  });
  it('une preuve d’une autre équipe ne vaut rien', () => {
    const s = new Story().join('d-ana', 'bo');
    const other = (x: TeamSeal) => ({ ...x, header: { ...x.header, teamId: 'u' } });
    s.write('d-ana', [{ kind: 'device-forked', first: other(teamSeal('x', 1)), second: other(teamSeal('y', 1)) }]);
    expect(s.state().openCuts()).toEqual([]);
  });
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

describe('histoires tirées au hasard', () => {
  /** Tirage reproductible. */
  const dice = (seed: number) => {
    let x = seed;
    return (n: number) => {
      x = (x * 48271) % 2147483647;
      return x % n;
    };
  };
  const story = (seed: number) => {
    const roll = dice(seed);
    const s = new Story().join('d-ana', 'bo', true).join('d-ana', 'cy', true).join('d-ana', 'dan').join('d-ana', 'eli');
    const people = ['ana', 'bo', 'cy', 'dan', 'eli'];
    const devices = people.map((p) => `d-${p}`);
    for (let i = 0; i < 60; i += 1) {
      const by = devices[roll(devices.length)]!;
      const who = people[roll(people.length)]!;
      const what = devices[roll(devices.length)]!;
      const P = share('p', devices[roll(5)]!);
      const acts: TeamAct[] = [
        { kind: 'member-remove', memberId: who, cut: {} },
        { kind: 'device-remove', deviceId: what, cut: { admins: {} } },
        { kind: 'member-admin', memberId: who, admin: roll(2) === 0, cut: {} },
        { kind: 'device-add', device: device(`d-n${i}`, who) },
        { kind: 'project-share', project: { ...P, by } },
        { kind: 'access-set', project: P, memberId: who, access: roll(3) === 0 ? { kind: 'owner' } : { kind: 'none' }, cut: {} },
      ];
      const act = acts[[0, 1, 2, 2, 3, 3, 3, 4, 4, 5, 5, 5][roll(12)]!]!;
      // Un lot sur cinq est antidaté : la date ne doit donner aucun avantage.
      s.write(by, [act], roll(5) === 0 ? { stamp: `000${200 + i}x` } : {});
      if (act.kind === 'device-add') devices.push(act.device.id);
      if (roll(3) > 0) s.sync(devices[roll(devices.length)]!);
    }
    return s;
  };
  it.each(Array.from({ length: 40 }, (_, i) => i + 1))('tirage %i : même équipe dans tout ordre, et personne ne démet la créatrice ni ne parle pour elle', (seed) => {
    const s = story(seed);
    const roll = dice(seed + 1000);
    const state = s.state();
    for (let i = 0; i < 3; i += 1) {
      const turned = s.ops.map((op) => [roll(100_000), op] as const).sort(([a], [b]) => a - b).map(([, op]) => op);
      expect(picture(s.state(turned))).toBe(picture(state));
    }
    // On retire la créatrice, on ne la démet pas ; et sans retrait qui la vise, son ordinateur ne sort que de sa main.
    const ana = state.listMembers().find((m) => m.id === 'ana')!;
    expect(ana.admin).toBe(!ana.removed);
    const isAimed = (a: TeamAct): boolean => (a.kind === 'device-add' && a.device.memberId === 'ana') || (a.kind === 'member-remove' && a.memberId === 'ana') || (a.kind === 'device-remove' && a.deviceId === 'd-ana');
    const own = new Set(state.listDevices().filter((d) => d.device.memberId === 'ana').map((d) => d.device.id));
    const byOthers = s.ops.filter((op) => !own.has(op.deviceId)).map((op) => ({ ...op, acts: op.acts.filter((a) => !isAimed(a)) }));
    const honest = s.state([...s.ops.filter((op) => op.deviceId === 'd-ana').map((op, i) => (i > 4 ? { ...op, acts: [] } : op)), ...byOthers.filter((op) => op.deviceId !== 'd-ana')]);
    expect(honest.listMembers().find((m) => m.id === 'ana')).toMatchObject({ admin: true, removed: false });
    expect(honest.listDevices().find((d) => d.device.id === 'd-ana')!.removed).toBe(false);
    // Une clé ne va jamais à quelqu'un d'écarté.
    const out = new Set(state.listDevices().filter((d) => d.removed).map((d) => d.device.id));
    expect(state.readersOf({ kind: 'team' }).filter((d) => out.has(d.id))).toEqual([]);
  });

  /** Bo a deux ordinateurs ; le second retire le premier, qui continue. Deux administratrices redisent ce retrait, ou le complètent sans rien en dire. */
  const removal = (cut = {}): TeamAct => ({ kind: 'device-remove', deviceId: 'd-bo', cut });
  const twoComputers = (seed: number) => {
    const roll = dice(seed);
    const s = new Story().join('d-ana', 'eve', true).join('d-ana', 'cy').join('d-ana', 'bo');
    s.write('d-bo', [{ kind: 'device-add', device: device('d-bo2', 'bo') }]);
    s.sync('d-bo2');
    const known = new Map<string, TeamActOp[]>();
    for (let i = 0; i < 40; i += 1) {
      const P = share(`p${roll(3)}`, 'd-bo');
      const memberId = ['cy', 'ana', 'eve'][roll(3)]!;
      const by = ['d-bo', 'd-bo', 'd-bo', 'd-bo2', 'd-ana', 'd-eve'][roll(6)]!;
      const acts: TeamAct[] =
        by === 'd-bo'
          ? [[{ kind: 'project-share', project: P }], [{ kind: 'access-set', project: P, memberId, access: { kind: roll(3) === 0 ? 'none' : 'owner' }, cut: {} }], [], [{ kind: 'project-unshare', project: P, cut: {} }]][[0, 0, 0, 1, 1, 1, 2, 2, 2, 3][roll(10)]!]! as TeamAct[]
          : by === 'd-bo2'
            ? roll(3) === 0 && i > 8 ? [removal(roll(2) === 0 ? {} : { [`project.${P.id}.d-bo`]: {} })] : []
            : roll(3) === 0 && (known.get(by) ?? []).some((op) => op.deviceId === 'd-bo2' && op.acts.length > 0) ? [removal(), ...(roll(2) === 0 ? restated(s.state(known.get(by))) : [])] : [];
      s.write(by, acts);
      const reader = ['d-ana', 'd-eve', 'd-bo2', 'd-cy'][roll(4)]!;
      if (roll(2) === 0) {
        s.sync(reader);
        known.set(reader, [...s.ops]);
      }
    }
    return s;
  };
  const restated = (state: TeamState): TeamAct[] => state.sharesToRestate('d-bo').map((project) => ({ kind: 'access-set', project, memberId: 'bo', access: { kind: 'owner' }, cut: {} }));
  /** Tout ce que l'état dit de cet ordinateur, de ses projets et de ses lots. */
  const around = (s: Story, ops: TeamActOp[] = s.ops) => {
    const state = s.state(ops);
    const shares = [0, 1, 2].map((n) => share(`p${n}`, 'd-bo'));
    const lots = s.ops.filter((op) => op.deviceId === 'd-bo');
    return {
      projects: state.listProjects().map((p) => p.id),
      accesses: shares.flatMap((p) => ['ana', 'eve', 'cy', 'bo'].map((id) => `${p.id} ${id} ${state.accessOf(p, id).kind}`)).sort(),
      lots: lots.filter((op) => state.judge({ deviceId: 'd-bo', seq: op.seq, scope: { kind: 'team' }, teamSeen: { ...Object.fromEntries(Object.entries(op.seen).map(([d, h]) => [d, h.seq])), 'd-bo': op.seq } }).ok).map((op) => op.seq),
      rest: JSON.stringify([state.openCuts(), state.sharesToRestate('d-bo'), state.isCutByOwn('d-bo'), [...state.refusedActs]]),
    };
  };
  const has = <T>(all: readonly T[], some: readonly T[]) => some.every((x) => all.includes(x));
  it.each(Array.from({ length: 60 }, (_, i) => i + 1))('tirage %i : ordinateur retiré par un autre de la même personne, même équipe dans tout ordre, et rien d’après le retrait par un administrateur', (seed) => {
    const s = twoComputers(seed);
    const roll = dice(seed + 1000);
    const now = around(s);
    for (let i = 0; i < 3; i += 1) expect(around(s, s.ops.map((op) => [roll(100_000), op] as const).sort(([a], [b]) => a - b).map(([, op]) => op))).toEqual(now);
    // Ce qu'un administrateur n'avait pas reçu en retirant l'ordinateur ne compte pas, sauf ce qui ferme : arrêt d'un partage, accès retiré.
    const last = Math.min(...s.ops.filter((op) => op.deviceId !== 'd-bo2' && op.acts.some((act) => act.kind === 'device-remove')).map((op) => op.seen['d-bo']?.seq ?? 0));
    expect(now.lots.filter((seq) => seq > last)).toEqual([]);
    const closes = (act: TeamAct) => act.kind === 'project-unshare' || (act.kind === 'access-set' && act.access.kind === 'none');
    const without = around(s, s.ops.map((op) => (op.deviceId === 'd-bo' && op.seq > last ? { ...op, acts: op.acts.filter(closes) } : op)));
    expect([without.projects, without.accesses]).toEqual([now.projects, now.accesses]);
    // Une administratrice qui a tout reçu complète le retrait : rien ne revient. Elle le redit : les projets qu'on lui propose reviennent, une fois pour toutes.
    s.sync('d-ana');
    const completed = around(s, [...s.ops, s.write('d-ana', [removal()])]);
    expect([has(now.projects, completed.projects), has(now.lots, completed.lots)]).toEqual([true, true]);
    s.ops.pop();
    const offered = s.state().sharesToRestate('d-bo');
    s.write('d-ana', [removal(), ...restated(s.state())]);
    expect(s.state().listProjects().map((p) => p.id)).toEqual(expect.arrayContaining(offered.map((p) => p.id)));
    expect(s.state().sharesToRestate('d-bo')).toEqual([]);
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
    expect(names(s.state())).toEqual(['ana*', 'bo-', 'cy-', 'dan*']);
    let turn = [...s.ops];
    for (let i = 0; i < 50; i += 1) {
      turn = turn.map((op, j) => [(j * 7 + i * 3) % 11, op] as const).sort(([a], [b]) => a - b).map(([, op]) => op);
      expect(picture(s.state(turn))).toBe(picture(s.state()));
    }
  });
});

describe('renommer (D-549)', () => {
  const nomme = (kind: 'member' | 'device', id: string, name: string): TeamAct => ({ kind: 'rename', target: { kind, id }, name });
  const equipe: TeamAct = { kind: 'rename', target: { kind: 'team' }, name: 'Voirie' };
  const nom = (state: TeamState, id: string) => state.listMembers().find((m) => m.id === id)?.name;
  const ref = (deviceId: string, seq: number, teamSeen: TeamSeen) => ({ deviceId, seq, scope: { kind: 'team' } as TeamScope, teamSeen });

  it('un administrateur nomme l’équipe et chacun ; un membre, ses seuls ordinateurs', () => {
    const s = new Story().join('d-ana', 'bo').join('d-ana', 'cy').sync('d-ana', 'd-bo');
    s.write('d-bo', [equipe, nomme('member', 'bo', 'Chef'), nomme('member', 'cy', 'Rien'), nomme('device', 'd-ana', 'Pris'), nomme('device', 'd-bo', 'Portable'), nomme('device', 'inconnu', 'x')]);
    expect(s.state().refusedActs.get('d-bo 1')).toEqual([0, 1, 2, 3, 5]);
    const { seq } = s.write('d-ana', [equipe, nomme('member', 'bo', 'Bo Martin'), nomme('member', 'ana', 'Ana Petit'), nomme('device', 'd-bo', 'Autre')]);
    const state = s.state();
    expect([state.name, nom(state, 'bo'), nom(state, 'ana')]).toEqual(['Voirie', 'Bo Martin', 'Ana Petit']);
    expect(state.listDevices().map((d) => [d.label, d.device.label])).toEqual([['d-ana', 'd-ana'], ['Portable', 'd-bo'], ['d-cy', 'd-cy']]);
    expect(state.refusedActs.get(`d-ana ${seq}`)).toEqual([3]);
  });

  it('personne ne prend le nom, présent ou passé, d’un autre ; chacun reprend le sien', () => {
    const s = new Story().join('d-ana', 'bo').join('d-ana', 'cy');
    const { seq } = s.write('d-ana', [nomme('member', 'bo', 'Max'), nomme('member', 'cy', ' MAX'), nomme('member', 'cy', 'Bo'), nomme('member', 'cy', 'B\u200bo'), nomme('member', 'cy', '\u200b'), nomme('member', 'bo', 'bo')]);
    expect(s.state().refusedActs.get(`d-ana ${seq}`)).toEqual([1, 2, 3, 4]);
    expect([nom(s.state(), 'bo'), nom(s.state(), 'cy')]).toEqual(['bo', 'cy']);
    expect(s.state().holdersOf('max', { id: 'cy', personId: null }).map((m) => m.id)).toEqual(['bo']);
    expect(s.state().holdersOf('max', { id: 'bo', personId: null })).toEqual([]);
  });

  it('la même personne, revenue sous un nouveau membre, reprend son nom', () => {
    const s = new Story();
    s.write('d-ana', [{ kind: 'member-add', member: { ...member('bo'), personId: 'fiche' } }, { kind: 'member-remove', memberId: 'bo', cut: {} }, { kind: 'member-add', member: { ...member('bo2'), personId: 'fiche' } }, nomme('member', 'bo2', 'bo')]);
    expect(nom(s.state(), 'bo2')).toBe('bo');
  });

  it('revenue avec la même fiche, la personne garde les noms qu’elle avait ; deux homonymes ne se confondent pas', () => {
    const s = new Story().join('d-ana', 'cy');
    const avec = (id: string) => ({ ...member(id), personId: 'fiche' });
    s.write('d-ana', [{ kind: 'member-add', member: avec('bo') }, nomme('member', 'bo', 'Max'), { kind: 'member-remove', memberId: 'bo', cut: {} }, { kind: 'member-add', member: avec('bo2') }, { kind: 'device-add', device: device('d-bo2', 'bo2') }]);
    const verdict = lotAuthor(s.state(), ref('d-bo2', 1, s.now()));
    expect(verdict.ok && [[...verdict.author.names].sort(), [...verdict.author.otherNames].sort()]).toEqual([['bo', 'bo2', 'max'], ['ana', 'cy']]);
    expect(s.state().namesOf('MAX').sort()).toEqual(['Max', 'bo', 'bo2']);
    expect(s.state().namesOf('inconnu')).toEqual([]);
    s.write('d-ana', [{ kind: 'member-add', member: { ...member('eve'), name: 'Max' } }]);
    expect(s.state().namesOf('max')).toEqual([]);
    expect(s.state().holdersOf('max', { id: null, personId: null }).map((m) => m.id)).toEqual(['bo', 'eve']);
  });

  it('les autres noms d’une personne ne comptent pas s’ils sont devenus ceux d’une autre', () => {
    const s = new Story().join('d-ana', 'bo');
    s.write('d-ana', [nomme('member', 'bo', 'Max'), { kind: 'member-remove', memberId: 'bo', cut: {} }]);
    expect(s.state().namesOf('Max', ['Maxime'])).toEqual(['bo', 'Max', 'Maxime']);
    s.write('d-ana', [{ kind: 'member-add', member: { ...member('eve'), name: 'Bo' } }]);
    expect(s.state().namesOf('Max', ['Bo', 'Maxime'])).toEqual(['Max', 'Maxime']);
    expect(s.state().namesOf('Dehors', ['Bo', 'D. Dehors'])).toEqual(['D. Dehors']);
  });

  it('le même nom donné par deux administrateurs qui ne se sont pas vus : les deux restent, dans tout ordre d’arrivée', () => {
    const s = new Story().join('d-ana', 'bo', true).join('d-ana', 'cy').join('d-ana', 'dan').sync('d-ana', 'd-bo');
    s.write('d-ana', [nomme('member', 'cy', 'Max')]);
    s.write('d-bo', [nomme('member', 'dan', 'Max')]);
    expect([nom(s.state(), 'cy'), nom(s.state(), 'dan')]).toEqual(['Max', 'Max']);
    expect(picture(s.state([...s.ops].reverse()))).toBe(picture(s.state()));
  });

  it('un nom vaut pour un lot si son auteur le connaissait ; les anciens restent les siens', () => {
    const s = new Story().join('d-ana', 'bo').join('d-ana', 'cy');
    const avant = s.now();
    s.write('d-ana', [nomme('member', 'bo', 'Max')]);
    const de = (id: string, teamSeen: TeamSeen) => {
      const verdict = lotAuthor(s.state(), ref(`d-${id}`, 1, teamSeen));
      return verdict.ok ? [verdict.author.name, [...verdict.author.names], [...verdict.author.otherNames].sort()] : verdict.reason;
    };
    expect(de('bo', avant)).toEqual(['bo', ['bo'], ['ana', 'cy']]);
    expect(de('bo', s.now())).toEqual(['Max', ['bo', 'max'], ['ana', 'cy']]);
    expect(de('cy', avant)).toEqual(['cy', ['cy'], ['ana', 'bo']]);
    expect(de('cy', s.now())).toEqual(['cy', ['cy'], ['ana', 'bo', 'max']]);
  });

  it('ce qu’écrit un ordinateur retiré ou un administrateur démis après coup ne renomme rien', () => {
    const s = new Story().join('d-ana', 'bo', true).join('d-ana', 'cy').sync('d-ana', 'd-bo');
    s.write('d-ana', [{ kind: 'member-admin', memberId: 'bo', admin: false, cut: {} }]);
    s.write('d-bo', [equipe, nomme('member', 'cy', 'Pris')]);
    expect([s.state().name, nom(s.state(), 'cy')]).toEqual(['Équipe', 'cy']);
    s.write('d-ana', [{ kind: 'device-remove', deviceId: 'd-bo', cut: {} }]);
    s.write('d-bo', [nomme('device', 'd-bo', 'Volé')]);
    expect(s.state().listDevices().find((d) => d.device.id === 'd-bo')?.label).toBe('d-bo');
  });
});

describe('départ des règles (D-1206)', () => {
  const TEAM: TeamScope = { kind: 'team' };
  const site = share('site', 'd-ana');
  const LOT = 'project.site.d-ana';
  const NOW = RULES.edition;
  const start = (seqs?: Record<string, number>, editions?: number[]): TeamAct[] => rulesStart(seqs ? { [LOT]: Object.fromEntries(Object.entries(seqs).map(([id, seq]) => [id, at(seq)])) } : {}, editions);
  /** Ana et Dan sont administrateurs, Bo non ; chacun a tout reçu. */
  const trio = (): Story => {
    const s = new Story().join('d-ana', 'dan', true).join('d-ana', 'bo');
    s.write('d-ana', [{ kind: 'project-share', project: site }]);
    return s.sync('d-ana', 'd-dan', 'd-bo');
  };
  const edition = (s: Story, scope: TeamScope, seq: number, teamSeen: TeamSeen = {}): number => s.state().editionFor({ deviceId: 'd-bo', seq, scope, teamSeen });

  it('ce que l’administrateur avait reçu garde la règle d’alors, la suite non, même d’une personne qui dit ne rien savoir', () => {
    const s = trio();
    expect(edition(s, site, 1)).toBe(1);
    s.write('d-ana', start({ 'd-bo': 5 }));
    expect([5, 6].map((seq) => edition(s, site, seq))).toEqual([1, NOW]);
    expect(edition(s, site, 3, s.now())).toBe(NOW);
  });
  it('deux administrateurs qui ne se voient pas : ce que l’un des deux avait reçu garde la règle d’alors', () => {
    const s = trio();
    s.write('d-bo', []);
    s.sync('d-ana');
    s.write('d-ana', start({ 'd-bo': 8 }));
    s.write('d-dan', start({ 'd-bo': 5 }));
    expect([5, 8, 9].map((seq) => edition(s, site, seq))).toEqual([1, 1, NOW]);
    expect([1, 2].map((seq) => edition(s, TEAM, seq))).toEqual([1, NOW]);
  });
  it('un départ redit pour une autre portée ne rend pas l’ancienne règle à ce qui a suivi le premier', () => {
    const s = trio();
    s.write('d-ana', start());
    for (let i = 0; i < 3; i++) s.write('d-bo', []);
    s.sync('d-ana', 'd-dan');
    s.write('d-dan', start({ 'd-bo': 5 }));
    expect([1, 3].map((seq) => edition(s, TEAM, seq))).toEqual([NOW, NOW]);
    expect([5, 6].map((seq) => edition(s, site, seq))).toEqual([1, NOW]);
  });
  it('chaque édition a son départ : la suivante ne change rien à ce que la précédente jugeait', () => {
    const s = trio();
    s.write('d-ana', start({ 'd-bo': 5 }, [2]));
    expect(s.state().scopesBeforeStart()).toMatchObject({ isStarted: false, unstarted: [3, 4] });
    expect([5, 6, 9].map((seq) => edition(s, site, seq))).toEqual([1, 2, 2]);
    s.write('d-ana', start({ 'd-bo': 8 }, [3]));
    expect(s.state().scopesBeforeStart()).toMatchObject({ isStarted: false, unstarted: [4] });
    expect([5, 6, 8, 9].map((seq) => edition(s, site, seq))).toEqual([1, 2, 2, 3]);
    s.write('d-ana', start({ 'd-bo': 11 }, [4]));
    expect(s.state().scopesBeforeStart()).toMatchObject({ isStarted: true, unstarted: [] });
    expect([5, 6, 8, 9, 11, 12].map((seq) => edition(s, site, seq))).toEqual([1, 2, 2, 3, 3, 4]);
  });
});
