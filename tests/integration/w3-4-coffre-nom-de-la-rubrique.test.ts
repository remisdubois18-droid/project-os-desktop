/**
 * W3-4 (D-220), parcours « coffre verrouillé, sauvegarde programmée » : les messages de la sauvegarde renvoient vers la rubrique
 * du menu par son vrai nom, « Mots de passe » (Paramètres ; « Coffre à mots de passe » jusqu'à l'audit du 18/12/2026, C3) — jamais
 * « Coffre et secrets », qui n’existe pas dans le menu.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

async function setup(os: boolean) {
  env = testEnv();
  const store = new MemorySecretStore(os);
  const vault = new VaultManager({ settingsDir: env.settingsDir, osStore: store });
  const app = env.makeApp({ vault, clock: () => new Date(2026, 9, 5, 13, 0, 0), desktop: false });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace de test' });
  const dest = join(env.root, 'cle-usb');
  mkdirSync(dest, { recursive: true });
  return { app, dest };
}
const reglage = (dest: string) => ({ destination: dest, rhythm: { kind: 'daily', time: '12:00' } as const, keep: null, password: 'mot-de-passe-programme-42' });

describe('sauvegarde : renvoi vers la rubrique du coffre', () => {
  it('sans coffre utilisable, le refus du réglage nomme « Paramètres › Mots de passe »', async () => {
    const { app, dest } = await setup(false);
    const refus = await app.call('backup.scheduleSet', reglage(dest)).catch((e: Error) => e.message);
    expect(refus).toContain('« Paramètres › Mots de passe »');
    expect(refus).not.toContain('Coffre et secrets');
  });

  it('coffre verrouillé, l’état de la programmation nomme « Paramètres › Mots de passe »', async () => {
    const { app, dest } = await setup(false);
    await app.call('vault.create', { password: 'coffre-de-test-solide-1' });
    await app.call('backup.scheduleSet', reglage(dest));
    await app.call('vault.lock');
    const etat = await app.call('backup.scheduleGet');
    expect(etat.statusMessage).toContain('« Paramètres › Mots de passe »');
    expect(etat.statusMessage).not.toContain('Coffre et secrets');
  });

  it('la sauvegarde de sécurité sans coffre renvoie aussi vers « Paramètres › Mots de passe » (texte du module)', () => {
    const source = readFileSync(join(__dirname, '../../src/backend/modules/backup/index.ts'), 'utf8');
    expect(source).not.toContain('Coffre et secrets');
    expect(source).toContain('Ouvrez « Paramètres › Mots de passe »');
  });
});
