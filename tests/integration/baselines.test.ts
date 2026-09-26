import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.phases' })).id;
});
afterEach(() => env.cleanup());

describe('changements majeurs et références (UC-19)', () => {
  it('conserve la référence initiale et crée une nouvelle référence depuis un changement approuvé', async () => {
    const l = await app.call('items.create', { projectId, typeKey: 'livrable', title: 'Étude', fields: { echeance: '2026-11-10' } });
    const initial = await app.call('baselines.capture', { projectId, label: 'Référence initiale' });
    expect(initial).toMatchObject({ number: 1, changeId: null, itemCount: 1, capturedBy: 'Testeur' });

    // Demande de changement : instruction, impacts, arbitrage motivé.
    const c = await app.call('items.create', { projectId, typeKey: 'changement', title: 'Report de l’étude', fields: { justification: 'Données en retard' } });
    const c1 = await app.call('items.transition', { id: c.id, rev: c.rev, to: 'en_instruction' });
    await expect(app.call('baselines.capture', { projectId, label: 'Trop tôt', changeId: c.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('items.transition', { id: c.id, rev: c1.rev, to: 'approuvee', comment: 'OK' })).rejects.toMatchObject({
      code: 'TRANSITION_BLOCKED',
      message: 'Décrivez au moins un impact (délai, coût ou périmètre) avant l’arbitrage.',
    });
    const c2 = await app.call('items.update', { id: c.id, rev: c1.rev, fields: { impact_delai: 14 } });
    await app.call('items.transition', { id: c.id, rev: c2.rev, to: 'approuvee', comment: 'Report accepté par le comité' });

    // Le planning évolue, puis la nouvelle référence est enregistrée.
    await app.call('items.update', { id: l.id, rev: l.rev, fields: { echeance: '2026-11-24' } });
    await app.call('items.create', { projectId, typeKey: 'livrable', title: 'Note complémentaire' });
    const cmp = await app.call('baselines.compare', { projectId, baselineId: initial.id });
    expect(cmp.changed).toEqual([
      { id: l.id, ref: l.ref, title: 'Étude', changes: [{ field: 'due', label: 'Échéance', baseline: '2026-11-10', current: '2026-11-24', days: 14 }] },
    ]);
    expect(cmp.added.map((a) => a.title)).toEqual(expect.arrayContaining(['Note complémentaire', 'Report de l’étude']));
    const v2 = await app.call('baselines.capture', { projectId, label: 'Après report', changeId: c.id });
    expect(v2).toMatchObject({ number: 2, changeId: c.id });
    await expect(app.call('baselines.capture', { projectId, label: 'Doublon', changeId: c.id })).rejects.toMatchObject({ code: 'CONFLICT' });

    // Les références sont immuables et toutes conservées.
    expect((await app.call('baselines.list', { projectId })).map((b) => b.number)).toEqual([2, 1]);
    expect(() => app.requireSession().db.run(`DELETE FROM project_baselines`)).toThrow(/IMMUTABLE/);
    expect((await app.call('baselines.compare', { projectId, baselineId: initial.id })).changed).toHaveLength(1);
  });
});
