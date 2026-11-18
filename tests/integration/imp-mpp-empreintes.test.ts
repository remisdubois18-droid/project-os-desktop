/**
 * IMP-MPP, relance 1 — une lecture `.mpp` lit et hache chaque JAR du composant **une seule fois** (avant : deux fois,
 * `mppStatus` puis `loadComponent`). Exige le composant préparé (`npm run prepare:mpp -- --echantillons`) ; absent, ignoré
 * (PROJECT_OS_REQUIRE_MPP=1 en fait un échec).
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi, type TestContext } from 'vitest';

const counter = vi.hoisted(() => ({ calls: 0 }));
vi.mock('../../src/backend/util/hash', async (original) => {
  const real = await original<typeof import('../../src/backend/util/hash')>();
  return { ...real, sha256: (...args: Parameters<typeof real.sha256>) => { counter.calls++; return real.sha256(...args); } };
});

import { MPP_LIBRARY_HASHES, mppStatus, readMpp } from '../../src/backend/modules/imports/mpp';

const samples = resolve('build/mpp-echantillons');
function requireMpp(context: TestContext): void {
  if (existsSync(join(resolve('build/mpp'), 'component.json')) && existsSync(join(samples, 'mpp14relations.mpp'))) return;
  const why = 'composant .mpp ou fichiers d’essai absents (npm run prepare:mpp -- --echantillons, JDK 21)';
  if (process.env.PROJECT_OS_REQUIRE_MPP === '1') throw new Error(`PROJECT_OS_REQUIRE_MPP=1 : ${why}.`);
  context.skip(`${why} : rien n’est prouvé`);
}
beforeEach((context) => requireMpp(context));

describe('empreintes du composant .mpp', () => {
  it('lecture (témoin déjà mémorisé) : 9 JAR + passerelle hachés une fois, plus la source et sa copie', async () => {
    expect((await mppStatus({}, true)).state).toBe('available');
    counter.calls = 0;
    const { result } = await readMpp(new Uint8Array(readFileSync(join(samples, 'mpp14relations.mpp'))), 10);
    expect(result.tasks.length).toBeGreaterThan(0);
    // 9 bibliothèques + passerelle (contrôle) + passerelle (clé du témoin) + copie relue + contenu source.
    expect(counter.calls).toBe(Object.keys(MPP_LIBRARY_HASHES).length + 4);
  });
});
