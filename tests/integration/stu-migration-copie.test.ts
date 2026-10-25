/**
 * stu-C2 puis stu-T4 — Changement de méthode vers une copie (REV-ST-1, UC-14). stu-C2 : `toKey` est au contrat ; tant que
 * stu-T4 ne le traite pas, il est refusé explicitement (jamais une migration silencieuse dans la même méthode).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

describe('stu-C2 : `toKey` refusé tant que stu-T4 n’est pas construite', () => {
  it('plan et migration avec `toKey` : UNSUPPORTED ; projet inchangé', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const project = await app.call('projects.create', { name: 'Travaux', methodKey: 'builtin.simple' });
    const copy = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'user.structure', name: 'Méthode Structure' });
    await app.call('methods.publish', { key: copy.key, version: copy.version });
    await expect(app.call('projects.migrationPlan', { id: project.id, toVersion: '1.0.0', toKey: 'user.structure' })).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    await expect(app.call('projects.migrate', { id: project.id, rev: project.rev, toVersion: '1.0.0', toKey: 'user.structure' })).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    const after = (await app.call('projects.get', { id: project.id })).project;
    expect(after.methodKey).toBe('builtin.simple');
    expect(after.rev).toBe(project.rev);
    expect(await app.call('projects.migrations', { id: project.id })).toEqual([]);
  });

  it('résultats : plan et historique nomment les deux méthodes ; `toKey` égal à la clé du projet vaut l’absence', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const project = await app.call('projects.create', { name: 'Ancien', methodKey: 'builtin.simple', methodVersion: '1.2.0' });
    const plan = await app.call('projects.migrationPlan', { id: project.id, toVersion: '1.3.0', toKey: 'builtin.simple' });
    expect([plan.methodKey, plan.toKey]).toEqual(['builtin.simple', 'builtin.simple']);
    await app.call('projects.migrate', { id: project.id, rev: project.rev, toVersion: '1.3.0', toKey: 'builtin.simple', acceptDataLoss: true });
    const [record] = await app.call('projects.migrations', { id: project.id });
    expect(record).toMatchObject({ fromVersion: '1.2.0', toVersion: '1.3.0', fromKey: 'builtin.simple', toKey: 'builtin.simple' });
  });
});
