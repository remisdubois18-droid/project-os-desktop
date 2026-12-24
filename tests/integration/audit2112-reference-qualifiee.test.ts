/** RCD-19 (audit du 21/12/2026) : « BET · A-1 », recopié d'un écran, retrouve l'élément de ce projet et lui seul. */
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => env?.cleanup());

it('recherche globale et choix d’un élément à relier : code et référence tels qu’affichés', async () => {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Références' });
  const alpha = await app.call('projects.create', { name: 'Alpha', code: 'ALP', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Bêta', code: 'BET', methodKey: 'builtin.simple' });
  await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Commande', fields: {} });
  const relance = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Relance', fields: {} });
  for (const query of ['BET\u00a0·\u00a0A-1', 'bet · a-1']) {
    const found = await app.call('search.run', { query });
    expect(found.hits.map((h) => [h.projectCode, h.ref, h.title])).toEqual([['BET', 'A-1', 'Relance']]);
    const targets = await app.call('portfolio.targets', { projectId: alpha.id, query });
    expect(targets.map((t) => t.itemId)).toEqual([relance.id]);
  }
  // Recopiée entre guillemets, suivie d'une virgule ou tapée sans le point central (automv-4) : la même référence.
  for (const query of ['« BET\u00a0·\u00a0A-1 »', '"BET · A-1",', 'BET · A-1,', 'BET A-1', 'bet a-1']) {
    expect((await app.call('search.run', { query })).hits.map((h) => h.title), query).toEqual(['Relance']);
  }
  // Même forme, mais aucun élément de cette référence dans ce projet : ce sont des mots, cherchés partout.
  await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Bêta COVID-19 : arbitrage', fields: {} });
  expect((await app.call('search.run', { query: 'BET COVID-19' })).hits.map((h) => h.title)).toEqual(['Bêta COVID-19 : arbitrage']);
  await app.call('projects.create', { name: 'Budget', methodKey: 'builtin.simple' });
  await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Budget COVID-19', fields: {} });
  expect((await app.call('search.run', { query: 'Budget COVID-19' })).hits.map((h) => h.title)).toEqual(['Budget COVID-19']);
  // Référence seule : les deux projets, comme avant.
  expect((await app.call('search.run', { query: 'A-1' })).hits).toHaveLength(2);
});
