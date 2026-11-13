/** AUD-5 : coffre verrouillé à l'ouverture de l'écran Sauvegarde — les copies automatiques chiffrées ne passent pas pour illisibles. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore, vaultLockedError } from '../../src/backend/app/secrets';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import { PosError } from '../../src/core/contracts/errors';

const roots: string[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
});

const demo: BackendModule = {
  id: 'demo',
  migrations: [{ id: 'demo.0001_table', description: 'table de démonstration', up: (db) => db.exec('CREATE TABLE demo_x (id TEXT)') }],
};

describe('AUD-5 : copies automatiques et coffre verrouillé', () => {
  it('listAutomatic rejette avec details.vaultLocked au lieu de déclarer chaque copie illisible', async () => {
    const r = mkdtempSync(join(tmpdir(), 'pos-aud5-'));
    roots.push(r);
    const secrets = new MemorySecretStore();
    const make = (modules: BackendModule[]) =>
      new BackendApp({ settingsDir: join(r, 'reglages'), appName: 'Project OS', appVersion: '0.0.0-test', platform: process.platform, desktop: false, defaultWorkspacesDir: join(r, 'espaces'), defaultUserName: 'Testeur', modules, secrets });
    const dir = join(r, 'espaces', 'e');
    const v1 = make(BACKEND_MODULES);
    await v1.call('workspace.create', { directory: dir, name: 'E' });
    v1.dispose();
    const v2 = make([...BACKEND_MODULES, demo]);
    await v2.call('workspace.open', { directory: dir });
    const autos = await v2.call('backup.listAutomatic');
    expect(autos).toHaveLength(1);
    expect(autos[0]).toMatchObject({ valid: true, encrypted: true });
    secrets.get = () => {
      throw vaultLockedError();
    };
    let erreur: unknown = null;
    try {
      await v2.call('backup.listAutomatic');
    } catch (e) {
      erreur = e;
    }
    expect(PosError.is(erreur)).toBe(true);
    expect((erreur as PosError).details).toMatchObject({ vaultLocked: true });
    v2.dispose();
  });
});
