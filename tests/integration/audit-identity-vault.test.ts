/**
 * SEC-001 : registre local des protections du coffre (`VaultManager`) — un registre illisible ne devient jamais un inventaire
 * vide. (Les essais des protections de code des comptes d'équipe ont été retirés avec le mode équipe, D-313.)
 */
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { afterEach, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

it('un registre global illisible ne se transforme pas en inventaire vide', () => {
  env = testEnv();
  new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore() });
  writeFileSync(join(env.settingsDir, 'account-code-protections.json'), '{');
  expect(() => new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore() })).toThrow('registre local des protections');
});
