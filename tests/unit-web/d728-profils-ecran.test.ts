/** D-728 à D-730 (UC-18) — écran : un profil se reconnaît dans un champ « personne », et les personnes proposées pour lui sont rangées sans note. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PersonRecord } from '../../src/core/contracts/api/people';

vi.mock('../../src/renderer/api/client', async () => ({ call: (method: string) => Promise.reject(new Error(`appel inattendu : ${method}`)) }));

const { PersonInput } = await import('../../src/renderer/components/PersonInput');
const { withPeopleList } = await import('../../src/renderer/components/people-context');
const { candidateGroups } = await import('../../src/renderer/components/FillProfile');
const { placeText } = await import('../../src/renderer/components/profile-text');

const person = (id: string, name: string, more: Partial<PersonRecord> = {}): PersonRecord => ({ id, name, aliases: [], me: false, ...more });
const people = [person('1', 'Alix', { skills: ['sql'] }), person('2', 'Bruno', { skills: ['SQL', 'Java'] }), person('3', 'Développeur', { profile: true, skills: ['SQL', 'Java'] }), person('4', 'Zoé')];

describe('champ « personne »', () => {
  const choices = withPeopleList([{ name: 'Alix' }], { people, distinct: [] });
  const render = (startsAdding: boolean) => renderToStaticMarkup(createElement(PersonInput, { id: 'r', value: '', onChange: () => undefined, choices, startsAdding }));

  it('un profil se choisit, dit comme tel, et s’inscrit depuis « Ajouter une personne »', () => {
    expect(render(false)).toContain('Développeur (profil à pourvoir)');
    expect(render(true)).toContain('C’est un profil à pourvoir');
  });
});

describe('personnes proposées pour un profil', () => {
  it('trois groupes, par ordre alphabétique, sans les autres profils', () => {
    expect(candidateGroups(people, ['SQL', 'Java']).map((g) => [g.label, g.people.map((p) => p.text)])).toEqual([
      ['Ont toutes les compétences demandées', ['Bruno']],
      ['En ont une partie', ['Alix (SQL)']],
      ['Autres personnes', ['Zoé']],
    ]);
  });
  it('sans compétence demandée : toutes les personnes ensemble', () => {
    expect(candidateGroups(people, []).map((g) => g.people.length)).toEqual([3]);
  });
  it('ce que le projet attend du profil', () => {
    expect(placeText({ items: 1, elsewhere: 0, assignments: 2 })).toBe('1 élément, 2 affectations');
  });
});
