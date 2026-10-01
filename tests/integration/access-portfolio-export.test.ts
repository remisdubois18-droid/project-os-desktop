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
