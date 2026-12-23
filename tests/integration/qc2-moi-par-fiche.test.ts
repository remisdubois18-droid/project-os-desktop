/**
 * Qualité du code 2 (audit du 21/12/2026) : « moi » dans les jours de travail est la fiche de la liste des personnes, par la même règle que
 * les temps passés (fiche marquée, sinon nom exact du profil). Les jours déjà notés sous un autre nom ne bougent pas.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

async function open() {
  env = testEnv();
  const a = env.makeApp();
  await a.call('workspace.create', { directory: join(env.workspacesDir, 'moi'), name: 'Moi' });
  return a;
}
const absence = { from: '2031-03-10', to: '2031-03-14', part: 'day' as const };

describe('« moi » dans les jours de travail', () => {
  it('sans fiche : le nom du profil ; une fiche du même nom que le profil : elle, sans autre écriture', async () => {
    const a = await open();
    expect((await a.call('workcal.get')).self).toEqual({ name: 'Testeur' });
    await a.call('people.add', { name: 'Testeur' });
    expect((await a.call('workcal.get')).self).toEqual({ name: 'Testeur' });
  });

  it('une fiche marquée « moi » d’un autre nom : c’est elle ; l’absence notée sous le nom du profil reste intacte', async () => {
    const a = await open();
    await a.call('workcal.setPerson', { account: null, name: 'Testeur', rhythms: [], off: [absence], worked: [] });
    const before = (await a.call('workcal.get')).people;
    const list = await a.call('people.add', { name: 'Camille Test' });
    await a.call('people.setMe', { id: list.people.find((p) => p.name === 'Camille Test')!.id });
    const after = await a.call('workcal.get');
    expect(after.self).toEqual({ name: 'Camille Test', otherNames: ['Testeur'] });
    expect(after.people).toEqual(before);
    expect(after.people).toEqual([expect.objectContaining({ name: 'Testeur', off: [absence] })]);
  });

  it('le nom du profil porté par une autre fiche : une autre personne, pas une autre écriture de « moi »', async () => {
    const a = await open();
    await a.call('people.add', { name: 'Testeur' });
    const list = await a.call('people.add', { name: 'Zoé Test' });
    await a.call('people.setMe', { id: list.people.find((p) => p.name === 'Zoé Test')!.id });
    expect((await a.call('workcal.get')).self).toEqual({ name: 'Zoé Test' });
  });

  it('une fiche renommée garde ses anciens noms parmi ses autres écritures', async () => {
    const a = await open();
    const id = (await a.call('people.add', { name: 'C. Test' })).people.find((p) => p.name === 'C. Test')!.id;
    await a.call('people.setMe', { id });
    await a.call('people.rename', { id, name: 'Camille Test' });
    expect((await a.call('workcal.get')).self).toEqual({ name: 'Camille Test', otherNames: ['C. Test', 'Testeur'] });
  });
});
