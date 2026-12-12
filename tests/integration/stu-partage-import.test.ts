/**
 * stu-T6 — Méthode importée depuis un fichier (REV-ST-3 d) : l'écran lit le pack (`studio.readPack`, définition dans
 * l'aperçu) puis l'importe au premier niveau (`methods.importDefinition`) ; cas « déjà présente » et « réservé » identiques
 * par les deux chemins. (Le partage en équipe par un point a été retiré avec le mode équipe, D-313.)
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod_1_0_0 } from '../../src/core/methods/builtin';
import { buildPack, serializePack } from '../../src/core/studio/pack';
import { checksumOf } from '../../src/backend/util/hash';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

/** Pack d'une méthode venue d'un autre espace, écrit dans un fichier. */
function packFile(key: string, name: string): string {
  const def: MethodDefinition = { ...structuredClone(phasesMethod_1_0_0), key, version: '1.0.0', name };
  const file = join(env.root, `${key}.json`);
  writeFileSync(file, serializePack(buildPack(def, { author: '', exportedAt: '2026-10-25T00:00:00.000Z', software: { name: 'Project OS', version: '0' } }, checksumOf)));
  return file;
}

describe('stu-T6 : méthode importée depuis un fichier', () => {
  it('aperçu : définition seulement pour un pack sans erreur ; cas « déjà présente » et « réservé » identiques par les deux chemins', async () => {
    env = testEnv();
    const a = env.makeApp();
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'Seul'), name: 'Seul' });
    // Déjà présente à l'identique : sans effet.
    const file = packFile('user.structure', 'Méthode Structure');
    const first = await a.call('studio.readPack', { path: file });
    await a.call('methods.importDefinition', { definition: first.definition! });
    const again = await a.call('studio.readPack', { path: file });
    expect(again.install).toBe('identical');
    expect((await a.call('methods.importDefinition', { definition: again.definition! })).created).toBe(false);
    // Clé réservée (`pret.` falsifiée) : refusée sous sa clé, acceptée sous la clé proposée.
    const forged = await a.call('studio.readPack', { path: packFile('pret.etapes', 'Faux') });
    expect(forged.install).toBe('reserved');
    await expect(a.call('methods.importDefinition', { definition: forged.definition! })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await a.call('methods.importDefinition', { definition: { ...forged.definition!, key: forged.suggestedKey! } })).created).toBe(true);
    // Pack invalide : pas de définition dans l'aperçu.
    const bad = join(env.root, 'invalide.json');
    const invalidDef = { ...structuredClone(phasesMethod_1_0_0), key: 'user.invalide', version: '1.0.0', name: 'Invalide', views: [{ key: 'v', label: 'V', kind: 'kanban', typeKeys: ['inconnu'] }] } as MethodDefinition;
    writeFileSync(bad, serializePack(buildPack(invalidDef, { author: '', exportedAt: '2026-10-25T00:00:00.000Z', software: { name: 'Project OS', version: '0' } }, checksumOf)));
    const invalid = await a.call('studio.readPack', { path: bad });
    expect(invalid.issues.length).toBeGreaterThan(0);
    expect(invalid.definition).toBeUndefined();
  });

});
