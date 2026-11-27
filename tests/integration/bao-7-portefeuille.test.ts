/**
 * BAO-7, étape 3, résultat 12 (UC-21) — côté serveur : `report.latestByProject({ projectIds })` rend la dernière météo des
 * seuls projets que le compte lit ; un projet illisible ou inconnu n'apparaît pas, sans le dire ; un projet sans point
 * n'apparaît pas non plus (l'écran affiche « — », jamais un niveau inventé) ; aucun refus inscrit au Journal.
 * Étape 3 (D-274) : la colonne « Météo » des indicateurs lit cette méthode par `callIfAllowed` (écran :
 * `tests/unit-web/bao-7-portefeuille.test.ts`, `tests/e2e/bao-7-portefeuille.spec.ts`). Ici, en plus : un projet lu seulement en partie
 * (éléments d'un type, sans la lecture du projet) est absent ; l'aperçu des droits que lit `callIfAllowed` dit « non » à un compte
 * sans aucune lecture de projet (l'écran n'appelle pas, aucun refus inscrit) et « oui » à un lecteur d'un projet ; la liste est
 * bornée à `REPORT_PROJECTS_MAX` (l'écran la coupe).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { REPORT_PROJECTS_MAX } from '../../src/core/contracts/api/reports';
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

  it('équipe : projet lu en partie absent ; aperçu des droits « non » sans lecture de projet, « oui » pour un lecteur ; liste bornée', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    await app.call('report.create', { projectId: alpha.id, reportDate: '2026-11-19', weather: 'bad', weatherNote: '' });
    const b1 = await app.call('report.create', { projectId: beta.id, reportDate: '2026-11-18', weather: 'watch', weatherNote: '' });
    await expect(app.call('report.latestByProject', { projectIds: Array.from({ length: REPORT_PROJECTS_MAX + 1 }, () => alpha.id) })).rejects.toMatchObject({ code: 'VALIDATION' });
    const camille = (await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' })).currentAccount!;
    // Max : lit Beta ; dans Alpha, seulement les actions (pas la lecture du projet, donc pas sa météo).
    const max = await app.call('access.createAccount', { name: 'Max' });
    const lecture = await app.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await app.call('access.assign', { accountId: max.id, roleId: lecture.id, scope: { kind: 'project', projectId: beta.id } });
    const actions = await app.call('access.createRole', { name: 'Actions', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action', projectId: alpha.id } }] });
    await app.call('access.assign', { accountId: max.id, roleId: actions.id, scope: { kind: 'project', projectId: alpha.id } });
    // Zoé : aucun rôle.
    const zoe = await app.call('access.createAccount', { name: 'Zoé' });
    const denied = () => app.requireSession().db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM events WHERE action = 'access.denied'`)!.n;
    const decision = async () => (await app.call('access.myPermissions')).capabilities.find((c) => c.method === 'report.latestByProject')?.decision;

    await app.call('access.selectAccount', { accountId: max.id });
    const before = denied();
    expect(await decision()).toMatch(/^(granted|always)$/);
    expect(await app.call('report.latestByProject', { projectIds: [alpha.id, beta.id] })).toEqual([{ projectId: beta.id, reportId: b1.id, reportDate: '2026-11-18', weather: 'watch' }]);
    expect(denied()).toBe(before);

    await app.call('access.selectAccount', { accountId: zoe.id });
    expect(await decision()).not.toMatch(/^(granted|always)$/);
    expect(denied()).toBe(before);
    await app.call('access.selectAccount', { accountId: camille.id });
  });
});
