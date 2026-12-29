/**
 * D-915 : ajouter un champ depuis une fiche du projet. L'aperçu n'écrit rien ; le projet passe à la méthode préparée, ses éléments restent,
 * et le champ se remplit aussitôt ; un refus ne laisse aucune méthode derrière lui.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function workspace(): Promise<BackendApp> {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  return app;
}
const methodsOf = async (app: BackendApp) => (await app.call('methods.list', { includeDrafts: true })).map((m) => `${m.key}@${m.version}:${m.status}`).sort();

describe('D-915 : ajouter un champ depuis un projet', () => {
  it('fiche d’une action : aperçu sans écriture, champ ajouté à ce projet seul, rempli ; puis la fiche du projet, dans la même méthode', async () => {
    const app = await workspace();
    const project = await app.call('projects.create', { name: 'Réaménagement', methodKey: 'builtin.simple' });
    const other = await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
    const action = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Commander' });
    const field = { typeKey: 'action', label: 'Secteur', type: 'enum' as const, options: ['Nord', 'Sud'], section: null };

    const before = await methodsOf(app);
    const plan = await app.call('projects.fieldPlan', { id: project.id, field });
    expect(plan).toMatchObject({ scopes: ['project'], scope: 'project', otherProjects: 1, methodName: 'Méthode simple (Réaménagement)', fields: ['Action : Secteur'], types: [], plan: { blocking: [], dataLoss: [] } });
    expect(await methodsOf(app)).toEqual(before);

    const { project: moved, migration } = await app.call('projects.addField', { id: project.id, rev: project.rev, field, scope: 'project' });
    expect(migration.revertible).toBe(true);
    const method = await app.call('methods.get', { key: moved.methodKey, version: moved.methodVersion });
    const added = method.definition.objectTypes.find((t) => t.key === 'action')!.fields.find((f) => f.label === 'Secteur')!;
    const kept = await app.call('items.get', { id: action.id });
    expect(kept).toMatchObject({ title: 'Commander', state: action.state });
    const filled = await app.call('items.update', { id: action.id, rev: kept.rev, fields: { [added.key]: added.options![1]!.key } });
    expect(filled.fields[added.key]).toBe(added.options![1]!.key);
    expect((await app.call('projects.get', { id: other.id })).project.methodKey).toBe('builtin.simple');

    const sheet = await app.call('projects.addField', { id: project.id, rev: (await app.call('projects.get', { id: project.id })).project.rev, field: { typeKey: null, label: 'Surface', type: 'number', section: null }, scope: 'method' });
    expect([sheet.project.methodKey, sheet.project.methodVersion]).toEqual([moved.methodKey, '1.1.0']);
  });

  it('refus : nom déjà pris, projet changé depuis, choix de portée impossible ; aucune méthode n’est créée', async () => {
    const app = await workspace();
    const project = await app.call('projects.create', { name: 'Essai', methodKey: 'builtin.simple' });
    const before = await methodsOf(app);
    const def = (await app.call('methods.get', { key: project.methodKey, version: project.methodVersion })).definition;
    const taken = def.objectTypes.find((t) => t.key === 'action')!.fields[0]!.label;
    const field = { typeKey: 'action', label: 'Secteur', type: 'text' as const, section: null };
    await expect(app.call('projects.addField', { id: project.id, rev: project.rev, field: { ...field, label: taken }, scope: 'project' })).rejects.toThrow(/déjà un champ/);
    await expect(app.call('projects.addField', { id: project.id, rev: project.rev + 1, field, scope: 'project' })).rejects.toThrow();
    await expect(app.call('projects.addField', { id: project.id, rev: project.rev, field, scope: 'method' })).rejects.toThrow(/La méthode a changé/);
    expect(await methodsOf(app)).toEqual(before);
  });
});
