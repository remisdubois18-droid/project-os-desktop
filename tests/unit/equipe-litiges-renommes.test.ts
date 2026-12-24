/** D-545 : des administrateurs démis, puis nommés de nouveau. Ce qu'ils avaient fait avant tient, et une seconde fin de nomination vaut autant que la première. */
import { describe, expect, it } from 'vitest';
import type { TeamAct } from '../../src/core/contracts/team';
import { demote, Histoire, invite, people, remove } from '../helpers/equipe-histoire';

const nomme = (id: string): TeamAct => ({ kind: 'member-admin', memberId: id, admin: true, cut: {} });
/** Une équipe où tous, sauf les ordinateurs nommés, reçoivent chaque geste ou en accusent réception. */
const equipe = (admins: readonly string[], simples: readonly string[]) => {
  const h = new Histoire();
  const tous = (sauf: readonly string[]): string[] => h.devices().filter((d) => !sauf.includes(d));
  const fait = (d: string, acts: readonly TeamAct[], ...sauf: string[]): void => {
    h.write(d, [...acts]);
    h.sync(...tous(sauf));
  };
  const accusent = (...sauf: string[]): void => {
    for (const d of tous(sauf)) h.write(d, []);
    h.sync(...tous(sauf));
  };
  for (const id of admins) fait('d-ana', invite(id, true));
  for (const id of simples) fait('d-ana', invite(id));
  return { h, fait, accusent };
};

describe('nommée par quelqu’un qui a été démis ensuite', () => {
  it.each([
    ['toujours administrateur', false],
    ['démis entre-temps', true],
  ])('Una retire Bo ; Dan, qui l’avait nommée, est %s : son retrait tient', (_, demis) => {
    const { h, fait, accusent } = equipe(['dan', 'cy', 'bo'], ['eli', 'fay', 'gus']);
    fait('d-dan', invite('una', true));
    accusent();
    if (demis) fait('d-ana', [demote('dan')], 'd-bo');
    fait('d-una', [remove('bo')], 'd-bo');
    accusent('d-bo');
    const attendu = `ana* bo- cy* dan${demis ? '' : '*'} eli fay gus una*`;
    expect(people(h.state())).toBe(attendu);
    h.write('d-bo', [remove('ana')]);
    expect(people(h.state())).toBe(attendu);
  });
});

describe('Bo démet Cy, qui retire Bo sans l’avoir reçu', () => {
  it.each([
    ['une première fois, reçue de tous', false, true, 'ana* bo* cy dan eli'],
    ['une seconde fois, reçue de tous', true, true, 'ana* bo* cy dan eli'],
    ['une première fois, sans accusé de réception', false, false, 'ana* bo*? cy*? dan eli'],
    ['une seconde fois, sans accusé de réception', true, false, 'ana* bo*? cy*? dan eli'],
  ])('%s', (_, deja, accuse, attendu) => {
    const { h, fait, accusent } = equipe(['bo', 'cy'], ['dan', 'eli']);
    if (deja) {
      fait('d-bo', [demote('cy')]);
      accusent();
      fait('d-ana', [nomme('cy')]);
      accusent();
    }
    fait('d-bo', [demote('cy')], 'd-cy');
    if (accuse) accusent('d-cy');
    h.write('d-cy', [remove('bo')]);
    expect(people(h.state())).toBe(attendu);
  });
});

it.each([0, 1, 3])('Ana a démis puis renommé Cy, qui retire Bo ; Bo répond sans rien en savoir, avec %i autres personnes : Bo reste sorti', (n) => {
  const simples = ['fay', 'gus', 'hal'].slice(0, n);
  const { h, fait, accusent } = equipe(['cy', 'bo'], simples);
  fait('d-ana', [demote('cy')], 'd-bo');
  fait('d-ana', [nomme('cy')], 'd-bo');
  fait('d-cy', [remove('bo')], 'd-bo');
  accusent('d-bo');
  h.write('d-bo', [remove('ana')]);
  expect(people(h.state())).toBe(['ana*', 'bo-', 'cy*', ...simples].join(' '));
});

it('Eli, démis par Ana, et Cy, sorti par Bo, se renomment et retirent les autres, en ne disant rien avoir reçu : personne d’autre ne sort', () => {
  // Leurs retraits et les deux premiers ne se répondent en rond que si aucun n'en efface un autre.
  const { h, fait, accusent } = equipe(['cy', 'eli', 'bo', 'dan'], ['fay', 'gus']);
  fait('d-eli', [demote('cy')]);
  fait('d-ana', [nomme('cy')]);
  fait('d-bo', [demote('dan')]);
  accusent();
  fait('d-ana', [nomme('dan')], 'd-eli', 'd-cy');
  fait('d-ana', [demote('eli')], 'd-eli', 'd-cy');
  fait('d-bo', [remove('cy')], 'd-eli', 'd-cy');
  accusent('d-eli', 'd-cy');
  h.write('d-cy', [remove('ana')]);
  h.learn(['d-eli'], [h.write('d-cy', [nomme('eli')])]);
  h.write('d-eli', ['ana', 'bo', 'dan', 'fay', 'gus', 'cy'].map(remove));
  const membres = h.state().listMembers();
  for (const id of ['ana', 'bo', 'dan', 'fay', 'gus']) expect(membres.find((m) => m.id === id)).toMatchObject({ removed: false });
  for (const id of ['ana', 'bo', 'dan']) expect(membres.find((m) => m.id === id)).toMatchObject({ admin: true });
});
