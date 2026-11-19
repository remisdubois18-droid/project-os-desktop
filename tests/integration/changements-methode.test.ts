/**
 * BAO-15, étape 1 — bloc `modules.changes` par l'API réelle : une méthode au bloc invalide est refusée à la publication,
 * un bloc valide est publié et résolu ; un poste dont l'installation ne connaît pas le module ignore le bloc.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { resolveChangesConfig } from '../../src/core/changes';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env.cleanup());

async function draftWith(app: BackendApp, block: unknown) {
  const draft = await app.call('methods.createDraft', { from: { key: phasesMethod.key, version: phasesMethod.version }, key: 'test.changements', name: 'Changements' });
  const def: MethodDefinition = { ...draft.definition, modules: { ...(draft.definition.modules ?? {}), changes: block } };
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  return { draft, def };
}

describe('bloc modules.changes à la publication', () => {
  it('bloc invalide : problèmes affichés par methods.validate et publication refusée', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const { draft, def } = await draftWith(app, { types: [{ typeKey: 'changement', delayField: 'description' }, { typeKey: 'changement' }] });
    const { issues } = await app.call('methods.validate', { definition: def });
    expect(issues.map((i) => i.path)).toEqual(expect.arrayContaining(['modules.changes.types.1.typeKey', 'modules.changes.types.0.delayField']));
    await expect(app.call('methods.publish', { key: draft.key, version: draft.version })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('bloc valide : publié, et le projet le résout', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const block = { types: [{ typeKey: 'changement', delayField: 'impact_delai', costField: 'impact_cout' }] };
    const { draft } = await draftWith(app, block);
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    const project = await app.call('projects.create', { name: 'P', methodKey: draft.key });
    const method = await app.call('methods.get', { key: project.methodKey, version: project.methodVersion });
    expect(resolveChangesConfig(method.definition)).toEqual({ config: block, source: 'method', issues: [] });
  });

  it('poste qui ne connaît pas le module : bloc ignoré (publication acceptée même invalide)', async () => {
    env = testEnv();
    const app = env.makeApp({ modules: BACKEND_MODULES.filter((m) => m.id !== 'changes') });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const { draft, def } = await draftWith(app, { types: [{ typeKey: 'inconnu' }] });
    expect((await app.call('methods.validate', { definition: def })).issues).toEqual([]);
    await app.call('methods.publish', { key: draft.key, version: draft.version });
    const published = await app.call('methods.get', { key: draft.key, version: draft.version });
    expect(published.definition.modules?.changes).toEqual({ types: [{ typeKey: 'inconnu' }] });
  });
});
