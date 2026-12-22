/**
 * Coffre du poste (`VaultManager`) : l'ancien registre des codes de compte (mode équipe retiré, D-313) n'est plus lu. Un registre
 * resté sur le poste, même illisible, n'empêche ni l'ouverture du coffre ni ses opérations.
 */
import { join } from 'node:path';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { afterEach, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

it('ancien registre des codes de compte illisible : ignoré, jamais modifié', () => {
  env = testEnv();
  const registre = join(env.settingsDir, 'account-code-protections.json');
  mkdirSync(env.settingsDir, { recursive: true });
  writeFileSync(registre, '{');
  const vault = new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore() });
  vault.store.set('connectors/essai', 'valeur');
  expect(vault.store.get('connectors/essai')).toBe('valeur');
  expect(vault.store.keys()).toEqual(['connectors/essai']);
  expect(vault.forget().status).toBe('os-keyring');
  expect(readFileSync(registre, 'utf8')).toBe('{');
});
