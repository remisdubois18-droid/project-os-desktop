/**
 * Personne renommée ou fusionnée pendant qu'un écran la garde en mémoire : le filtre d'un projet et une recherche enregistrée la suivent
 * sous son nom d'aujourd'hui.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin/simple-1.3.0';
import { PeopleContext, type PersonChoice } from '../../src/renderer/components/people-context';

vi.mock('../../src/renderer/api/client', async () => ({
  call: async (method: string) => {
    if (method === 'people.list') return { people: [{ id: 'x', name: 'Moi', me: true, aliases: [] }], distinct: [] };
    throw new Error(`appel inattendu : ${method}`);
  },
  onAppEvent: () => () => undefined,
  onDataChanged: () => () => undefined,
}));

const { EMPTY_FILTER, applyToItems, peopleIn } = await import('../../src/renderer/features/projects/views/kanban-filter');
const { computeFilterContext, useSharedFilter } = await import('../../src/renderer/features/projects/views/use-shared-filter');
const { loadScreenScope } = await import('../../src/renderer/features/projects/views/use-current-person');
const { rememberFilter } = await import('../../src/renderer/features/projects/projectNavAdapter');
const { searchedNames } = await import('../../src/renderer/features/search/use-search');

const people: PersonChoice[] = [{ name: 'Moi', self: true }, { name: 'Thomas Girard-Lune', aliases: ['Thomas Girard'] }, { name: 'Nadia Benali', aliases: [] }];
const card = (id: string, responsable: string | null): Item => ({ id, projectId: 'p1', typeKey: 'action', ref: id, title: id, state: 'a_faire', fields: { responsable } }) as unknown as Item;
type Shared = ReturnType<typeof useSharedFilter>;

/** Filtre lu par une vue ouverte, avec les personnes du moment. */
function read(who: readonly PersonChoice[]): Shared {
  let out: Shared | null = null;
  const Probe = () => {
    out = useSharedFilter('p1', null);
    return null;
  };
  renderToStaticMarkup(createElement(PeopleContext.Provider, { value: who }, createElement(Probe)));
  return out!;
}

describe('filtre d’un projet gardé en mémoire', () => {
  it('le filtre suit le nouveau nom et montre les mêmes cartes', async () => {
    await loadScreenScope();
    rememberFilter('p1', 'local', { ...EMPTY_FILTER, people: ['Thomas Girard', 'Nadia Benali'] });
    const shared = read(people);
    expect(shared.filter.people).toEqual(['Thomas Girard-Lune', 'Nadia Benali']);
    // K-3 : carte d'un projet partagé ouvert en lecture, qui garde l'ancien nom.
    const items = [card('K-1', 'Thomas Girard-Lune'), card('K-2', 'Moi'), card('K-3', 'Thomas Girard'), card('K-4', null)];
    const { env } = computeFilterContext({ def: simpleMethod_1_3_0, items, allItems: items, assignments: [], today: '2031-01-01', me: shared.me, doneRows: [], doneReady: false, currentName: shared.currentName });
    expect(applyToItems(items, shared.filter, env).map((i) => i.id)).toEqual(['K-1', 'K-3']);
    expect(peopleIn(items, env.personOf)).toEqual(['Moi', 'Thomas Girard-Lune']);
  });

  it('fusion de deux personnes cochées : une seule reste ; personne inconnue de la liste : gardée telle quelle', () => {
    rememberFilter('p1', 'local', { ...EMPTY_FILTER, people: ['Thomas Girard', 'Thomas Girard-Lune', 'Hors liste'] });
    expect(read(people).filter.people).toEqual(['Thomas Girard-Lune', 'Hors liste']);
  });
});

describe('recherche enregistrée au nom d’une personne', () => {
  it('ancien nom ou écriture fusionnée : toutes les écritures de la personne sont cherchées', () => {
    expect(searchedNames(people, { name: 'Thomas Girard' })).toEqual(['Thomas Girard-Lune', 'Thomas Girard']);
    expect(searchedNames(people, { name: 'Thomas Girard-Lune' })).toEqual(['Thomas Girard-Lune', 'Thomas Girard']);
    expect(searchedNames(people, { name: 'Hors liste' })).toEqual(['Hors liste']);
    expect(searchedNames(people, 'me')).toEqual(['Moi']);
    expect(searchedNames([], 'me')).toBeNull();
  });
});
