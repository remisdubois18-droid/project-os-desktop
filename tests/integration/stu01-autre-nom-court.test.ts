/**
 * STU-01 (relecture indépendante) — « Importer sous un autre nom court » ne peut pas servir à ajouter une version à une autre
 * méthode de l'espace : un nom court déjà utilisé (version, brouillon) est refusé par `studio.importPack`, rien n'est écrit. Un nom
 * court nouveau crée bien une méthode distincte.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { writeFileSync } from 'node:fs';
import { checksumOf } from '../../src/backend/util/hash';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import { buildPack, serializePack } from '../../src/core/studio/pack';
import { testEnv, type TestEnv } from '../helpers/backend';

const META = { author: 'Direction des systèmes d’information', exportedAt: '2026-12-01T08:00:00.000Z', software: { name: 'Project OS', version: '0.9.1' } };
let env: TestEnv | null = null;
afterEach(() => {
  env?.cleanup();
  env = null;
});

const def = (key: string, version: string, name: string) => ({ ...structuredClone(phasesMethod), key, version, name }) as unknown as MethodDefinition;

describe('STU-01 — nom court de remplacement déjà utilisé', () => {
  it('refus CONFLICT sans écriture ; nom court nouveau : méthode distincte', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Méthodes' });
    // Dans l'espace : « Atelier » 1.0.0 (clé du fichier) et « Chantier » 1.0.0 (cible du contournement), plus un brouillon.
    for (const [k, n] of [['user.atelier', 'Atelier'], ['user.chantier', 'Chantier']] as const) {
      await app.call('methods.createDraft', { key: k, version: '1.0.0', name: n, definition: def(k, '1.0.0', n) });
      await app.call('methods.publish', { key: k, version: '1.0.0' });
    }
    await app.call('methods.createDraft', { key: 'user.brouillon', version: '1.0.0', name: 'Brouillon', definition: def('user.brouillon', '1.0.0', 'Brouillon') });
    // Fichier forgé non signé : « Atelier » 1.0.0 au contenu différent (conflit sous sa clé).
    const file = join(env.root, 'forge.json');
    writeFileSync(file, serializePack(buildPack({ ...def('user.atelier', '1.0.0', 'Atelier'), description: 'Retouchée' }, META, checksumOf)));
    const pv = await app.call('studio.readPack', { path: file });
    expect(pv.install).toBe('conflict');
    const before = (await app.call('methods.list', { includeDrafts: true })).length;
    for (const targetKey of ['user.chantier', 'user.brouillon']) {
      await expect(app.call('studio.importPack', { path: file, checksum: pv.checksum, targetKey })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('déjà utilisé dans cet Espace de travail') });
    }
    expect((await app.call('methods.list', { includeDrafts: true })).length).toBe(before);
    const ok = await app.call('studio.importPack', { path: file, checksum: pv.checksum, targetKey: 'user.atelier_importee' });
    expect(ok.created).toBe(true);
    expect(ok.record.key).toBe('user.atelier_importee');
  });
});
