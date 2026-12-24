/** D-547 : ce qu'une feuille de secours peut faire dans l'équipe, calculé depuis l'ensemble des lots reçus. */
import { describe, expect, it } from 'vitest';
import type { TeamAct, TeamDevice, TeamHeads, TeamSeal } from '../../src/core/contracts/team';
import { TeamState, type TeamActOp } from '../../src/core/team/acts';
import { admittedDevices } from '../../src/core/team/devices';

const PROOFS = { device: (d: TeamDevice) => d.proof === `ok ${d.id} ${d.memberId} ${d.rescue === true}`, seals: () => true };
const device = (id: string, memberId: string, rescue = false): TeamDevice => ({ id, memberId, label: id, signKey: id, exchangeKey: id, proof: `ok ${id} ${memberId} ${rescue}`, ...(rescue ? { rescue: true as const } : {}) });
const member = (id: string, admin = false) => ({ id, name: id, personId: null, admin });
const add = (id: string, memberId: string, rescue = false): TeamAct => ({ kind: 'device-add', device: device(id, memberId, rescue) });
const drop = (deviceId: string): TeamAct => ({ kind: 'device-remove', deviceId, cut: {} });
const wrap = (deviceId: string) => ({ deviceId, ephemeral: 'e', iv: 'i', data: 'd', tag: 't' });
const cle = (keyId: string, ...pour: string[]): TeamAct => ({ kind: 'key-turn', scope: { kind: 'team' }, keyId, for: pour.map(wrap) });

class Recit {
  ops: TeamActOp[] = [];
  private readonly seen = new Map<string, TeamHeads>();
  private clock = 100;
  constructor() {
    this.lot('ana-1', [{ kind: 'open', name: 'Équipe', member: member('ana', true), device: device('ana-1', 'ana') }, cle('k1', 'ana-1')]);
  }
  lot(par: string, acts: TeamAct[], extra: Partial<TeamActOp> = {}): TeamActOp {
    const seq = this.ops.filter((o) => o.deviceId === par).length + 1;
    const { [par]: _own, ...seen } = this.seen.get(par) ?? {};
    const op = { deviceId: par, seq, sha256: `${par} ${seq}`, stamp: String((this.clock += 1)).padStart(6, '0'), seen, acts, ...extra };
    this.ops.push(op);
    return op;
  }
  recoit(...ids: string[]): this {
    const dernier = new Map(this.ops.map((o) => [o.deviceId, o]));
    for (const op of this.ops) if (op.seq > dernier.get(op.deviceId)!.seq) dernier.set(op.deviceId, op);
    for (const id of ids) this.seen.set(id, Object.fromEntries([...dernier].map(([d, o]) => [d, { seq: o.seq, sha256: o.sha256 }])));
    return this;
  }
  etat(ops = this.ops): TeamState {
    return new TeamState(ops, { teamId: 't', root: 'ana-1 1' }, PROOFS);
  }
}
const la = (e: TeamState): string[] => e.listDevices().filter((d) => !d.removed).map((d) => d.device.id).sort();
const refuses = (e: TeamState, lot: string) => e.refusedActs.get(lot) ?? [];

/** Ana, seule administratrice, a imprimé sa feuille ; Bo est là. */
function imprimee(): Recit {
  const r = new Recit();
  r.lot('ana-1', [{ kind: 'member-add', member: member('bo') }, add('bo-1', 'bo'), cle('k1', 'bo-1')]);
  r.lot('ana-1', [add('feuille', 'ana', true), cle('k1', 'feuille')]);
  return r.recoit('bo-1', 'feuille');
}
const usage = (neuf = 'ana-2'): TeamAct[] => [add(neuf, 'ana'), drop('ana-1'), drop('feuille'), cle('k1', neuf)];

describe('la feuille sert', () => {
  it('un seul lot : l’ordinateur neuf entre, le perdu et la feuille sortent, et la suite se fait sans elle', () => {
    const r = imprimee();
    r.lot('feuille', usage());
    const e = r.etat();
    expect(refuses(e, 'feuille 1')).toEqual([]);
    expect(la(e)).toEqual(['ana-2', 'bo-1']);
    expect(e.listMembers().find((m) => m.id === 'ana')).toMatchObject({ admin: true, removed: false });
    r.recoit('ana-2');
    r.lot('ana-2', [cle('k2', 'ana-2', 'bo-1'), { kind: 'member-add', member: member('cy') }]);
    const f = r.etat();
    expect(refuses(f, 'ana-2 1')).toEqual([]);
    expect(f.usableKeyId({ kind: 'team' })).toBe('k2');
  });
  it('le résultat ne dépend pas de l’ordre d’arrivée', () => {
    const r = imprimee();
    r.lot('feuille', usage());
    r.recoit('ana-2');
    r.lot('ana-2', [cle('k2', 'ana-2', 'bo-1')]);
    const image = (ops: TeamActOp[]) => JSON.stringify([la(r.etat(ops)), [...r.etat(ops).refusedActs]]);
    const attendu = image(r.ops);
    for (let i = 1; i < r.ops.length; i++) expect(image([...r.ops.slice(i), ...r.ops.slice(0, i)].reverse())).toBe(attendu);
  });
  it('l’ordinateur entre avec la part de son inscription, comme inscrit par un administrateur', () => {
    const r = imprimee();
    r.lot('feuille', usage());
    const { shares } = admittedDevices(r.ops, 'ana-1 1', PROOFS.device, () => true);
    expect(shares.has('ana-2')).toBe(true);
  });
});

describe('la feuille ne fait rien d’autre', () => {
  const refuse = (acts: TeamAct[], reste = ['ana-1', 'bo-1', 'feuille']): void => {
    const r = imprimee();
    r.lot('feuille', acts);
    const e = r.etat();
    expect(la(e)).toEqual(reste);
    expect(refuses(e, 'feuille 1')).toHaveLength(acts.length);
    expect(e.judge({ deviceId: 'feuille', seq: 1, scope: { kind: 'team' }, teamSeen: { 'ana-1': 3, 'bo-1': 0, feuille: 1 } })).toEqual({ ok: false, reason: 'access' });
  };
  it.each<[string, TeamAct[]]>([
    ['un ordinateur pour quelqu’un d’autre', [add('eve', 'bo'), drop('feuille')]],
    ['une autre feuille', [add('feuille-2', 'ana', true), drop('feuille')]],
    ['sans se retirer elle-même', [add('ana-2', 'ana'), drop('ana-1')]],
    ['sans se retirer en dernier', [add('ana-2', 'ana'), drop('feuille'), drop('ana-1')]],
    ['deux ordinateurs', [add('ana-2', 'ana'), add('ana-3', 'ana'), drop('feuille')]],
    ['l’ordinateur d’un autre membre', [add('ana-2', 'ana'), drop('bo-1'), drop('feuille')]],
    ['un ordinateur que personne ne connaît', [add('ana-2', 'ana'), drop('inconnu'), drop('feuille')]],
    ['une nomination', [...usage(), { kind: 'member-admin', memberId: 'bo', admin: true, cut: {} }]],
    ['un retrait de membre', [...usage(), { kind: 'member-remove', memberId: 'bo', cut: {} }]],
    ['la clé d’une autre portée', [...usage(), { kind: 'key-turn', scope: { kind: 'admins' }, keyId: 'k9', for: [wrap('ana-2')] }]],
    ['une clé qu’elle garde pour elle', [...usage(), cle('k9', 'feuille')]],
    ['un retrait seul', [drop('ana-1')]],
    ['un retrait qui dit jusqu’où valent les lots du perdu', [add('ana-2', 'ana'), { kind: 'device-remove', deviceId: 'ana-1', cut: { admins: {} } }, drop('feuille')]],
    ['rien', [{ kind: 'profile-set', profile: { id: 'p', name: 'x', cells: {} }, cut: {} }]],
  ])('%s', (_quoi, acts) => refuse(acts));
  it('elle ne témoigne pas d’un double de l’ordinateur perdu', () => {
    const r = imprimee();
    const faux = r.lot('ana-1', [{ kind: 'member-add', member: member('cy') }]);
    const sceau = (data: string) => ({ header: { teamId: 't', scope: { kind: 'team' }, deviceId: 'ana-1', seq: faux.seq }, data }) as unknown as TeamSeal;
    r.lot('bo-1', [{ kind: 'device-forked', first: sceau('un'), second: sceau('deux') }]);
    r.lot('feuille', usage(), { seen: { 'ana-1': { seq: faux.seq, sha256: faux.sha256 } } });
    expect(r.etat().wantedVersions({ kind: 'team' })).toEqual([]);
    expect(r.etat().listMembers().map((m) => m.id)).toEqual(['ana', 'bo']);
  });
  it('un second lot, même juste, ne compte pas', () => {
    const r = imprimee();
    r.lot('feuille', usage());
    r.lot('feuille', usage('ana-3'));
    expect(la(r.etat())).toEqual(['ana-2', 'bo-1']);
    expect(refuses(r.etat(), 'feuille 2')).toHaveLength(4);
  });
  it('elle ne lit et n’écrit aucun projet, et ne retient personne', () => {
    const r = imprimee();
    const projet = { kind: 'project' as const, id: 'p', by: 'ana-1' };
    r.lot('ana-1', [{ kind: 'project-share', project: projet }]);
    const e = r.etat();
    expect(e.readersOf(projet).map((d) => d.id)).toEqual(['ana-1']);
    expect(e.readersOf({ ...projet, kind: 'time' }).map((d) => d.id)).toEqual(['ana-1']);
    expect(e.readersOf({ kind: 'admins' }).map((d) => d.id)).toEqual(['ana-1']);
    expect(e.readersOf({ kind: 'team' }).map((d) => d.id)).toEqual(['ana-1', 'bo-1', 'feuille']);
    for (const scope of [projet, { kind: 'admins' as const }]) expect(e.judge({ deviceId: 'feuille', seq: 1, scope, teamSeen: { 'ana-1': 4, feuille: 1 } })).toEqual({ ok: false, reason: 'access' });
    expect(e.listComputers().map((d) => d.device.id)).toEqual(['ana-1', 'bo-1']);
  });
  it('un retrait de la feuille ne laisse rien à compléter', () => {
    const r = imprimee();
    r.lot('ana-1', [drop('feuille')]);
    expect(la(r.etat())).toEqual(['ana-1', 'bo-1']);
    expect(r.etat().openCuts()).toEqual([]);
  });
});

describe('qui inscrit une feuille', () => {
  it('un administrateur n’en inscrit pas au nom d’un autre', () => {
    const r = imprimee();
    r.lot('ana-1', [add('feuille-bo', 'bo', true)]);
    expect(la(r.etat())).toEqual(['ana-1', 'bo-1', 'feuille']);
  });
  it('sa propre fiche la dit feuille, même si une autre fiche du même ordinateur le tait', () => {
    const r = imprimee();
    r.lot('ana-1', [add('feuille', 'ana')]);
    r.lot('feuille', [{ kind: 'member-admin', memberId: 'bo', admin: true, cut: {} }]);
    expect(r.etat().isSheet('feuille')).toBe(true);
    expect(refuses(r.etat(), 'feuille 1')).toEqual([0]);
  });
});

describe('croisements', () => {
  it('annulée, puis utilisée par quelqu’un qui le savait ou non : personne n’entre', () => {
    const r = imprimee();
    r.lot('ana-1', [drop('feuille')]);
    r.lot('feuille', usage());
    // L'annulation l'emporte, même tue ou pas encore reçue : un papier égaré ne retire personne.
    expect(la(r.etat())).toEqual(['ana-1', 'bo-1']);
    const s = imprimee();
    s.lot('ana-1', [drop('feuille')]);
    s.recoit('feuille');
    s.lot('feuille', usage());
    expect(la(s.etat())).toEqual(['ana-1', 'bo-1']);
  });
  it('croisée avec l’ordinateur perdu, un autre administrateur tranche et l’ordinateur neuf entre', () => {
    const r = new Recit();
    r.lot('ana-1', [{ kind: 'member-add', member: member('bo', true) }, add('bo-1', 'bo'), add('feuille', 'ana', true), cle('k1', 'bo-1', 'feuille')]);
    r.recoit('feuille', 'bo-1');
    r.lot('ana-1', [drop('feuille')]);
    r.lot('feuille', usage());
    expect(la(r.etat())).toEqual(['ana-1', 'bo-1']);
    expect(r.etat().listConflicts()).toEqual([{ memberId: 'ana', deviceIds: ['ana-1', 'feuille'] }]);
  });
  it.each([['l’ordinateur', 'bo-1', ['ana-1', 'bo-2']], ['la feuille', 'feuille', ['ana-1', 'bo-1']]])('un administrateur dit perdu %s', (_quoi, perdu, reste) => {
    const r = new Recit();
    r.lot('ana-1', [{ kind: 'member-add', member: member('bo', true) }, add('bo-1', 'bo')]);
    r.recoit('bo-1');
    r.lot('bo-1', [add('feuille', 'bo', true), cle('k1', 'feuille')]);
    r.recoit('feuille');
    r.lot('bo-1', [drop('feuille')]);
    r.lot('feuille', [add('bo-2', 'bo'), drop('bo-1'), drop('feuille'), cle('k1', 'bo-2')]);
    expect(la(r.etat())).toEqual(['ana-1', 'bo-1']);
    r.recoit('ana-1');
    r.lot('ana-1', [drop(perdu)]);
    for (const ops of [r.ops, [...r.ops].reverse()]) {
      expect(la(r.etat(ops))).toEqual(reste);
      expect(r.etat(ops).listConflicts()).toEqual([]);
    }
  });
  it('remplacée, puis retrouvée par quelqu’un d’autre : la neuve reste bonne, et la suite de la personne aussi', () => {
    const r = imprimee();
    r.lot('ana-1', [drop('feuille'), add('feuille-2', 'ana', true), cle('k2', 'ana-1', 'feuille-2')]);
    r.lot('ana-1', [{ kind: 'member-add', member: member('cy') }, add('cy-1', 'cy')]);
    r.lot('feuille', [add('eve', 'ana'), drop('ana-1'), drop('feuille-2'), drop('feuille'), cle('k1', 'eve')]);
    expect(la(r.etat())).toEqual(['ana-1', 'bo-1', 'cy-1', 'feuille-2']);
    // La neuve sert ensuite comme prévu.
    r.recoit('feuille-2');
    r.lot('feuille-2', [add('ana-2', 'ana'), drop('ana-1'), drop('feuille-2'), cle('k2', 'ana-2')]);
    expect(la(r.etat())).toEqual(['ana-2', 'bo-1', 'cy-1']);
  });
  it('personne démise entre-temps : l’ordinateur neuf entre, sans droit d’administrateur', () => {
    const r = new Recit();
    r.lot('ana-1', [{ kind: 'member-add', member: member('bo', true) }, add('bo-1', 'bo')]);
    r.recoit('bo-1');
    r.lot('bo-1', [add('feuille', 'bo', true), cle('k1', 'feuille')]);
    r.recoit('ana-1', 'feuille');
    r.lot('ana-1', [{ kind: 'member-admin', memberId: 'bo', admin: false, cut: {} }]);
    r.recoit('feuille');
    r.lot('feuille', [add('bo-2', 'bo'), drop('bo-1'), drop('feuille'), cle('k1', 'bo-2')]);
    expect(la(r.etat())).toEqual(['ana-1', 'bo-2']);
    expect(r.etat().listMembers().find((m) => m.id === 'bo')).toMatchObject({ admin: false });
  });
  it('personne retirée entre-temps : la feuille ne sert plus', () => {
    const r = new Recit();
    r.lot('ana-1', [{ kind: 'member-add', member: member('bo', true) }, add('bo-1', 'bo')]);
    r.recoit('bo-1');
    r.lot('bo-1', [add('feuille', 'bo', true), cle('k1', 'feuille')]);
    r.recoit('ana-1', 'feuille');
    r.lot('ana-1', [{ kind: 'member-remove', memberId: 'bo', cut: {} }]);
    r.lot('feuille', [add('bo-2', 'bo'), drop('bo-1'), drop('feuille'), cle('k1', 'bo-2')]);
    expect(la(r.etat())).toEqual(['ana-1']);
  });
  it('servie deux fois sans se voir : la même issue partout, dans les deux ordres', () => {
    const r = imprimee();
    const un = { ...r.lot('feuille', usage('ana-2')), sha256: 'un' };
    r.ops.pop();
    const deux = { ...r.lot('feuille', usage('ana-3')), sha256: 'deux' };
    r.ops.pop();
    const sceau = (sha256: string) => ({ header: { teamId: 't', scope: { kind: 'team' }, deviceId: 'feuille', seq: 1 }, data: sha256 }) as unknown as TeamSeal;
    const preuve: TeamActOp = { deviceId: 'bo-1', seq: 1, sha256: 'bo-1 1', stamp: '000900', seen: { 'ana-1': { seq: 3, sha256: 'ana-1 3' } }, acts: [{ kind: 'device-forked', first: sceau('un'), second: sceau('deux') }] };
    const issues = [un, deux].map((tenu) => la(r.etat([...r.ops, tenu, preuve])));
    expect(issues[0]).toEqual(issues[1]);
    expect(issues[0]).toEqual(['ana-1', 'bo-1']);
  });
});
