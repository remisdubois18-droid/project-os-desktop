/**
 * D-461 (suite de D-425) — création, restauration d'un espace et dossier des documents : un dossier du système, la racine d'un disque
 * ou un dossier qui contient le dossier personnel est refusé avec une phrase claire, avant toute écriture (backend réel, POSIX).
 */
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(() => {
  env = testEnv();
  app = env.makeApp();
});
afterEach(() => env.cleanup());

const PASSWORD = 'Mot-de-passe-solide-1';
const SYSTEM = /^Ce dossier est la racine d’un disque ou un dossier du système : /;

describe.skipIf(process.platform === 'win32')('D-461 : dossiers du système refusés', () => {
  it('création d’un espace : /etc/…, /usr/…, /mnt, la racine, le dossier personnel refusés, rien n’est créé ; un dossier à soi accepté', async () => {
    for (const directory of ['/etc/espace-d461', '/usr/local/espace-d461', '/mnt']) {
      await expect(app.call('workspace.create', { directory, name: 'Refusé' }), directory).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(SYSTEM) });
    }
    expect(existsSync('/etc/espace-d461')).toBe(false);
    expect(existsSync('/usr/local/espace-d461')).toBe(false);
    for (const directory of ['/', homedir()]) {
      await expect(app.call('workspace.create', { directory, name: 'Refusé' }), directory).rejects.toMatchObject({
        code: 'VALIDATION',
        message: 'Ce dossier contient votre dossier personnel : un espace de travail ne peut pas s’y trouver. Choisissez ou créez un dossier à vous, par exemple dans vos Documents. Rien n’a été créé.',
      });
    }
    expect((await app.call('workspace.create', { directory: join(env.workspacesDir, 'mien'), name: 'Accepté' })).name).toBe('Accepté');
  });

  it('restauration et dossier des documents : refusés de même, avant toute écriture', async () => {
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'source'), name: 'Source', password: PASSWORD, rememberOnStation: true });
    const archive = join(env.root, 's.posbackup');
    await app.call('backup.create', { destination: archive, password: PASSWORD });
    await expect(app.call('backup.restore', { path: archive, directory: '/var/lib/espace-d461', copy: {}, password: PASSWORD })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/^Ce dossier est la racine d’un disque ou un dossier du système : l’Espace de travail restauré ne peut pas s’y trouver\..*Rien n’a été restauré\.$/),
    });
    expect(existsSync('/var/lib/espace-d461')).toBe(false);
    await expect(
      app.call('backup.restore', { path: archive, directory: join(env.root, 'restaure'), copy: {}, password: PASSWORD, documentsFolderPath: '/opt' }),
    ).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/le dossier des documents ne peut pas s’y trouver/) });
    expect(existsSync(join(env.root, 'restaure'))).toBe(false);
    await expect(app.call('documents.setFolder', { folderPath: '/srv' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/^Ce dossier est la racine d’un disque ou un dossier du système : le dossier des documents ne peut pas s’y trouver\..*Le réglage n’a pas été modifié\.$/),
    });
    expect(await app.call('documents.getFolder', {})).toMatchObject({ folder: null });
  });
});
