import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, BeforeMigrateInput } from '../../src/backend/modules/types';

const roots: string[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
});

function makeApp(root: string, modules: BackendModule[]) {
  return new BackendApp({
    settingsDir: join(root, 'settings'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(root, 'ws'),
    defaultUserName: 'Testeur',
    modules,
  });
}

describe('contrat des modules backend', () => {
  it('appelle beforeMigrate avant d’appliquer une nouvelle migration d’un module, puis l’applique', async () => {
    const root = mkdtempSync(join(tmpdir(), 'pos-hooks-'));
    roots.push(root);
    const dir = join(root, 'ws', 'espace');
    const v1 = makeApp(root, BACKEND_MODULES);
    await v1.call('workspace.create', { directory: dir, name: 'E' });
    v1.dispose();

    const calls: BeforeMigrateInput[] = [];
    const extra: BackendModule = {
      id: 'demo',
      migrations: [{ id: 'demo.0001_table', description: 'table de démonstration', up: (db) => db.exec('CREATE TABLE demo_x (id TEXT)') }],
      beforeMigrate: (input) => {
        // La table n'existe pas encore au moment du crochet.
        expect(input.db.get(`SELECT name FROM sqlite_master WHERE name = 'demo_x'`)).toBeUndefined();
        calls.push(input);
      },
    };
    const v2 = makeApp(root, [...BACKEND_MODULES, extra]);
    const info = await v2.call('workspace.open', { directory: dir });
    expect(calls.map((c) => c.pending)).toEqual([['demo.0001_table']]);
    expect(info.modules).toContain('demo');
    v2.dispose();

    // Pas de migration en attente : pas d'appel.
    const v3 = makeApp(root, [...BACKEND_MODULES, extra]);
    await v3.call('workspace.open', { directory: dir });
    expect(calls).toHaveLength(1);
    v3.dispose();
  });

  it('une exception dans beforeMigrate annule l’ouverture sans rien migrer', async () => {
    const root = mkdtempSync(join(tmpdir(), 'pos-hooks-'));
    roots.push(root);
    const dir = join(root, 'ws', 'espace');
    const v1 = makeApp(root, BACKEND_MODULES);
    await v1.call('workspace.create', { directory: dir, name: 'E' });
    v1.dispose();
    const failing: BackendModule = {
      id: 'demo',
      migrations: [{ id: 'demo.0001_table', description: 'x', up: (db) => db.exec('CREATE TABLE demo_x (id TEXT)') }],
      beforeMigrate: () => {
        throw new Error('sauvegarde impossible');
      },
    };
    const v2 = makeApp(root, [...BACKEND_MODULES, failing]);
    await expect(v2.call('workspace.open', { directory: dir })).rejects.toBeTruthy();
    v2.dispose();
    const v3 = makeApp(root, BACKEND_MODULES);
    const info = await v3.call('workspace.open', { directory: dir });
    expect(info.modules).not.toContain('demo');
    v3.dispose();
  });
});

describe('mise à jour du logiciel', () => {
  it('un espace créé par la version précédente reçoit les nouvelles migrations du noyau à l’ouverture, données intactes', async () => {
    const root = mkdtempSync(join(tmpdir(), 'pos-upgrade-'));
    roots.push(root);
    const dir = join(root, 'ws', 'ancien');
    const { coreModule } = await import('../../src/backend/modules/core');
    // Version « précédente » : le noyau ne connaît que sa première migration.
    const oldCore: BackendModule = { ...coreModule, migrations: coreModule.migrations.slice(0, 1) };
    const oldApp = makeApp(root, [oldCore, ...BACKEND_MODULES.filter((m) => m.id !== 'core')]);
    await oldApp.call('workspace.create', { directory: dir, name: 'Ancien' });
    const p = await oldApp.call('projects.create', { name: 'Existant', methodKey: 'builtin.simple', methodVersion: '1.0.0' });
    oldApp.dispose();

    const newApp = makeApp(root, BACKEND_MODULES);
    await newApp.call('workspace.open', { directory: dir });
    const db = newApp.requireSession().db;
    expect(db.get(`SELECT id FROM _migrations WHERE id = 'core.0002_project_migrations'`)).toBeDefined();
    expect((await newApp.call('projects.list')).map((x) => x.name)).toEqual(['Existant']);
    // La nouvelle fonctionnalité est utilisable sur les données anciennes.
    await expect(newApp.call('projects.migrate', { id: p.id, rev: p.rev, toVersion: '1.2.0' })).resolves.toBeTruthy();
    newApp.dispose();
  });
});
