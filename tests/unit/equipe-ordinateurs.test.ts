/** D-533 : combien d'ordinateurs une personne inscrit elle-même. */
import { describe, expect, it } from 'vitest';
import type { TeamAct, TeamDevice } from '../../src/core/contracts/team';
import type { TeamActOp } from '../../src/core/team/acts';
import { admittedDevices, boundedHeads, DEVICE_SHARE, maybeAdmins, shareOf } from '../../src/core/team/devices';

const device = (id: string, memberId: string): TeamDevice => ({ id, memberId, label: id, signKey: id, exchangeKey: id, proof: '' });
const add = (id: string, memberId = 'bo'): TeamAct => ({ kind: 'device-add', device: device(id, memberId) });
let clock = 0;
const op = (deviceId: string, seq: number, acts: TeamAct[], stamp = String((clock += 1)).padStart(6, '0')): TeamActOp => ({ deviceId, seq, sha256: `${deviceId}-${seq}`, stamp, seen: {}, acts });
const debut = (): TeamActOp[] => [
  { ...op('d-ana', 1, [{ kind: 'open', name: 'Équipe', member: { id: 'ana', name: 'ana', personId: null, admin: true }, device: device('d-ana', 'ana') }]), sha256: 'racine' },
  op('d-ana', 2, [add('d-bo')]),
];
const calcul = (ops: readonly TeamActOp[]) => admittedDevices(ops, 'racine', (d) => !d.id.startsWith('faux'), (o) => o.deviceId === 'd-ana');
const admis = (ops: readonly TeamActOp[]) => calcul(ops).shares;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

describe('part d’ordinateurs', () => {
  it('un administrateur n’a pas de limite, une fiche fausse ne compte pas', () => {
    const ops = [...debut(), op('d-ana', 3, [...range(100).map((i) => add(`d-${i}`, `m${i}`)), add('faux')])];
    expect(admis(ops).size).toBe(102);
  });
  it('six de suite par le même, puis plus rien', () => {
    expect(range(7).map((i) => shareOf(DEVICE_SHARE, i))).toEqual([32, 16, 8, 4, 2, 1, 0]);
    expect([...admis([...debut(), op('d-bo', 1, range(9).map((i) => add(`d-bo${i}`)))]).keys()]).toEqual(['d-ana', 'd-bo', ...range(6).map((i) => `d-bo${i}`)]);
  });
  it('tous ses ordinateurs réunis ne dépassent jamais la part reçue', () => {
    const ops = debut();
    const file = ['d-bo'];
    for (let n = 0; file.length > 0 && n < 400; n++) {
      const par = file.shift()!;
      const siens = range(8).map((i) => `${par}.${i}`);
      ops.push(op(par, 1, siens.map((id) => add(id))));
      const recus = admis(ops);
      file.push(...siens.filter((id) => recus.has(id)));
    }
    expect(file).toEqual([]);
    expect([...admis(ops).keys()].filter((id) => id.startsWith('d-bo'))).toHaveLength(DEVICE_SHARE);
  });
  it('n’inscrit pas l’ordinateur d’un autre membre', () => {
    expect(admis([...debut(), op('d-bo', 1, [add('d-cy', 'cy')])]).has('d-cy')).toBe(false);
  });
  it('même résultat quel que soit l’ordre reçu, même avec une date fausse', () => {
    const ops = [...debut(), op('d-bo', 1, [add('d-1'), add('d-2')]), op('d-1', 1, [add('d-3')], '000000'), op('d-bo', 2, [add('d-4')]), op('d-3', 1, [add('d-5')], '000000')];
    const attendu = [...admis(ops)].sort();
    expect(attendu).toHaveLength(7);
    for (const i of range(ops.length)) expect([...admis([...ops.slice(i), ...ops.slice(0, i)].reverse())].sort()).toEqual(attendu);
  });
  it('ce qui arrive plus tard ne retire aucun ordinateur déjà admis', () => {
    const ops = [...debut(), op('d-bo', 1, [add('d-1')]), op('d-1', 1, range(9).map((i) => add(`d-1.${i}`))), op('d-bo', 2, range(9).map((i) => add(`d-bo.${i}`)))];
    for (const n of range(ops.length)) for (const [id, part] of admis(ops.slice(0, n + 1))) expect(admis(ops).get(id)).toBe(part);
  });
  it('un ordinateur inscrit au nom de deux personnes garde la part de chacune', () => {
    const debutADeux = [...debut(), op('d-ana', 3, [add('d-cy', 'cy')]), op('d-bo', 1, [add('d-0'), add('d-x')]), op('d-x', 1, [add('d-y')])];
    const apres = [...debutADeux, op('d-cy', 1, [add('d-x', 'cy')])];
    expect(admis(debutADeux).has('d-y')).toBe(true);
    for (const [id, part] of admis(debutADeux)) expect(admis(apres).get(id)).toBeGreaterThanOrEqual(part);
  });
  it('chaque ordinateur admis se rattache à la personne dont vient sa part, jamais à un nom inventé', () => {
    const { members } = calcul([...debut(), op('d-bo', 1, [add('d-1', 'inconnue'), add('d-1'), add('d-2', 'ana')])]);
    expect([members.get('d-1'), members.get('d-2')]).toEqual(['bo', undefined]);
  });
  it('une part épuisée se rend : un administrateur inscrit l’ordinateur de nouveau', () => {
    const plein = [...debut(), op('d-bo', 1, range(6).map((i) => add(`d-${i}`)))];
    expect([...calcul(plein).spent].sort()).toEqual(['d-5', 'd-bo']);
    // Qui a tenté d'aller au-delà n'en reçoit pas d'office.
    expect(calcul([...plein, op('d-bo', 2, range(6).map((i) => add(`f-${i}`)))]).spent.has('d-bo')).toBe(false);
    const rendu = [...plein, op('d-ana', 3, [add('d-bo')]), op('d-bo', 2, range(7).map((i) => add(`e-${i}`)))];
    expect(range(7).map((i) => admis(rendu).get(`e-${i}`))).toEqual([32, 16, 8, 4, 2, 1, undefined]);
    for (const [id, part] of admis(plein)) expect(admis(rendu).get(id)).toBe(part);
  });
  it('compte les parts rendues à chaque personne, pas ses ordinateurs inscrits un à un', () => {
    const ops = [...debut(), op('d-ana', 3, [add('d-bo'), add('d-bo-b')]), op('d-bo', 1, [add('d-1')]), op('d-ana', 4, [add('d-1')])];
    expect(calcul(ops).refills.get('bo')).toBe(2);
    expect(calcul(debut()).refills.get('bo')).toBe(0);
  });
  it('une liste trop longue garde des ordinateurs de chacun', () => {
    const heads = Object.fromEntries([...range(600).map((i) => [`x${i}`, 1_000 + i]), ['d-ana', 1], ['d-cy', 2]]);
    const gardes = boundedHeads(heads, (n: number) => n, (id) => (id.startsWith('x') ? 'bo' : id));
    expect(Object.keys(gardes)).toHaveLength(512);
    expect(gardes).toMatchObject({ 'd-ana': 1, 'd-cy': 2, x599: 1_599 });
    expect(boundedHeads({ a: 1 }, (n) => n, () => undefined)).toEqual({ a: 1 });
  });
});

describe('ordinateurs d’administrateurs possibles', () => {
  const nomme = (memberId: string): TeamAct => ({ kind: 'member-admin', memberId, admin: true, cut: {} });
  const voit = (ops: readonly TeamActOp[]) => [...maybeAdmins(ops, 'racine')].sort();
  it('part du créateur, de proche en proche, dans tous les ordres', () => {
    const ops = [...debut(), op('d-ana', 3, [nomme('bo')]), op('d-bo', 1, [add('d-bo2'), nomme('cy')]), op('d-bo2', 1, [add('d-cy', 'cy')])];
    expect(voit(ops)).toEqual(['d-ana', 'd-bo', 'd-bo2', 'd-cy']);
    expect(voit([...ops].reverse())).toEqual(voit(ops));
  });
  it('personne n’y entre de lui-même', () => {
    const ops = [...debut(), op('d-bo', 1, [nomme('bo'), add('d-bo', 'ana'), add('d-bo2', 'ana'), { kind: 'open', device: device('d-bo', 'ana'), member: { id: 'bo', name: 'Bo', admin: true } } as unknown as TeamAct])];
    expect(voit(ops)).toEqual(['d-ana']);
  });
});
