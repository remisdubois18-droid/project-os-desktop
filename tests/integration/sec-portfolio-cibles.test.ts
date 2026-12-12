/**
 * Chantier SEC, correctif D — `portfolio.targets` : la décision de lecture précède la limite. Non-régression du mode
 * individuel : la liste de référence (projet demandé d'abord, puis par nom ; type puis numéro), coupée à `limit`. (Les
 * essais des comptes qui ne lisent pas tout ont été retirés avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { DependencyTarget } from '../../src/core/contracts/api/portfolio';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function workspace() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  return app;
}
const ids = (l: DependencyTarget[]) => l.map((t) => t.itemId);

describe('SEC D — non-régressions : réponse inchangée pour qui lit tout', () => {
  async function world() {
    const app = await workspace();
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const created: { id: string; projectId: string; typeKey: string }[] = [];
    for (let i = 0; i < 30; i++) created.push(await app.call('items.create', { projectId: beta.id, typeKey: i % 2 ? 'decision' : 'action', title: `Beta ${i}` }));
    for (let i = 0; i < 30; i++) created.push(await app.call('items.create', { projectId: alpha.id, typeKey: i % 3 ? 'action' : 'decision', title: `Alpha ${i}` }));
    const calls = [{}, { limit: 1 }, { limit: 7 }, { limit: 200 }, { query: 'alpha 1' }, { query: 'beta', limit: 3 }, { fromId: created[0]!.id, limit: 200 }];
    const run = () => Promise.all(calls.map((c) => app.call('portfolio.targets', { projectId: beta.id, ...c })));
    return { app, beta, alpha, created, run };
  }

  it('mode individuel : liste de référence (projet demandé d’abord, puis par nom ; type puis numéro), coupée à la limite', async () => {
    const w = await world();
    const all = await w.app.call('portfolio.targets', { projectId: w.beta.id, limit: 200 });
    expect(all).toHaveLength(60);
    // Ordre de référence reconstruit des objets créés : Beta (actions puis décisions), puis Alpha (actions puis décisions).
    const order = (projectId: string, types: string[]) =>
      types.flatMap((t) => w.created.filter((c) => c.projectId === projectId && c.typeKey === t).map((c) => c.id));
    expect(ids(all)).toEqual([...order(w.beta.id, ['action', 'decision']), ...order(w.alpha.id, ['action', 'decision'])]);
    expect(await w.app.call('portfolio.targets', { projectId: w.beta.id })).toEqual(all.slice(0, 50));
    expect(await w.app.call('portfolio.targets', { projectId: w.beta.id, limit: 7 })).toEqual(all.slice(0, 7));
    const q = await w.app.call('portfolio.targets', { projectId: w.beta.id, query: 'alpha 1', limit: 200 });
    expect(q).toEqual(all.filter((t) => /^Alpha 1/.test(t.title)));
  }, 120_000);
});
