/**
 * ANALYSES-DESSIN, étape AD-1 — préférence `analyses` sur l'application backend réelle (aucun passage dans
 * `src/backend/modules/ui/**`, hypothèse prouvée ici) : écriture et relecture en espace individuel ; document inconnu
 * refusé ; aucune trace au Journal ; la préférence n'entre pas dans le contenu d'une analyse. (Les essais à deux comptes
 * et du poste « station » ont été retirés avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { analysesViewOf, preferenceTarget, resolveAnalysesView, withAnalysisView, withMatrixDrawing } from '../../src/core/analyses/view-preference';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const drawingGrid = withMatrixDrawing(withAnalysisView(withAnalysisView(null, 'ishikawa', 'drawing'), 'decision_matrix', 'drawing'), 'grid');

describe('AD-1 : préférence `analyses` (module ui réel)', () => {
  it('espace individuel : écriture, relecture ; aucune trace au Journal ; document inconnu refusé', async () => {
    const before = await app.call('history.list', { limit: 1000 });
    const prefs0 = await app.call('ui.getPreferences');
    expect(preferenceTarget(prefs0)).toBe('workspace');
    expect(resolveAnalysesView(analysesViewOf(prefs0.entries))).toEqual({ ishikawa: 'table', decision_matrix: 'table', matrixDrawing: 'bars' });
    await app.call('ui.setPreferences', { scope: 'analyses', data: drawingGrid });
    const got = await app.call('ui.getPreferences');
    expect(got.entries.find((e) => e.scope === 'analyses')).toMatchObject({ savedOn: 'workspace', rev: 1, data: drawingGrid });
    expect(resolveAnalysesView(analysesViewOf(got.entries))).toEqual({ ishikawa: 'drawing', decision_matrix: 'drawing', matrixDrawing: 'grid' });
    expect((await app.call('history.list', { limit: 1000 })).length).toBe(before.length);
    await expect(app.call('ui.setPreferences', { scope: 'analyses', data: { ...drawingGrid, extra: 1 } } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('ui.setPreferences', { scope: 'menu', data: drawingGrid })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('ui.setPreferences', { scope: 'analyses', data: { format: 'project-os/ui-projects', version: 1, favorites: [], recent: [] } })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('la préférence n’entre pas dans une analyse : contenu refusé s’il porte une vue', async () => {
    const projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const i = await app.call('analysis.create', { projectId, kind: 'ishikawa', title: 'I' });
    await expect(app.call('analysis.update', { projectId, id: i.id, rev: i.rev, title: 'I', data: { effect: 'E', families: [], view: 'drawing' } } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('ui.setPreferences', { scope: 'analyses', data: drawingGrid });
    expect(await app.call('analysis.get', { projectId, id: i.id })).toMatchObject({ data: i.data });
  });
});
