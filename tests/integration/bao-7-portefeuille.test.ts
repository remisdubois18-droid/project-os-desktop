/**
 * BAO-7, étape 3, résultat 12 (UC-21) — côté serveur : `report.latestByProject({ projectIds })` rend la dernière météo des
 * seuls projets que le compte lit ; un projet illisible ou inconnu n'apparaît pas, sans le dire ; un projet sans point
 * n'apparaît pas non plus (l'écran affiche « — », jamais un niveau inventé) ; aucun refus inscrit au Journal.
 * La colonne « Météo » des indicateurs attend l'accord de la coordination (Demande BAO-7-D5) : non livrée ici.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

describe('BAO-7 — météo au portefeuille (serveur)', () => {
  it('dernière météo des projets lus ; projets illisibles, inconnus ou sans point absents ; aucun refus inscrit', async () => {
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
    // Équipe : Lou ne lit que Beta.
    await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: beta.id } });
    await app.call('access.selectAccount', { accountId: lou.id });
    const denied = () => app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;
    const before = denied();
    expect(await app.call('report.latestByProject', { projectIds: ids })).toEqual([{ projectId: beta.id, reportId: b1.id, reportDate: '2026-11-18', weather: 'watch' }]);
    expect(denied()).toBe(before);
  });
});
