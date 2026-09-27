import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, BeforeMigrateInput } from '../../src/backend/modules/types';
import type { WorkspaceOpening } from '../../src/core/contracts/entities';
import { PosError } from '../../src/core/contracts/errors';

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

/** Crochet asynchrone qui s'arrête à une barrière : `started` quand il est atteint, `release()` pour le laisser finir. */
function gatedHook() {
  let release!: () => void;
  let started!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const reached = new Promise<void>((r) => (started = r));
  return { gate, reached, release: () => release(), started: () => started() };
}

const demoMigration = { id: 'demo.0001_table', description: 'table de démonstration', up: (db: import('../../src/backend/db/sqlite').Db) => db.exec('CREATE TABLE demo_x (id TEXT)') };

async function workspaceV1(): Promise<{ root: string; dir: string }> {
  const root = mkdtempSync(join(tmpdir(), 'pos-hooks-'));
  roots.push(root);
  const dir = join(root, 'ws', 'espace');
  const v1 = makeApp(root, BACKEND_MODULES);
  await v1.call('workspace.create', { directory: dir, name: 'E' });
  v1.dispose();
  return { root, dir };
}

describe('ouverture qui met l’espace à jour (EC-25)', () => {
  it('crochet asynchrone attendu avant les migrations ; progression annoncée ; ouverture ou création concurrente refusée', async () => {
    const { root, dir } = await workspaceV1();
    const g = gatedHook();
    const slow: BackendModule = {
      id: 'demo',
      migrations: [demoMigration],
      beforeMigrate: async (input) => {
        input.progress?.({ phase: 'Étape de démonstration', detail: 'Copie', doneBytes: 5, totalBytes: 10, currentEntry: 'a.txt' });
        g.started();
        await g.gate;
        // Toujours rien de migré à la fin du crochet.
        expect(input.db.get(`SELECT name FROM sqlite_master WHERE name = 'demo_x'`)).toBeUndefined();
      },
    };
    const v2 = makeApp(root, [...BACKEND_MODULES, slow]);
    const statuses: (WorkspaceOpening | null)[] = [];
    v2.onWorkspaceOpening((s) => statuses.push(s));
    const opening = v2.call('workspace.open', { directory: dir });
    await g.reached;
    expect((await v2.call('app.startup')).opening).toMatchObject({
      directory: dir,
      phase: 'Étape de démonstration',
      detail: 'Copie',
      doneBytes: 5,
      totalBytes: 10,
      currentEntry: 'a.txt',
      cancellable: true,
      cancelling: false,
    });
    expect(await v2.call('workspace.current')).toBeNull();
    await expect(v2.call('workspace.open', { directory: dir })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(v2.call('workspace.create', { directory: join(root, 'ws', 'autre'), name: 'Autre' })).rejects.toMatchObject({ code: 'CONFLICT' });
    g.release();
    const info = await opening;
    expect(info.modules).toContain('demo');
    // Étapes successives (la sauvegarde automatique du module « backup » précède le crochet de démonstration).
    const phases = statuses.map((s) => s?.phase ?? null).filter((p, i, all) => i === 0 || p !== all[i - 1]);
    expect(phases).toEqual(['Préparation de la mise à jour de l’espace', 'Sauvegarde de sécurité avant mise à jour', 'Étape de démonstration', 'Mise à jour de l’espace', null]);
    expect(statuses.at(-2)).toMatchObject({ phase: 'Mise à jour de l’espace', cancellable: false, detail: '1 évolution de la structure des données' });
    expect((await v2.call('app.startup')).opening).toBeNull();
    // Plus rien à annuler.
    expect(await v2.call('workspace.cancelOpening')).toEqual({ cancelled: false });
    v2.dispose();

    // Sans migration en attente : aucune annonce.
    const v3 = makeApp(root, [...BACKEND_MODULES, slow]);
    const quiet: unknown[] = [];
    v3.onWorkspaceOpening((s) => quiet.push(s));
    await v3.call('workspace.open', { directory: dir });
    expect(quiet).toEqual([]);
    v3.dispose();
  });

  it('annulation pendant le crochet : ouverture refusée (CANCELLED), rien de migré, verrou libéré', async () => {
    const { root, dir } = await workspaceV1();
    const g = gatedHook();
    const hook: BackendModule = {
      id: 'demo',
      migrations: [demoMigration],
      beforeMigrate: async (input) => {
        g.started();
        await new Promise<void>((_, reject) => input.signal?.addEventListener('abort', () => reject(new PosError('CANCELLED', 'arrêt', { cancelled: true }))));
      },
    };
    const v2 = makeApp(root, [...BACKEND_MODULES, hook]);
    const opening = v2.call('workspace.open', { directory: dir });
    await g.reached;
    expect(await v2.call('workspace.cancelOpening')).toEqual({ cancelled: true });
    await expect(opening).rejects.toMatchObject({ code: 'CANCELLED' });
    expect(v2.currentSession).toBeNull();
    expect(existsSync(join(dir, '.project-os.lock'))).toBe(false);
    v2.dispose();
    const v3 = makeApp(root, BACKEND_MODULES);
    expect((await v3.call('workspace.open', { directory: dir })).modules).not.toContain('demo');
    v3.dispose();
  });

  it('annulation demandée pendant un crochet qui l’ignore : arrêt avant toute migration', async () => {
    const { root, dir } = await workspaceV1();
    const g = gatedHook();
    const deaf: BackendModule = {
      id: 'demo',
      migrations: [demoMigration],
      beforeMigrate: async () => {
        g.started();
        await g.gate;
      },
    };
    const v2 = makeApp(root, [...BACKEND_MODULES, deaf]);
    const statuses: (WorkspaceOpening | null)[] = [];
    v2.onWorkspaceOpening((s) => statuses.push(s));
    const opening = v2.call('workspace.open', { directory: dir });
    await g.reached;
    expect(await v2.call('workspace.cancelOpening')).toEqual({ cancelled: true });
    expect(statuses.at(-1)).toMatchObject({ cancelling: true });
    expect(await v2.call('workspace.cancelOpening')).toEqual({ cancelled: false });
    g.release();
    await expect(opening).rejects.toMatchObject({ code: 'CANCELLED', message: expect.stringContaining('l’espace n’a pas été modifié') });
    expect(statuses.at(-1)).toBeNull();
    expect(existsSync(join(dir, '.project-os.lock'))).toBe(false);
    v2.dispose();
    const v3 = makeApp(root, BACKEND_MODULES);
    expect((await v3.call('workspace.open', { directory: dir })).modules).not.toContain('demo');
    v3.dispose();
  });

  it('arrêt de l’application pendant l’ouverture : ouverture interrompue, verrou libéré', async () => {
    const { root, dir } = await workspaceV1();
    const g = gatedHook();
    const hook: BackendModule = {
      id: 'demo',
      migrations: [demoMigration],
      beforeMigrate: async (input) => {
        g.started();
        await new Promise<void>((_, reject) => input.signal?.addEventListener('abort', () => reject(new PosError('CANCELLED', 'arrêt', { cancelled: true }))));
      },
    };
    const v2 = makeApp(root, [...BACKEND_MODULES, hook]);
    const opening = v2.reopenLast();
    await g.reached;
    v2.dispose();
    expect(await opening).toMatchObject({ info: null, error: { code: 'CANCELLED' } });
    expect(v2.currentSession).toBeNull();
    expect(existsSync(join(dir, '.project-os.lock'))).toBe(false);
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
