/**
 * ANALYSES-DESSIN, étape AD-1 — préférence `analyses` sur l'application backend réelle (aucun passage dans
 * `src/backend/modules/ui/**`, hypothèse prouvée ici) : écriture et relecture par compte ; un autre compte ne la voit pas ;
 * poste « station » : `ui.setPreferences` refusé (`FORBIDDEN`), `ui.setStationPreferences` relu après relance ; document
 * inconnu refusé ; aucune trace au Journal ; la préférence n'entre pas dans le contenu d'une analyse.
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

  it('espace d’équipe à deux comptes : chacun sa préférence ; l’autre compte ne la voit pas', async () => {
    const owner = await app.call('access.enableTeam', { confirm: true });
    const role = await app.call('access.createRole', { name: 'Préférences', permissions: [{ grant: { kind: 'group', group: 'default' }, scope: { kind: 'workspace' } }] });
    const bea = await app.call('access.createAccount', { name: 'Béa' });
    await app.call('access.assign', { accountId: bea.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('ui.setPreferences', { scope: 'analyses', data: drawingGrid });
    await app.call('access.selectAccount', { accountId: bea.id });
    const beaPrefs = await app.call('ui.getPreferences');
    expect(beaPrefs.accountKey).toBe(bea.id);
    expect(analysesViewOf(beaPrefs.entries)).toBeNull();
    expect(resolveAnalysesView(analysesViewOf(beaPrefs.entries)).ishikawa).toBe('table');
    await app.call('ui.setPreferences', { scope: 'analyses', data: withAnalysisView(null, 'decision_matrix', 'drawing') });
    await app.call('access.selectAccount', { accountId: owner.currentAccount!.id });
    expect(analysesViewOf((await app.call('ui.getPreferences')).entries)).toEqual(drawingGrid);
  });

  it('poste « station » : écriture dans l’espace refusée, écriture sur le poste relue après relance', async () => {
    const { BACKEND_MODULES } = await import('../../src/backend/modules/registry');
    await app.call('access.enableTeam', { confirm: true });
    await app.call('workspace.close');
    const modules = BACKEND_MODULES.map((m) =>
      m.id === 'sync'
        ? { ...m, createHandlers: (ctx: Parameters<NonNullable<typeof m.createHandlers>>[0]) => ({ ...m.createHandlers!(ctx), 'sync.node': () => ({ state: 'registered', node: 'n1', since: null, tokenAccountId: 'compte-d-une-autre-personne' }) }) }
        : m,
    );
    const station = env.makeApp({ modules });
    await station.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    const prefs = await station.call('ui.getPreferences');
    expect(preferenceTarget(prefs)).toBe('station');
    await expect(station.call('ui.setPreferences', { scope: 'analyses', data: drawingGrid })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await station.call('ui.setStationPreferences', { scope: 'analyses', data: drawingGrid });
    await station.call('workspace.close');
    // Relance : une application neuve sur le même espace.
    const again = env.makeApp({ modules });
    await again.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    const got = await again.call('ui.getPreferences');
    expect(got.entries.find((e) => e.scope === 'analyses')).toMatchObject({ savedOn: 'station', data: drawingGrid });
  });

  it('équipe sans compte choisi : aucune cible d’écriture (la bascule vaut pour la session)', async () => {
    await app.call('access.enableTeam', { confirm: true });
    await app.call('access.leaveAccount');
    const prefs = await app.call('ui.getPreferences');
    expect(prefs).toMatchObject({ accountKey: null, writesTo: null, entries: [] });
    expect(preferenceTarget(prefs)).toBeNull();
  });

  it('la préférence n’entre pas dans une analyse : contenu refusé s’il porte une vue', async () => {
    const projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
    const i = await app.call('analysis.create', { projectId, kind: 'ishikawa', title: 'I' });
    await expect(app.call('analysis.update', { projectId, id: i.id, rev: i.rev, title: 'I', data: { effect: 'E', families: [], view: 'drawing' } } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('ui.setPreferences', { scope: 'analyses', data: drawingGrid });
    expect(await app.call('analysis.get', { projectId, id: i.id })).toMatchObject({ data: i.data });
  });
});
