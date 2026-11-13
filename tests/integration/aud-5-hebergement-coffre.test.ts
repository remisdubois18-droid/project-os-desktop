/** AUD-5 : coffre verrouillé au démarrage du point local — l'erreur « coffre verrouillé » remonte (invite de déverrouillage), pas « jeton illisible ». */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { MemorySecretStore, vaultLockedError } from '../../src/backend/app/secrets';
import { stopAllLocalPoints } from '../../src/backend/modules/hosting';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';

let build: string;
let env: TestEnv | null = null;

beforeAll(() => {
  build = mkdtempSync(join(tmpdir(), 'pos-point-build-'));
  execFileSync(process.execPath, ['scripts/build-point.mjs', join(build, 'point')], { stdio: 'pipe' });
  process.env.POS_POINT_ENTRY = join(build, 'point', 'point.js');
}, 120_000);
afterAll(() => {
  delete process.env.POS_POINT_ENTRY;
  rmSync(build, { recursive: true, force: true });
});
afterEach(async () => {
  await stopAllLocalPoints();
  env?.cleanup();
  env = null;
});

describe('AUD-5 : point local et coffre verrouillé', () => {
  it('« démarrer » avec un coffre verrouillé rejette avec details.vaultLocked, sans demander de renouveler le jeton', async () => {
    env = testEnv();
    const vault = new MemorySecretStore();
    const a = env.makeApp({ secrets: vault, settingsDir: join(env.root, 'reglages'), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Camille' });
    await a.call('workspace.create', { directory: join(env.root, 'espaces', 'Camille'), name: 'Équipe' });
    await a.call('access.enableTeam', { confirm: true });
    await a.call('hosting.createLocal', { directory: join(env.root, 'point') });
    await a.call('hosting.stopLocal');
    await stopAllLocalPoints();
    vault.get = () => {
      throw vaultLockedError();
    };
    let erreur: unknown = null;
    try {
      await a.call('hosting.startLocal');
    } catch (e) {
      erreur = e;
    }
    expect(PosError.is(erreur)).toBe(true);
    expect((erreur as PosError).details).toMatchObject({ vaultLocked: true });
  }, 120_000);
});
