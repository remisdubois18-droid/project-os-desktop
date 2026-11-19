/**
 * BAO-14 étape 1 — contrôle du bloc `modules.quality` par l'API réelle (SQLite temporaire) : une méthode dont le bloc est faux
 * ne se publie pas et ne s'importe pas ; `methods.validate` montre les problèmes ; une méthode sans bloc se publie comme avant.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { testEnv, type TestEnv } from '../helpers/backend';
import { cycleVCopie, methodeRecette } from '../fixtures/bao14/methode';

let env: TestEnv;
let app: BackendApp;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const BLOC_FAUX = { reserves: { typeKey: 'inexistant' } };

async function draftWith(key: string, def: MethodDefinition): Promise<{ key: string; version: string }> {
  const d = await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key, name: def.name });
  await app.call('methods.updateDraft', { key: d.key, version: d.version, definition: { ...def, key: d.key, version: d.version } });
  return { key: d.key, version: d.version };
}

describe('methods.validate et methods.publish', () => {
  it('bloc valide : aucun problème, publication acceptée', async () => {
    const def = methodeRecette('test.recette');
    expect((await app.call('methods.validate', { definition: def })).issues).toEqual([]);
    const ref = await draftWith('test.recette', def);
    const rec = await app.call('methods.publish', ref);
    expect(rec.status).toBe('published');
  });

  it('bloc faux : problème au chemin `modules.quality.…`, publication refusée', async () => {
    const def = methodeRecette('test.faux', BLOC_FAUX);
    const { issues } = await app.call('methods.validate', { definition: def });
    expect(issues.map((i) => i.path)).toEqual(['modules.quality.reserves.typeKey']);
    const ref = await draftWith('test.faux', def);
    await expect(app.call('methods.publish', ref)).rejects.toMatchObject({ code: 'VALIDATION' });
    const after = await app.call('methods.get', ref);
    expect(after.status).toBe('draft');
  });

  it('méthode sans bloc : se publie comme avant', async () => {
    const def = cycleVCopie('test.sansbloc');
    expect(def.modules?.quality).toBeUndefined();
    expect((await app.call('methods.validate', { definition: def })).issues).toEqual([]);
    const rec = await app.call('methods.publish', await draftWith('test.sansbloc', def));
    expect(rec.status).toBe('published');
  });
});

describe('methods.importDefinition', () => {
  it('bloc valide importé ; bloc faux refusé avec son chemin ; sans bloc importé', async () => {
    const ok = await app.call('methods.importDefinition', { definition: methodeRecette('import.ok') });
    expect(ok.created).toBe(true);
    await expect(app.call('methods.importDefinition', { definition: methodeRecette('import.faux', BLOC_FAUX) })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: [expect.objectContaining({ path: 'modules.quality.reserves.typeKey' })],
    });
    expect((await app.call('methods.importDefinition', { definition: cycleVCopie('import.sansbloc') })).created).toBe(true);
  });
});
