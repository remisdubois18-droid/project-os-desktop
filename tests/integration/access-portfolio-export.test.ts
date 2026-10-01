/**
 * MC18-K-7 : `portfolio.exportDependenciesVsdx` au catalogue d'accès — même règle que `portfolio.dependencies` (lecture,
 * projet ou espace) : un compte qui lit les dépendances de son projet peut les exporter ; tout le portefeuille reste
 * refusé avec un message clair (libellé de la capacité, portée accordée).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env.cleanup());

describe('MC18-K-7 : export du graphe des dépendances', () => {
  it('lecture du projet : export permis pour ce projet ; tout le portefeuille : refus clair', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    await app.call('access.enableTeam', { confirm: true });
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', { name: 'Lecture et écriture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }] });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
    await app.call('access.selectAccount', { accountId: lou.id });
    const today = '2026-10-01';
    await app.call('portfolio.dependencies', { today, projectId: alpha.id });
    // Contrôle d'accès passé pour Alpha : l'appel va jusqu'au module (aucune dépendance : refus de validation, pas de droit).
    const own = await app.call('portfolio.exportDependenciesVsdx', { today, projectId: alpha.id, targetPath: join(env.root, 'alpha.vsdx') }).then(
      () => null,
      (e: { code: string; message: string }) => e,
    );
    if (own) expect(own.code).not.toBe('FORBIDDEN');
    await expect(app.call('portfolio.exportDependenciesVsdx', { today, targetPath: join(env.root, 'tout.vsdx') })).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: expect.stringMatching(/Exporter le graphe des dépendances.*accordée seulement sur le projet « Alpha »/),
    });
  });
});

describe('MC19-K-8 : graphe des dépendances, objets d’un projet non lisible masqués', () => {
  it('Lou (Alpha seulement) : l’extrémité de Beta est masquée ; Camille (tout l’espace) la voit', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const down = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action Alpha' });
    const up = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Livrable Beta' });
    await app.call('links.create', { projectId: alpha.id, fromId: down.id, toId: up.id, kind: 'depends_on' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const lou = await app.call('access.createAccount', { name: 'Lou' });
    const role = await app.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await app.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
    const today = '2026-10-01';
    const seenBy = async (accountId: string) => {
      await app.call('access.selectAccount', { accountId });
      return (await app.call('portfolio.dependencies', { today, projectId: alpha.id })).edges[0]!;
    };
    const forLou = await seenBy(lou.id);
    expect(forLou.downstream.title).toBe('Action Alpha');
    expect(forLou.upstream).toMatchObject({ title: 'élément d’un projet non accessible', ref: '—', projectName: 'projet non accessible' });
    expect(JSON.stringify(forLou)).not.toMatch(/Livrable Beta|Beta/);
    const forOwner = await seenBy(owner.id);
    expect(forOwner.upstream.title).toBe('Livrable Beta');
  });
});

describe('MC20-COORD-5 : lecture des dépendances d’un projet sans « Lire un projet »', () => {
  it('les objets de ce projet restent visibles ; ceux d’un projet non lu restent masqués', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    const beta = await app.call('projects.create', { name: 'Beta', methodKey: 'builtin.simple' });
    const down = await app.call('items.create', { projectId: alpha.id, typeKey: 'action', title: 'Action Alpha' });
    const up = await app.call('items.create', { projectId: beta.id, typeKey: 'action', title: 'Livrable Beta' });
    await app.call('links.create', { projectId: alpha.id, fromId: down.id, toId: up.id, kind: 'depends_on' });
    await app.call('access.enableTeam', { confirm: true });
    const max = await app.call('access.createAccount', { name: 'Max' });
    const role = await app.call('access.createRole', { name: 'Portefeuille', permissions: [{ grant: { kind: 'group', group: 'portfolio', nature: 'read' }, scope: { kind: 'workspace' } }] });
    await app.call('access.assign', { accountId: max.id, roleId: role.id, scope: { kind: 'project', projectId: alpha.id } });
    await app.call('access.selectAccount', { accountId: max.id });
    const e = (await app.call('portfolio.dependencies', { today: '2026-10-01', projectId: alpha.id })).edges[0]!;
    expect(e.downstream.title).toBe('Action Alpha');
    expect(e.upstream.title).toBe('élément d’un projet non accessible');
  });
});

