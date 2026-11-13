/** AUD-5 : la migration de `secrets.json` n'écrase jamais une valeur plus récente déjà gardée dans le coffre applicatif. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FileSecretStore, type SecretCipher } from '../../src/backend/app/secrets';
import { refusedSecrets, VaultManager } from '../../src/backend/app/vault';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const cipher = (): SecretCipher & { on: boolean } => {
  const c = {
    on: true,
    available: () => c.on,
    encrypt: (plain: string) => Buffer.from(Buffer.from(plain, 'utf8').map((b) => b ^ 0xa5)),
    decrypt: (enc: Buffer) => Buffer.from(enc.map((b) => b ^ 0xa5)).toString('utf8'),
  };
  return c;
};

describe('AUD-5 : migration des secrets sans écrasement', () => {
  it('une clé déjà présente dans le coffre avec une autre valeur n’est pas écrasée ; l’entrée du fichier reste en place', () => {
    const settings = mkdtempSync(join(tmpdir(), 'pos-aud5-mig-'));
    dirs.push(settings);
    const c = cipher();
    const legacy = new FileSecretStore(join(settings, 'secrets.json'), c);
    legacy.set('backup/auto-espace', 'ancienne-cle');
    legacy.set('providers/openai', 'sk-autre');
    c.on = false;
    const mgr = new VaultManager({ settingsDir: settings, osStore: refusedSecrets(), legacyStore: legacy });
    mgr.create({ password: 'mot-de-passe-du-coffre' });
    mgr.store.set('backup/auto-espace', 'cle-recente');
    try {
      mgr.migrateSecrets();
    } catch {
      /* migration partielle : erreur lisible attendue, jamais une perte */
    }
    expect(mgr.store.get('backup/auto-espace')).toBe('cle-recente');
    expect(mgr.store.get('providers/openai')).toBe('sk-autre');
    expect(legacy.keys()).toContain('backup/auto-espace');
  });
});
