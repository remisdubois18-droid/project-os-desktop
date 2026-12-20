/**
 * D-466 (constat DON-01 de l'audit du 18/12/2026 et point ajouté « copies programmées après un changement de mot de passe ») :
 * sur le backend réel, un nouveau mot de passe de copie, d'export chiffré, de dossier, d'export du Journal ou de coffre suit
 * la règle de l'espace (12 caractères, mots courants refusés) ; une copie déjà protégée par un mot de passe plus court
 * s'ouvre toujours ; `backup.schedulePasswordSet` change seulement le mot de passe des copies programmées suivantes, sans
 * que le dossier soit branché.
 */
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { AppVaultSecretStore, VaultManager } from '../../src/backend/app/vault';
import { schedulePasswordKey } from '../../src/backend/modules/backup/schedule-store';
import { testEnv, type TestEnv } from '../helpers/backend';

const OLD = 'girafe cartable orage velours';
const NEW = 'tortue lanterne givre papaye';
const DAILY = { kind: 'daily', time: '12:00' } as const;
const WEAK = ['password', '12345678', 'projet2026', 'Motdepasse2024!', 'azertyuiop12'];

let env: TestEnv;
afterEach(() => env?.cleanup());

async function setup(vault: 'os' | 'none' = 'os'): Promise<{ app: BackendApp; dest: string; workspaceDir: string; os: MemorySecretStore }> {
  env = testEnv();
  const os = new MemorySecretStore(vault === 'os');
  const app = env.makeApp({ vault: new VaultManager({ settingsDir: env.settingsDir, osStore: os }), desktop: false });
  const workspaceDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: workspaceDir, name: 'Espace de test' });
  const dest = join(env.root, 'cle-usb');
  mkdirSync(dest, { recursive: true });
  return { app, dest, workspaceDir, os };
}

const programmed = (dir: string) => readdirSync(dir).filter((n) => n.endsWith('.posbackup'));

describe('règle des nouveaux mots de passe de fichiers chiffrés', () => {
  it('refuse les mots de passe faibles pour une copie, un export, un dossier, le Journal, la programmation et le coffre', async () => {
    const { app, dest } = await setup('none');
    for (const password of WEAK) await expect(app.call('vault.create', { password })).rejects.toMatchObject({ code: 'VALIDATION', details: [{ path: 'password' }] });
    // Coffre utilisable et programmation réglée : seuls les mots de passe peuvent expliquer un refus.
    await app.call('vault.create', { password: 'coffre-de-test-solide-1' });
    await app.call('backup.scheduleSet', { destination: dest, rhythm: DAILY, keep: null, password: OLD });
    const refused = { code: 'VALIDATION', details: [{ path: 'password' }] };
    for (const password of WEAK) {
      await expect(app.call('backup.create', { destination: join(dest, 'a.posbackup'), password })).rejects.toMatchObject(refused);
      await expect(app.call('backup.exportData', { destination: join(dest, 'a.posexport'), password } as never)).rejects.toMatchObject(refused);
      await expect(app.call('backup.scheduleSet', { destination: dest, rhythm: DAILY, keep: null, password })).rejects.toMatchObject(refused);
      await expect(app.call('backup.auditExportCsv', { destination: join(dest, 'j.csv.posenc'), password })).rejects.toMatchObject(refused);
      await expect(app.call('backup.schedulePasswordSet', { password })).rejects.toMatchObject(refused);
    }
    // Le réglage d'origine n'a pas bougé : les copies suivantes gardent leur mot de passe.
    await app.call('backup.scheduleRunNow');
    // Le message dit la règle en français simple.
    await expect(app.call('backup.create', { destination: join(dest, 'a.posbackup'), password: 'court1' })).rejects.toMatchObject({
      code: 'VALIDATION',
      details: [{ path: 'password', message: expect.stringContaining('12 caractères') }],
    });
    const [copy] = programmed(dest);
    expect((await app.call('backup.inspect', { path: join(dest, copy!), password: OLD })).valid).toBe(true);
  });

  it('un ancien mot de passe court de programmation et un ancien coffre court servent toujours', async () => {
    const { app, dest, os } = await setup();
    await app.call('backup.scheduleSet', { destination: dest, rhythm: DAILY, keep: null, password: OLD });
    // Réglage fait avant D-466 avec 8 caractères : le mot de passe est au coffre, tel quel.
    const id = (await app.call('workspace.current'))!.id;
    os.set(schedulePasswordKey(id), '12345678');
    const run = await app.call('backup.scheduleRunNow');
    expect(run.lastError).toBeNull();
    const path = join(dest, run.lastFileName!);
    expect((await app.call('backup.inspect', { path, password: '12345678' })).valid).toBe(true);
    // Coffre applicatif créé avant D-466 avec 8 caractères : il se déclare et se déverrouille.
    const first = env;
    const file = join(first.root, 'ancien.posvault');
    new AppVaultSecretStore(file).create('12345678');
    try {
      const fresh = await setup('none');
      await fresh.app.call('vault.declare', { path: file });
      expect((await fresh.app.call('vault.unlock', { password: '12345678' })).status).toBe('app-vault-unlocked');
    } finally {
      first.cleanup();
    }
  });

  it('accepte une phrase de quatre mots, et une copie protégée par un ancien mot de passe court s’ouvre toujours', async () => {
    const { app, dest } = await setup();
    const info = await app.call('backup.create', { destination: join(dest, 'copie.posbackup'), password: OLD });
    expect(info.encrypted).toBe(true);
    expect((await app.call('backup.inspect', { path: info.path, password: OLD })).valid).toBe(true);
    // Une copie faite avant D-466 avec 8 caractères : le contrat d'ouverture n'impose pas la nouvelle règle.
    const parsed = (await import('../../src/core/contracts/api/backup')).backupParams;
    expect(parsed['backup.inspect'].safeParse({ path: info.path, password: '12345678' }).success).toBe(true);
    expect(parsed['backup.restore'].safeParse({ path: info.path, directory: join(env.root, 'r'), password: '12345678' }).success).toBe(true);
  });
});

describe('backup.schedulePasswordSet', () => {
  it('change le mot de passe des copies suivantes, dossier débranché compris ; les copies déjà écrites gardent l’ancien', async () => {
    const { app, dest } = await setup();
    await app.call('backup.scheduleSet', { destination: dest, rhythm: DAILY, keep: null, password: OLD });
    await app.call('backup.scheduleRunNow');
    const [first] = programmed(dest);
    expect(first).toBeDefined();
    // Clé USB débranchée : le changement de mot de passe passe quand même.
    const moved = `${dest}-ailleurs`;
    rmSync(moved, { recursive: true, force: true });
    const { renameSync } = await import('node:fs');
    renameSync(dest, moved);
    const view = await app.call('backup.schedulePasswordSet', { password: NEW });
    expect(view).toMatchObject({ passwordSet: true, settings: { destination: dest, keep: null } });
    renameSync(moved, dest);
    await app.call('backup.scheduleRunNow');
    const second = programmed(dest).find((n) => n !== first)!;
    expect(second).toBeDefined();
    expect((await app.call('backup.inspect', { path: join(dest, second), password: NEW })).valid).toBe(true);
    await expect(app.call('backup.inspect', { path: join(dest, second), password: OLD })).rejects.toBeTruthy();
    expect((await app.call('backup.inspect', { path: join(dest, first!), password: OLD })).valid).toBe(true);
    // Journal : même événement qu'un réglage, sans le mot de passe.
    const history = JSON.stringify(await app.call('history.list', { limit: 500 }));
    expect(history).not.toContain(NEW);
    expect(history).toContain('backup.schedule_set');
  });

  it('refuse sans programmation réglée, et quand le coffre est verrouillé', async () => {
    const { app, dest } = await setup('none');
    await expect(app.call('backup.schedulePasswordSet', { password: NEW })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('Aucune sauvegarde programmée') });
    await app.call('vault.create', { password: 'coffre-de-test-solide-1' });
    await app.call('backup.scheduleSet', { destination: dest, rhythm: DAILY, keep: null, password: OLD });
    await app.call('vault.lock');
    await expect(app.call('backup.schedulePasswordSet', { password: NEW })).rejects.toMatchObject({ details: { vaultLocked: true } });
    await app.call('vault.unlock', { password: 'coffre-de-test-solide-1' });
    expect(await app.call('backup.schedulePasswordSet', { password: NEW })).toMatchObject({ passwordSet: true });
  });
});

describe('workspace.diskEncryption', () => {
  it('rend « inconnu » hors de Windows (aucun avertissement)', async () => {
    const { app } = await setup();
    expect(await app.call('workspace.diskEncryption')).toEqual({ state: 'unknown', volume: null });
  });
});
