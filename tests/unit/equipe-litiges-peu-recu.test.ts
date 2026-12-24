/**
 * D-545 : un administrateur est démis ou retiré, et peu de gens l'ont reçu quand il répond. Au pire, le cas reste à confirmer : personne d'autre ne sort.
 * `ESSAIS` allonge le tirage, `DEPUIS` en change, comme dans `equipe-litiges-hasard.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { TeamAct } from '../../src/core/contracts/team';
import { demote, deviceOf, dice, Histoire, invite, people, remove, removeDevice } from '../helpers/equipe-histoire';

const nomme = (id: string): TeamAct => ({ kind: 'member-admin', memberId: id, admin: true, cut: {} });
/** Tous ont reçu l'équipe et l'ont dit. */
const equipe = (admins: readonly string[], simples: readonly string[] = []): Histoire => {
  const h = new Histoire();
  for (const id of admins) h.join('d-ana', id, true);
  for (const id of simples) h.join('d-ana', id);
  tousDisent(h);
  return h;
};
const tousDisent = (h: Histoire): void => {
  h.sync(...h.devices());
  for (const d of h.devices()) h.write(d, []);
  h.sync(...h.devices());
};

describe('Cy, qui dit ne rien avoir reçu, retire tous les autres administrateurs', () => {
  it.each([
    ['démet', demote('cy'), 1],
    ['démet', demote('cy'), 2],
    ['retire', remove('cy'), 1],
    ['retire', remove('cy'), 2],
  ])('Bo %s Cy (%o), qui répond en %i lots : tout attend, et un autre administrateur peut choisir', (_, geste, lots) => {
    const h = equipe(['bo', 'cy', 'dan'], ['eli']);
    h.write('d-bo', [geste]);
    if (lots === 1) h.write('d-cy', [remove('bo'), remove('ana'), remove('dan')]);
    else {
      h.write('d-cy', [remove('bo')]);
      h.write('d-cy', [remove('ana'), remove('dan')]);
    }
    const membres = h.state().listMembers();
    expect(membres.filter((m) => m.removed)).toEqual([]);
    expect(membres.filter((m) => m.admin).map((m) => m.id).sort()).toEqual(['ana', 'bo', 'cy', 'dan']);
    expect(h.state().listDisputes()).not.toEqual([]);
    h.sync('d-ana');
    h.write('d-ana', [remove('cy')]);
    expect(people(h.state())).toBe('ana* bo* cy- dan* eli');
  });
});

it.each([
  ['jamais démis', false],
  ['démis puis renommé, il y a longtemps', true],
])('Bo, %s, et Cy se retirent l’un l’autre : le vieux geste n’est pas une voix', (_, deja) => {
  const h = equipe(['bo', 'cy', 'dan'], ['eli']);
  if (deja) {
    h.write('d-ana', [demote('bo')]);
    tousDisent(h);
    h.write('d-ana', [nomme('bo')]);
    tousDisent(h);
  }
  h.write('d-bo', [remove('cy')]);
  h.write('d-cy', [remove('bo')]);
  const state = h.state();
  expect(state.listMembers().filter((m) => m.removed)).toEqual([]);
  expect(state.listDisputes().flatMap((d) => d.parties).sort()).toEqual(['bo', 'cy']);
});

it('trois administrateurs : Cy, sorti par Bo qu’il connaissait administrateur, ne sort pas Ana en taisant qu’elle l’a renommé', () => {
  const h = equipe(['cy', 'bo']);
  const autres = ['d-ana', 'd-bo'];
  h.write('d-cy', [demote('bo')]);
  h.sync(...autres);
  h.write('d-ana', [nomme('bo')]);
  h.sync(...autres);
  h.write('d-bo', [remove('cy')]);
  h.sync(...autres);
  for (const d of autres) h.write(d, []);
  h.write('d-cy', [remove('ana')]);
  expect(h.state().listMembers().filter((m) => m.id !== 'cy' && m.removed)).toEqual([]);
});

describe('Cy a nommé Pat, que Bo a démis au vu de tous ; Cy le renomme en taisant sa propre sortie', () => {
  const avecPat = (): Histoire => {
    const h = equipe(['bo', 'cy', 'dan'], ['eli']);
    h.write('d-cy', invite('pat', true));
    tousDisent(h);
    h.write('d-bo', [demote('pat')]);
    tousDisent(h);
    return h;
  };
  it('tous deux retirent Bo : la voix de Pat ne suffit pas à le sortir', () => {
    const h = avecPat();
    h.write('d-bo', [remove('cy')]);
    const renomme = h.write('d-cy', [nomme('pat'), remove('bo')]);
    h.learn(['d-pat'], [renomme]);
    h.write('d-pat', [remove('bo')]);
    expect(h.state().listMembers().filter((m) => m.removed)).toEqual([]);
    expect(h.state().listDisputes().flatMap((d) => d.parties)).toEqual(expect.arrayContaining(['bo', 'cy']));
  });
  it.each([
    ['démis', demote('cy')],
    ['sorti', remove('cy')],
  ])('Cy, %s par Ana, la retire ; Pat retire Dan, étranger à l’affaire : Dan reste', (_, geste) => {
    const h = avecPat();
    h.write('d-ana', [geste]);
    const renomme = h.write('d-cy', [nomme('pat')]);
    h.learn(['d-pat'], [renomme]);
    h.write('d-cy', [remove('ana')]);
    h.write('d-pat', [remove('dan')]);
    const admins = h.state().listMembers().filter((m) => m.admin && !m.removed).map((m) => m.id);
    expect(admins).toEqual(expect.arrayContaining(['ana', 'bo', 'dan']));
  });
  /** Pat n'apprend que ce que Cy lui dit. */
  const ditAPat = (h: Histoire): void => {
    h.learn(['d-pat'], [h.op('d-cy', h.lastOf('d-cy'))]);
  };
  it.each([[['fay', 'gus']], [['fay', 'gus', 'hal', 'ida']]])('démis par Ana et sorti par Bo, Cy les retire tous deux : Pat n’est pas juge (%o)', (simples) => {
    const h = equipe(['bo', 'cy'], simples);
    h.write('d-cy', invite('pat', true));
    tousDisent(h);
    h.write('d-bo', [demote('pat')]);
    tousDisent(h);
    h.write('d-ana', [demote('cy')]);
    h.sync('d-bo');
    h.write('d-bo', [remove('cy')]);
    h.write('d-cy', [nomme('pat'), remove('bo')]);
    h.write('d-cy', [remove('ana')]);
    ditAPat(h);
    h.write('d-pat', []);
    const membres = h.state().listMembers();
    for (const id of ['ana', 'bo']) expect(membres.find((m) => m.id === id)).toMatchObject({ admin: true, removed: false });
  });
  it.each([
    ['avant de le renommer', [remove('pat')], [nomme('pat')]],
    ['après l’avoir renommé', [nomme('pat')], [remove('pat')]],
  ])('Cy retire aussi Pat, %s : sa démission compte encore, et leurs deux voix ne sortent pas Ana', (_, un, deux) => {
    const h = avecPat();
    h.write('d-ana', [demote('cy')]);
    h.write('d-cy', un);
    if (un[0]!.kind === 'member-admin') ditAPat(h);
    h.write('d-cy', deux);
    if (deux[0]!.kind === 'member-admin') ditAPat(h);
    h.write('d-pat', [remove('ana')]);
    h.write('d-cy', [remove('ana')]);
    expect(h.state().listMembers().find((m) => m.id === 'ana')).toMatchObject({ admin: true, removed: false });
  });
});

describe('Bo démet Dan et sort Pat, que Dan avait nommé ; en taisant cela, Pat sort Bo et Dan sort Ana', () => {
  it.each([
    ['jamais démis', null],
    ['déjà démis puis renommé par Bo', 'd-bo'],
    ['déjà démis par Bo puis renommé par Ana', 'd-ana'],
  ])('Dan, %s : son retrait attend avec sa démission, puis tombe quand Ana choisit', (_, renommePar) => {
    const h = equipe(['bo', 'cy', 'dan'], ['fay', 'gus']);
    h.write('d-dan', invite('pat', true));
    tousDisent(h);
    if (renommePar !== null) {
      h.write('d-bo', [demote('dan')]);
      h.sync(...h.devices());
      h.write(renommePar, [nomme('dan')]);
      tousDisent(h);
    }
    h.write('d-bo', [demote('dan')]);
    h.write('d-bo', [remove('pat')]);
    const retrait = h.write('d-dan', [remove('ana')]);
    h.write('d-pat', [remove('bo')]);
    const state = h.state();
    expect(state.listMembers().filter((m) => m.removed)).toEqual([]);
    expect(state.pendingActs.get(`d-dan ${String(retrait.seq)}`)).toEqual([0]);
    h.sync('d-ana');
    h.write('d-ana', [remove('pat')]);
    expect(people(h.state())).toBe('ana* bo* cy* dan fay gus pat-');
  });
});

it('Ana démet Cy, le renomme, puis le démet encore : le second geste n’est pas une redite du premier', () => {
  const h = equipe(['bo', 'cy'], ['fay', 'gus', 'hal', 'ida']);
  h.write('d-cy', invite('p1'));
  h.write('d-cy', invite('p2', true));
  h.sync(...h.devices());
  h.write('d-bo', [demote('p2')]);
  h.sync(...h.devices());
  h.write('d-ana', [demote('cy')]);
  h.write('d-ana', [nomme('cy')]);
  tousDisent(h);
  h.write('d-ana', [demote('cy')]);
  h.write('d-ana', [remove('p2')]);
  for (const d of ['d-fay', 'd-ida']) {
    h.sync(d);
    h.write(d, []);
  }
  h.learn(['d-p1'], [h.write('d-cy', [nomme('p1'), nomme('p2')])]);
  const retrait = h.write('d-p1', [remove('ana')]);
  h.write('d-p2', [nomme('p1')]);
  h.learn(['d-cy', 'd-p2'], [retrait]);
  h.write('d-cy', []);
  h.write('d-p2', []);
  h.sync('d-bo');
  h.write('d-bo', []);
  expect(h.state().listMembers().find((m) => m.id === 'ana')).toMatchObject({ admin: true, removed: false });
});

const ESSAIS = Number(process.env['ESSAIS'] ?? 400);
const DEPUIS = Number(process.env['DEPUIS'] ?? 0);
const PAR_CAS = 100;
describe('au hasard : un seul menteur, face à deux administrateurs honnêtes ou plus', () => {
  type Roll = (n: number) => number;
  const pick = <T>(roll: Roll, from: readonly T[]): T => from[roll(from.length)]!;

  const essai = (seed: number): void => {
    const roll = dice(seed);
    const h = new Histoire();
    const admins = ['ana', ...['bo', 'cy', 'dan', 'eli'].slice(0, 2 + roll(3))];
    const simples = ['fay', 'gus', 'hal', 'ida', 'joe'].slice(0, roll(6));
    const complices = simples.length > 1 && roll(3) === 0 ? ['x1'] : [];
    for (const id of admins.slice(1)) h.join('d-ana', id, true);
    for (const id of [...simples, ...complices]) h.join('d-ana', id);
    if (roll(3) === 0) {
      const id = pick(roll, admins);
      h.second(`d-${id}`, id);
    }
    const chefs = (): string[] => h.state().listMembers().filter((m) => m.admin && !m.removed).map((m) => m.id);
    for (const d of h.devices()) h.write(d, []);
    h.sync(...h.devices());
    const liar = pick(roll, admins);
    const droits = admins.filter((id) => id !== liar);
    // Des administrateurs démis, puis nommés de nouveau, au vu de tous, par n'importe qui.
    for (let i = roll(4); i > 0; i -= 1) {
      const par = pick(roll, admins);
      const qui = pick(roll, admins.slice(1).filter((id) => id !== par));
      h.write(`d-${par}`, [demote(qui)]);
      h.sync(...h.devices());
      const autre = pick(roll, ['ana', par]);
      if (autre !== qui) h.write(`d-${autre}`, [nomme(qui)]);
      h.sync(...h.devices());
      if (roll(2) === 0) for (const d of h.devices()) h.write(d, []);
      h.sync(...h.devices());
    }
    if (chefs().length < admins.length) return;

    // Des complices nommés par le menteur, puis démis, au vu de tous. Il faut alors plus de simples membres honnêtes que de complices (voir D-545).
    const pats: string[] = [];
    for (const id of ['pat', 'pol'].slice(0, roll(3))) {
      if (simples.length <= complices.length + 1) break;
      h.write(`d-${liar}`, invite(id, true));
      h.sync(...h.devices());
      h.write(`d-${pick(roll, droits)}`, [demote(id)]);
      h.sync(...h.devices());
      if (chefs().includes(id)) return;
      complices.push(id);
      pats.push(id);
    }
    const honest = [...droits, ...simples];
    const chief = pick(roll, droits);
    const geste = h.write(`d-${chief}`, [roll(2) === 0 ? remove(liar) : demote(liar)]);
    if (chefs().includes(liar)) return;
    const gestes = [geste];
    // Parfois un autre l'écarte aussi, au courant ou non.
    if (roll(4) === 0) {
      const autre = pick(roll, droits);
      if (roll(2) === 0) h.sync(`d-${autre}`);
      gestes.push(h.write(`d-${autre}`, [remove(pick(roll, [liar, ...pats]))]));
    }
    const own = (ids: readonly string[]): string[] => h.devices().filter((d) => ids.some((id) => d === `d-${id}` || d === `d-${id}2`));
    // Quelques-uns seulement l'ont reçu, et tous ne l'ont pas dit.
    for (const id of honest) {
      if (roll(3) > 0) continue;
      h.sync(`d-${id}`);
      if (roll(4) > 0) h.write(`d-${id}`, []);
    }
    const known = h.ops.slice();
    const theirs = own([liar, ...complices]);
    for (let i = 1 + roll(5); i > 0; i -= 1) {
      const by = pick(roll, theirs);
      h.syncWithout(by, ...gestes, ...(roll(3) === 0 ? known.filter((o) => o.seq > 1 && roll(6) === 0) : []));
      const a = pick(roll, droits);
      const acts: TeamAct[][] = [
        [remove(a)],
        [remove(a)],
        [remove(chief)],
        honest.map(remove),
        droits.map(remove),
        [demote(a)],
        [removeDevice(pick(roll, own(honest)))],
        [remove(pick(roll, honest))],
        [demote(liar), remove(a)],
        [nomme(liar)],
        invite(`y${String(i)}`, true),
        [{ kind: 'device-add', device: deviceOf(`d-y${String(i)}`, liar) }],
        [demote(a), nomme(a)],
        [remove(liar)],
        [],
        ...pats.flatMap((id) => [[nomme(id)], [nomme(id), remove(a)], [nomme(id), remove(chief)], [remove(id)]]),
      ];
      h.write(by, pick(roll, acts));
    }
    if (roll(2) === 0) {
      h.sync(...own(honest));
      for (const d of own(honest)) h.write(d, []);
    }

    const state = h.state();
    const seen = people(state);
    for (const m of state.listMembers()) {
      if (honest.includes(m.id)) expect(m.removed, `${m.id} est sorti : ${seen}`).toBe(false);
      if (droits.includes(m.id)) expect(m.admin, `${m.id} n’est plus administrateur : ${seen}`).toBe(true);
    }
    for (const d of own(honest)) expect(state.listDevices().find((x) => x.device.id === d)?.removed, `${d} est écarté`).toBe(false);
    if (chefs().includes(liar)) expect(state.listDisputes(), `${liar} revient : ${seen}`).not.toEqual([]);
  };

  it.each(Array.from({ length: Math.ceil(ESSAIS / PAR_CAS) }, (_, i) => DEPUIS + i * PAR_CAS))('à partir du tirage %i', (from) => {
    for (let seed = from + 1; seed <= from + PAR_CAS; seed += 1) {
      try {
        essai(seed);
      } catch (e) {
        throw new Error(`tirage ${String(seed)} : ${(e as Error).message}`, { cause: e });
      }
    }
  });
});
