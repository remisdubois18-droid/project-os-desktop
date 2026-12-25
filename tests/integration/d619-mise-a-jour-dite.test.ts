/**
 * D-619 : après la mise à jour d'un Espace de travail par une version plus récente, l'application le dit une fois, avec la date de la copie
 * d'avant. Vrais espaces, vraies copies ; la mise à jour vient d'un module de démonstration.
 */
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore, type SecretStore } from '../../src/backend/app/secrets';
import { REMINDER_FILE } from '../../src/backend/modules/backup/reminder';
import { SCHEDULE_DIR } from '../../src/backend/modules/backup/schedule-store';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';

const roots: string[] = [];
const apps: BackendApp[] = [];
afterEach(() => {
  for (const a of apps.splice(0)) a.dispose();
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
});

interface Post {
  root: string;
  secrets: SecretStore;
  dir: string;
}

const demo = (n: number): BackendModule => ({
  id: 'demo',
  migrations: Array.from({ length: n }, (_, i) => ({
    id: `demo.${String(i + 1).padStart(4, '0')}_table`,
    description: `table ${i + 1}`,
    up: (db) => db.exec(`CREATE TABLE demo_${i + 1} (id TEXT)`),
  })),
});

/** Logiciel de la version donnée, qui connaît `steps` évolutions de plus. */
function makeApp(p: Post, version: string, steps: number): BackendApp {
  const app = new BackendApp({
    settingsDir: join(p.root, 'reglages'),
    appName: 'Project OS',
    appVersion: version,
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(p.root, 'espaces'),
    defaultUserName: 'Testeur',
    modules: steps === 0 ? BACKEND_MODULES : [...BACKEND_MODULES, demo(steps)],
    secrets: p.secrets,
  });
  apps.push(app);
  return app;
}

async function created(): Promise<Post> {
  const root = mkdtempSync(join(tmpdir(), 'pos-maj-dite-'));
  roots.push(root);
  const p: Post = { root, secrets: new MemorySecretStore(), dir: join(root, 'espaces', 'e') };
  const app = makeApp(p, '1.0.0', 0);
  await app.call('workspace.create', { directory: p.dir, name: 'E' });
  expect(await app.call('backup.updateNotice')).toBeNull();
  app.dispose();
  return p;
}

async function opened(p: Post, version: string, steps: number): Promise<BackendApp> {
  const app = makeApp(p, version, steps);
  await app.call('workspace.open', { directory: p.dir });
  return app;
}

const autoDir = (p: Post) => join(p.dir, 'files', 'backup', 'auto');

describe('Espace de travail mis à jour : dit une fois (D-619)', () => {
  it('version, date de la copie, reprise au lancement suivant tant que la personne n’a pas fermé, puis plus rien', async () => {
    const p = await created();
    const first = await opened(p, '2.0.0', 1);
    const [auto] = await first.call('backup.listAutomatic');
    const notice = await first.call('backup.updateNotice');
    expect(notice).toEqual({ version: '2.0.0', copyAt: auto!.createdAt });
    first.dispose();
    const second = await opened(p, '2.0.0', 1);
    expect(await second.call('backup.updateNotice')).toEqual(notice);
    expect(await second.call('backup.updateNoticeClose')).toBeNull();
    expect(await second.call('backup.updateNotice')).toBeNull();
    second.dispose();
    const third = await opened(p, '2.0.0', 1);
    expect(await third.call('backup.updateNotice')).toBeNull();
  });

  it('même version rouverte, ou nouvelle version sans rien à mettre à jour : rien à dire', async () => {
    const p = await created();
    const same = await opened(p, '1.0.0', 0);
    expect(await same.call('backup.updateNotice')).toBeNull();
    same.dispose();
    const newer = await opened(p, '1.1.0', 0);
    expect(await newer.call('backup.updateNotice')).toBeNull();
    expect(existsSync(autoDir(p))).toBe(false);
  });

  it('deux logiciels différents au même numéro : dit au premier passage, tu ensuite', async () => {
    const p = await created();
    // Le logiciel d'avant ne notait pas ses ouvertures.
    rmSync(join(p.root, 'reglages', SCHEDULE_DIR, REMINDER_FILE));
    const other = await opened(p, '1.0.0', 1);
    expect(await other.call('backup.updateNotice')).toMatchObject({ version: '1.0.0' });
    other.dispose();
    const dev = await opened(p, '1.0.0', 2);
    // La première mise à jour, non fermée, reste à dire ; la seconde, faite par la même version, ne la remplace pas.
    expect(await dev.call('backup.updateNotice')).toMatchObject({ version: '1.0.0' });
    await dev.call('backup.updateNoticeClose');
    dev.dispose();
    const again = await opened(p, '1.0.0', 3);
    expect(await again.call('backup.updateNotice')).toBeNull();
  });

  it('copie d’avant effacée : le message ne la promet plus', async () => {
    const p = await created();
    const app = await opened(p, '2.0.0', 1);
    for (const f of readdirSync(autoDir(p))) rmSync(join(autoDir(p), f));
    expect(await app.call('backup.updateNotice')).toEqual({ version: '2.0.0', copyAt: null });
  });
});
