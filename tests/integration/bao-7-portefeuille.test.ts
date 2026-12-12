/**
 * BAO-7, étape 3, résultat 12 (UC-21) — côté serveur : `report.latestByProject({ projectIds })` rend la dernière météo des
 * projets demandés ; un projet inconnu n'apparaît pas, sans le dire ; un projet sans point n'apparaît pas non plus (l'écran
 * affiche « — », jamais un niveau inventé). Étape 3 (D-274) : la colonne « Météo » des indicateurs lit cette méthode
 * (écran : `tests/unit-web/bao-7-portefeuille.test.ts`, `tests/e2e/bao-7-portefeuille.spec.ts`) ; la liste est bornée à
 * `REPORT_PROJECTS_MAX` (l'écran la coupe). (Les essais des comptes à lecture partielle ont été retirés avec le mode
 * équipe, D-313.)
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { REPORT_PROJECTS_MAX } from '../../src/core/contracts/api/reports';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

describe('BAO-7 — météo au portefeuille (serveur)', () => {
  it('dernière météo des projets ; projets inconnus ou sans point absents', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const gamma = await app.call('projects.create', { name: 'Gamma sans point', methodKey: 'builtin.simple' });
    await app.call('report.create', { projectId: alpha.id, reportDate: '2026-11-01', weather: 'good', weatherNote: 'Ancien' });
    const a2 = await app.call('report.create', { projectId: alpha.id, reportDate: '2026-11-19', weather: 'bad', weatherNote: '' });
    const b1 = await app.call('report.create', { projectId: beta.id, reportDate: '2026-11-18', weather: 'watch', weatherNote: '' });
    const ids = [alpha.id, beta.id, gamma.id, 'projet-inconnu'];
    expect(await app.call('report.latestByProject', { projectIds: ids })).toEqual([
      { projectId: alpha.id, reportId: a2.id, reportDate: '2026-11-19', weather: 'bad' },
      { projectId: beta.id, reportId: b1.id, reportDate: '2026-11-18', weather: 'watch' },
    ]);
  });

  it('liste bornée', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await app.call('report.create', { projectId: alpha.id, reportDate: '2026-11-19', weather: 'bad', weatherNote: '' });
    await expect(app.call('report.latestByProject', { projectIds: Array.from({ length: REPORT_PROJECTS_MAX + 1 }, () => alpha.id) })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
