/**
 * Modèles de carte et recherches enregistrées : la personne choisie suit son renommage et sa fusion. Un modèle qui la porte empêche son retrait ;
 * une recherche enregistrée n'est qu'un raccourci (D-600), elle n'empêche rien.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { SavedSearch } from '../../src/core/domain/saved-searches';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  for (const name of ['Zoé Lambda', 'Noa Persan']) await app.call('people.add', { name });
});
afterEach(() => env.cleanup());

const idOf = async (name: string) => (await app.call('people.list')).people.find((p) => p.name === name)!.id;
const rename = async (from: string, to: string) => app.call('people.rename', { id: await idOf(from), name: to });
const template = (title: string, responsable: string) => app.call('board.saveTemplate', { projectId, typeKey: 'action', title, fields: { responsable }, labelNames: [], entries: [] });
const templates = async () => (await app.call('board.getTemplates', { projectId })).templates.map((t) => [t.title, t.fields.responsable]);

describe('modèle de carte', () => {
  it('renommée ou fusionnée : le modèle porte le nouveau nom', async () => {
    await template('Relire', 'Zoé Lambda');
    await template('Classer', 'Noa Persan');
    await rename('Zoé Lambda', 'Zoé Omega');
    expect(await templates()).toEqual([['Relire', 'Zoé Omega'], ['Classer', 'Noa Persan']]);
    await app.call('people.unmerge', { id: await idOf('Zoé Omega'), alias: 'Zoé Lambda' });
    await app.call('people.merge', { keep: 'Noa Persan', absorb: 'Zoé Omega', confirmed: true });
    expect(await templates()).toEqual([['Relire', 'Noa Persan'], ['Classer', 'Noa Persan']]);
  });

  it('retrait refusé tant qu’un modèle proposé la porte ; un modèle archivé n’empêche rien', async () => {
    const { id } = await template('Relire', 'Zoé Lambda');
    const person = await idOf('Zoé Lambda');
    await expect(app.call('people.remove', { id: person })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('citée dans 1 modèle de carte') });
    await app.call('board.archiveTemplate', { projectId, id, typeKey: 'action' });
    await app.call('people.remove', { id: person });
  });
});

describe('recherche enregistrée', () => {
  const search = (id: string, name: string, person?: SavedSearch['person']): SavedSearch => ({ id, name, query: '', sort: 'relevance', ...(person ? { person } : {}) });
  const save = (searches: SavedSearch[]) => app.call('ui.setPreferences', { scope: 'searches', data: { format: 'project-os/ui-searches', version: 1, searches } as never });
  const kept = async () => {
    const doc = (await app.call('ui.getPreferences')).entries.find((e) => e.scope === 'searches')!.data as unknown as { searches: SavedSearch[] };
    return doc.searches.map((s) => [s.name, s.person]);
  };
  const [a, b, c] = ['0b0e7f6e-3f0b-4d6c-9a51-6a4f3c0d1e01', '0b0e7f6e-3f0b-4d6c-9a51-6a4f3c0d1e02', '0b0e7f6e-3f0b-4d6c-9a51-6a4f3c0d1e03'] as const;

  it('renommée ou fusionnée : la recherche porte le nouveau nom, son titre ne change pas', async () => {
    await save([search(a, 'Tout Zoé Lambda', { kind: 'named', name: 'Zoé Lambda' }), search(b, 'À moi', { kind: 'me' }), search(c, 'Noa', { kind: 'named', name: 'Noa Persan' })]);
    await rename('Zoé Lambda', 'Zoé Omega');
    expect(await kept()).toEqual([['Tout Zoé Lambda', { kind: 'named', name: 'Zoé Omega' }], ['À moi', { kind: 'me' }], ['Noa', { kind: 'named', name: 'Noa Persan' }]]);
    await app.call('people.merge', { keep: 'Zoé Omega', absorb: 'Noa Persan', confirmed: true });
    expect((await kept()).at(-1)).toEqual(['Noa', { kind: 'named', name: 'Zoé Omega' }]);
  });

  it('elle n’empêche pas le retrait (D-600)', async () => {
    await save([search(a, 'Zoé', { kind: 'named', name: 'Zoé Lambda' })]);
    await app.call('people.remove', { id: await idOf('Zoé Lambda') });
    expect(await kept()).toHaveLength(1);
  });
});
