/** D-545 : une personne ou un ordinateur inscrit deux fois, une nomination qui suit une fin de nomination, et la durée du calcul. */
import { describe, expect, it } from 'vitest';
import type { TeamAct } from '../../src/core/contracts/team';
import type { TeamActOp } from '../../src/core/team/acts';
import { demote, deviceOf, Histoire, invite, people, remove, removeDevice } from '../helpers/equipe-histoire';

const membre = (id: string, admin = false): TeamAct => invite(id, admin)[0]!;
const fiche = (id: string, memberId: string): TeamAct => ({ kind: 'device-add', device: deviceOf(id, memberId) });
const RESTENT = ['d-bo', 'd-cy', 'd-dan', 'd-eli', 'd-fay'];

/** Ana crée l'équipe ; cy invite les autres ; `par` retire ana, et tous l'ont reçu. */
const sansAna = (par: string): Histoire => {
  const h = new Histoire().join('d-ana', 'cy', true);
  h.write('d-cy', invite('bo', true));
  for (const id of ['dan', 'eli', 'fay']) h.write('d-cy', invite(id));
  h.sync('d-ana', ...RESTENT);
  for (const d of ['d-ana', ...RESTENT]) h.write(d, []);
  h.sync('d-ana', ...RESTENT);
  h.write(par, [remove('ana')]);
  h.sync(...RESTENT);
  for (const d of RESTENT) h.write(d, []);
  h.sync(...RESTENT);
  expect(people(h.state())).toBe('ana- bo* cy* dan eli fay');
  h.forget('d-ana');
  return h;
};

describe('réinscrire quelqu’un ne change rien à ce que l’équipe a déjà reçu', () => {
  const ids = ['bo', 'cy', 'dan', 'eli', 'fay'];
  const cas: [string, string, TeamAct[][]][] = [
    ['un administrateur, avec son rang', 'd-bo', [[membre('bo', true)]]],
    ['un administrateur, comme simple membre', 'd-bo', [[membre('bo')]]],
    ['tout le monde, puis des retraits', 'd-bo', [ids.map((id) => membre(id)), ids.map(remove)]],
    ['les simples membres, puis un retrait', 'd-bo', [['dan', 'eli', 'fay'].map((id) => membre(id)), [remove('bo')]]],
    ['la fiche d’un ordinateur', 'd-bo', [[fiche('d-bo', 'bo')]]],
    ['les personnes et leurs ordinateurs, puis un retrait', 'd-cy', [ids.filter((id) => id !== 'cy').flatMap((id) => [membre(id), fiche(`d-${id}`, id)]), [remove('cy')]]],
  ];
  it.each(cas)('%s', (_, par, suite) => {
    const h = sansAna(par);
    for (const acts of suite) h.write('d-ana', acts);
    expect(people(h.state())).toBe('ana- bo* cy* dan eli fay');
    expect(h.state().listDevices().filter((d) => !d.removed).map((d) => d.device.id).sort()).toEqual(RESTENT);
  });
  it('l’ordinateur du créateur ne tient sa place de personne, même si un autre redonne sa fiche', () => {
    const h = new Histoire().join('d-ana', 'bo', true).join('d-ana', 'fay');
    h.write('d-ana', [remove('bo')]);
    h.write('d-bo', [fiche('d-ana', 'ana'), ...invite('y', true)]);
    h.learn(['d-y'], [h.op('d-bo', 1)]);
    h.write('d-y', [removeDevice('d-ana')]);
    h.sync('d-fay');
    h.write('d-fay', []);
    expect(people(h.state())).toBe('ana* bo- fay');
  });
});

describe('fin de nomination, puis nouvelle nomination', () => {
  const equipe = (...admins: string[]): string => {
    const h = new Histoire().join('d-ana', 'bo', true).join('d-ana', 'dan');
    for (const id of admins) h.join('d-ana', id, true);
    h.write('d-ana', [demote('bo')]);
    h.sync('d-bo', 'd-dan', ...admins.map((id) => `d-${id}`));
    // Il cite la fin de sa nomination : ce retrait ne vaut rien, et ce qui suit n'y change rien.
    h.write('d-bo', [remove('ana')]);
    h.write('d-ana', [{ kind: 'member-admin', memberId: 'bo', admin: true, cut: {} }]);
    return people(h.state());
  };
  it('un retrait écrit entre les deux ne vaut rien', () => expect(equipe('cy')).toBe('ana* bo* cy* dan'));
  it('l’équipe garde un administrateur', () => expect(equipe()).toBe('ana* bo* dan'));
});

it('écarter l’un de ses ordinateurs n’est pas une voix contre soi', () => {
  const h = new Histoire().join('d-ana', 'bo', true).join('d-ana', 'dan').second('d-bo', 'bo');
  h.write('d-bo2', [remove('ana')]);
  h.learn(['d-ana'], [h.op('d-bo2', 1)]);
  h.write('d-ana', [remove('bo')]);
  h.write('d-bo', [removeDevice('d-bo2')]);
  expect(people(h.state())).toBe('ana*? bo*? dan');
});

describe('durée du calcul', () => {
  const duree = (fn: () => void): number => {
    const debut = performance.now();
    fn();
    return performance.now() - debut;
  };
  it('cent personnes nommées ensemble, qui se retirent toutes les unes les autres', () => {
    const h = new Histoire().join('d-ana', 'bo', true).join('d-ana', 'cy', true).join('d-ana', 'dan');
    const ids = Array.from({ length: 100 }, (_, i) => `y${String(i)}`);
    h.write('d-bo', ids.flatMap((id) => invite(id, true)));
    h.learn(ids.map((id) => `d-${id}`), [h.op('d-bo', 1)]);
    for (const id of ids) h.write(`d-${id}`, [...ids.filter((x) => x !== id).map(remove), remove('ana')]);
    // Environ 2 s ; plus de 30 s si chaque retrait se compare à tous les autres sans rien garder.
    expect(duree(() => h.state())).toBeLessThan(15_000);
  }, 60_000);

  /** `n` personnes, `m` lots, chacun cite tout ce qui existe. */
  const grande = (n: number, m: number): Histoire => {
    const h = new Histoire();
    const ids = Array.from({ length: n - 1 }, (_, i) => `p${String(i)}`);
    ids.forEach((id, i) => h.write('d-ana', invite(id, i < 3)));
    const last = new Map([['d-ana', h.ops.at(-1)!]]);
    const devices = ['d-ana', ...ids.map((id) => `d-${id}`)];
    for (let i = 0; i < m; i += 1) {
      const deviceId = devices[(i * 7) % devices.length]!;
      const seq = (last.get(deviceId)?.seq ?? 0) + 1;
      const op: TeamActOp = {
        deviceId,
        seq,
        sha256: `${deviceId}-${String(seq)}`,
        stamp: `${String(5000 + i).padStart(6, '0')} ${deviceId}`,
        seen: Object.fromEntries([...last].filter(([id]) => id !== deviceId).map(([id, o]) => [id, { seq: o.seq, sha256: o.sha256 }])),
        acts: [],
      };
      h.ops.push(op);
      last.set(deviceId, op);
    }
    return h;
  };
  it('une grande équipe : ce qu’écrit un simple membre ne demande aucun calcul de plus, un vrai litige reste court', () => {
    const h = grande(60, 5000);
    const contre = (deviceId: string, memberId: string): TeamActOp => {
      const last = h.ops.findLast((op) => op.deviceId === deviceId)!;
      return { ...last, seq: last.seq + 1, sha256: `${deviceId} fin`, stamp: `999999 ${deviceId}`, acts: [remove(memberId)] };
    };
    expect(h.state([...h.ops, contre('d-p5', 'ana')]).settled).toBe('');
    const litige = [...h.ops, contre('d-ana', 'p0'), contre('d-p0', 'ana')];
    // Moins de 0,3 s ici.
    expect(duree(() => expect(people(h.state(litige))).toContain('ana*? p0*?'))).toBeLessThan(5_000);
  }, 60_000);
});
