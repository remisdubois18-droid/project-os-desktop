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

  it('capture les dates prévues des jalons de phase et en montre les écarts (EC-27)', async () => {
    await app.call('phases.plan', { projectId, phaseKey: 'cadrage', plannedEnd: '2026-11-15', previousPlannedEnd: null });
    const b = await app.call('baselines.capture', { projectId, label: 'Référence initiale' });
    let cmp = await app.call('baselines.compare', { projectId, baselineId: b.id });
    expect(cmp).toMatchObject({ milestonesCaptured: true, milestones: [] });

    // Jalon replanifié, autre jalon planifié après la référence.
    await app.call('phases.plan', { projectId, phaseKey: 'cadrage', plannedEnd: '2026-11-30', previousPlannedEnd: '2026-11-15' });
    await app.call('phases.plan', { projectId, phaseKey: 'realisation', plannedEnd: '2027-03-01', previousPlannedEnd: null });
    cmp = await app.call('baselines.compare', { projectId, baselineId: b.id });
    expect(cmp.milestones).toEqual([
      { phaseKey: 'cadrage', label: expect.any(String), baseline: '2026-11-15', current: '2026-11-30', days: 15 },
      { phaseKey: 'realisation', label: expect.any(String), baseline: null, current: '2027-03-01' },
    ]);
  });

  it('référence antérieure sans jalons capturés : aucune comparaison supposée (EC-27)', async () => {
    const b = await app.call('baselines.capture', { projectId, label: 'Ancienne' });
    // Simule une référence enregistrée avant EC-27 (instantané sans « milestones ») : table immuable, copie directe.
    const db = app.requireSession().db;
    const row = db.get<{ snapshot: string }>('SELECT snapshot FROM project_baselines WHERE id = ?', b.id)!;
    const snapshot = JSON.parse(row.snapshot) as Record<string, unknown>;
    delete snapshot.milestones;
    db.run(
      `INSERT INTO project_baselines (id, project_id, number, label, change_id, captured_at, captured_by, snapshot)
       SELECT 'ancienne', project_id, number + 1, label, change_id, captured_at, captured_by, ? FROM project_baselines WHERE id = ?`,
      JSON.stringify(snapshot),
      b.id,
    );
    await app.call('phases.plan', { projectId, phaseKey: 'cadrage', plannedEnd: '2026-12-01', previousPlannedEnd: null });
    const cmp = await app.call('baselines.compare', { projectId, baselineId: 'ancienne' });
    expect(cmp).toMatchObject({ milestonesCaptured: false, milestones: [] });
  });
});
