/** D-545 : un administrateur extérieur choisit. Son choix compte, même après d'autres voix, et un second choix n'annule pas le premier. */
import { describe, expect, it } from 'vitest';
import type { TeamAct } from '../../src/core/contracts/team';
import { demote, Histoire, people, remove } from '../helpers/equipe-histoire';

const equipe = (admins: readonly string[], simples: readonly string[] = []): Histoire => {
  const h = new Histoire();
  for (const id of admins) h.join('d-ana', id, true);
  for (const id of simples) h.join('d-ana', id);
  for (const d of h.devices()) h.write(d, []);
  return h.sync(...h.devices());
};
const choisit = (h: Histoire, id: string, cible: string): void => {
  h.sync(`d-${id}`);
  h.write(`d-${id}`, [remove(cible)]);
};
const sortis = (h: Histoire): string[] => h.state().listMembers().filter((m) => m.removed).map((m) => m.id);

describe('trois administrateurs en cause, sans mensonge', () => {
  const ids = ['bo', 'cy', 'dan'];
  const ordres = ids.flatMap((a) => ids.filter((b) => b !== a).map((b) => [a, b, ids.find((c) => c !== a && c !== b)!]));
  const histoires: [string, Record<string, TeamAct[]>][] = [
    ['chacun retire les deux autres', { bo: [remove('cy'), remove('dan')], cy: [remove('bo'), remove('dan')], dan: [remove('bo'), remove('cy')] }],
    ['en rond', { bo: [remove('cy')], cy: [remove('dan')], dan: [remove('bo')] }],
    ['un rond et un croisé', { bo: [remove('cy')], cy: [remove('dan')], dan: [remove('bo'), remove('cy')] }],
    ['avec une démission', { bo: [demote('dan'), remove('cy')], cy: [remove('dan')], dan: [remove('bo'), remove('cy')] }],
  ];
  it.each(histoires.flatMap(([nom, gestes]) => ordres.map((ordre) => [nom, ordre.join(', '), ordre, gestes] as const)))('%s ; Ana retire %s, l’un après l’autre : personne ne revient', (_nom, _dit, ordre, gestes) => {
    const h = equipe(ids, ['fay', 'gus']);
    for (const [id, actes] of Object.entries(gestes)) h.write(`d-${id}`, actes);
    h.sync(...h.devices());
    let avant: string[] = [];
    for (const cible of ordre) {
      if (!sortis(h).includes(cible)) choisit(h, 'ana', cible);
      expect(sortis(h)).toEqual(expect.arrayContaining([...avant, cible]));
      avant = sortis(h);
    }
  });
});

it.each([[['ana']], [['ana', 'eli']], [['ana', 'eli', 'gus']]])('Dan sort Bo et Cy, qui répondent et se retirent aussi l’un l’autre ; %o écartent Bo, puis Cy', (qui) => {
  const h = equipe(['bo', 'cy', 'dan', 'eli', 'gus'], ['fay']);
  h.write('d-dan', [remove('bo'), remove('cy')]);
  h.write('d-bo', [remove('cy')]);
  h.write('d-cy', [remove('bo'), remove('dan')]);
  for (const cible of ['bo', 'cy']) for (const id of qui) if (!sortis(h).includes(cible)) choisit(h, id, cible);
  expect(people(h.state())).toBe('ana* bo- cy- dan* eli* fay gus*');
});

it.each(['bo', 'dan'])('Bo et Dan se retirent, Cy et Eli choisissent chacun un côté : Ana, qui a tout lu, départage contre %s', (cible) => {
  const h = equipe(['bo', 'cy', 'dan', 'eli'], ['fay']);
  h.write('d-dan', [remove('bo')]);
  h.write('d-bo', [remove('dan')]);
  h.sync(...h.devices());
  h.write('d-cy', [remove('bo')]);
  h.write('d-eli', [remove('dan')]);
  expect(sortis(h)).toEqual([]);
  choisit(h, 'ana', cible);
  expect(sortis(h)).toEqual([cible]);
});

it.each(['bo', 'dan'])('Ana avait redit le retrait de Bo par Dan avant que Bo réponde : trois voix contre %s comptent', (cible) => {
  const h = equipe(['bo', 'cy', 'dan', 'eli'], ['fay']);
  h.write('d-dan', [remove('bo')]);
  choisit(h, 'ana', 'bo');
  h.write('d-bo', [remove('dan')]);
  for (const id of ['ana', 'cy', 'eli']) choisit(h, id, cible);
  expect(sortis(h)).toEqual([cible]);
});
