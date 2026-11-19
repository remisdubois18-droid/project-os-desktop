/**
 * GANTT-LIENS, relance 1 (point 1) — le portefeuille lit le type et le décalage d'un lien comme `links.list` (convertisseur commun de
 * `core/links.ts`, CH-12). Un lien « début → début » dont l'amont finit après le début de l'aval n'est pas un conflit de dates : ni dans la vue
 * d'un projet, ni dans la vue de plusieurs projets, ni dans le compte de la synthèse. Par le service réel (SQLite temporaire).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const TODAY = '2026-09-26';

let env: TestEnv;
let app: BackendApp;
let p: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  p = (await app.call('projects.create', { name: 'Infrastructure', methodKey: 'exemple.simple_pilotage' })).id;
});
afterEach(() => env.cleanup());

const pair = async () => {
  // L'amont finit le 20/10, l'aval commence le 10/10 : conflit pour « fin → début », pas pour « début → début ».
  const up = await app.call('items.create', { projectId: p, typeKey: 'action', title: 'Installer', fields: { debut: '2026-10-01', echeance: '2026-10-20' } });
  const down = await app.call('items.create', { projectId: p, typeKey: 'action', title: 'Basculer', fields: { debut: '2026-10-10', echeance: '2026-10-30' } });
  return { up, down };
};

describe('portefeuille et liens typés', () => {
  it('lien début → début : aucun conflit de dates, dans la vue projet comme dans la vue de plusieurs projets', async () => {
    const { up, down } = await pair();
    const link = await app.call('links.create', { projectId: p, fromId: down.id, toId: up.id, kind: 'depends_on', dependencyType: 'ss' });
    const projet = await app.call('portfolio.dependencies', { today: TODAY, projectId: p });
    const tous = await app.call('portfolio.dependencies', { today: TODAY });
    expect(projet.edges.map((e) => [e.linkId, e.conflicts.map((c) => c.kind)])).toEqual([[link.id, []]]);
    expect(tous.edges.map((e) => [e.linkId, e.conflicts.map((c) => c.kind)])).toEqual([[link.id, []]]);
    expect(tous.conflictCount).toBe(0);
    const row = (await app.call('portfolio.overview', { today: TODAY })).rows.find((r) => r.projectId === p)!;
    expect(row.dependencyConflicts).toBe(0);
  });

  it('témoin : le même lien en fin → début reste un conflit dans les deux vues', async () => {
    const { up, down } = await pair();
    await app.call('links.create', { projectId: p, fromId: down.id, toId: up.id, kind: 'depends_on' });
    expect((await app.call('portfolio.dependencies', { today: TODAY, projectId: p })).edges[0]!.conflicts.map((c) => c.kind)).toEqual(['upstream_after_start']);
    expect((await app.call('portfolio.dependencies', { today: TODAY })).edges[0]!.conflicts.map((c) => c.kind)).toEqual(['upstream_after_start']);
    expect((await app.call('portfolio.overview', { today: TODAY })).rows.find((r) => r.projectId === p)!.dependencyConflicts).toBe(1);
  });

  it('un lien changé par links.update (fin → début, + 3 j) n’est plus comparé dans la vue de plusieurs projets', async () => {
    const { up, down } = await pair();
    const link = await app.call('links.create', { projectId: p, fromId: down.id, toId: up.id, kind: 'depends_on' });
    await app.call('links.update', { id: link.id, lagDays: 3 });
    expect((await app.call('portfolio.dependencies', { today: TODAY })).edges[0]!.conflicts).toEqual([]);
  });
});
