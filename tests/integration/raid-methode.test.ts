/**
 * BAO-11, étape 1 — bloc `modules.raid` par l'API réelle : une méthode publiée avec un bloc invalide est refusée comme
 * pour `modules.risks` ; un bloc valide se publie ; un poste qui ne connaît pas le module garde la méthode lisible
 * (bloc ignoré, conservé sans contrôle).
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withProblemExample } from '../../src/core/raid';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let wsDir: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
});
afterEach(() => env.cleanup());

async function draftWith(raid: unknown): Promise<{ key: string; version: string; definition: MethodDefinition }> {
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.raid', name: 'Méthode RAID' });
  const definition: MethodDefinition = { ...withProblemExample(draft.definition).definition!, modules: { raid } };
  await app.call('methods.updateDraft', { key: draft.key, version: draft.version, definition });
  return { key: draft.key, version: draft.version, definition };
}

describe('bloc modules.raid à la publication', () => {
  it('bloc invalide : validation qui le signale, publication refusée comme pour modules.risks', async () => {
    const d = await draftWith({ problems: [{ typeKey: 'decision' }] });
    const issues = (await app.call('methods.validate', { definition: d.definition })).issues;
    expect(issues).toEqual([{ path: 'modules.raid.problems.0.typeKey', message: 'Le type « Décision » porte déjà l’usage « Décision » : il ne peut pas être aussi un type de problème.' }]);
    const refused = app.call('methods.publish', { key: d.key, version: d.version });
    await expect(refused).rejects.toMatchObject({ code: 'VALIDATION', message: 'La configuration d’un module contient des erreurs à corriger avant publication.' });
    await expect(refused).rejects.toMatchObject({ details: [expect.objectContaining({ path: 'modules.raid.problems.0.typeKey' })] });
    expect((await app.call('methods.get', { key: d.key, version: d.version })).status).toBe('draft');
  });

  it('bloc valide : publié ; un projet de cette méthode crée un problème', async () => {
    const d = await draftWith({ problems: [{ typeKey: 'probleme' }] });
    expect((await app.call('methods.publish', { key: d.key, version: d.version })).status).toBe('published');
    const projectId = (await app.call('projects.create', { name: 'P', methodKey: d.key })).id;
    const pb = await app.call('items.create', { projectId, typeKey: 'probleme', title: 'Matériau non conforme', fields: { responsable: 'Carla' } });
    expect(pb).toMatchObject({ ref: 'PB-1', state: 'ouvert' });
  });

  it('poste sans le module : méthode lisible, bloc conservé sans contrôle, projet ouvert', async () => {
    const d = await draftWith({ problems: [{ typeKey: 'probleme' }] });
    await app.call('methods.publish', { key: d.key, version: d.version });
    const projectId = (await app.call('projects.create', { name: 'P', methodKey: d.key })).id;
    await app.call('items.create', { projectId, typeKey: 'probleme', title: 'Grue en panne' });
    app.dispose();

    const old = env.makeApp({ modules: BACKEND_MODULES.filter((m) => m.id !== 'raid') });
    await old.call('workspace.open', { directory: wsDir });
    const m = await old.call('methods.get', { key: d.key, version: d.version });
    expect(m.status).toBe('published');
    expect(m.definition.modules).toEqual({ raid: { problems: [{ typeKey: 'probleme' }] } });
    expect((await old.call('items.list', { projectId })).map((i) => i.title)).toEqual(['Grue en panne']);
    // Un bloc que ce poste ne connaît pas n'est pas contrôlé : même invalide pour le module, il ne bloque rien.
    expect((await old.call('methods.validate', { definition: { ...m.definition, modules: { raid: { problems: [{ typeKey: 'decision' }] } } } })).issues).toEqual([]);
  });
});
