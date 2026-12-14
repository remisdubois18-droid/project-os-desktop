/**
 * CH-80 / SEC-01, constat D-2 : une sauvegarde restaurée ou jointe ne doit contenir que les objets de
 * schéma que les migrations produisent — toute table, vue, déclencheur ou index inattendu (ou modifié
 * sous un nom attendu) est refusé avant que l'espace ne soit servi. Le catalogue attendu est **dérivé
 * des migrations** (rejouées en mémoire), jamais d'une liste tenue à la main.
 *
 * Régressions exigées par le constat : table hostile (`x" WHERE 1=1;--`, même constat que D-1),
 * déclencheur inattendu, déclencheur attendu au corps altéré, déclencheur inattendu sur `items`,
 * vue et index inattendus. Et l'audit du poste compare le SQL exact des déclencheurs du journal.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { quoteIdent, SqliteDb } from '../../src/backend/db/sqlite';
import { readMigrations } from '../../src/backend/modules/backup/archive';
import { expectedSchemaObjects } from '../../src/backend/modules/backup/schema';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { workspacePaths } from '../../src/backend/workspace/layout';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { openWorkspaceDbFile, testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let tmp = '';
beforeEach(() => {
  env = testEnv();
});
afterEach(() => {
  env.cleanup();
  if (tmp) rmSync(tmp, { recursive: true, force: true });
  tmp = '';
});

async function space(): Promise<{ a: BackendApp; dir: string }> {
  const a = env.makeApp();
  const dir = join(env.workspacesDir, 'A');
  await a.call('workspace.create', { directory: dir, name: 'Espace' });
  return { a, dir };
}

async function backupOf(a: BackendApp, mutate: (db: ReturnType<BackendApp['requireSession']>['db']) => void): Promise<string> {
  tmp = mkdtempSync(join(tmpdir(), 'pos-d2-'));
  mutate(a.requireSession().db);
  // Nom « .zip » : archive en clair de transport/essai (« .posbackup » est réservé au chiffré, SEC-01).
  const dest = join(tmp, 's.zip');
  await a.call('backup.create', { destination: dest });
  return dest;
}

async function refused(a: BackendApp, path: string): Promise<PosError> {
  let caught: unknown = null;
  try {
    await a.call('backup.restore', { path, directory: join(env.workspacesDir, 'R') });
  } catch (e) {
    caught = e;
  }
  expect(PosError.is(caught)).toBe(true);
  return caught as PosError;
}

describe('objets de schéma hostiles refusés à la restauration (D-2)', () => {
  it('espace sain : le catalogue attendu égalise exactement le schéma réel (source : migrations)', async () => {
    const { dir } = await space();
    const db = openWorkspaceDbFile(workspacePaths(dir).db, env.root, { readOnly: true });
    try {
      const applied = readMigrations(db).map((m) => m.id);
      const expected = expectedSchemaObjects(BACKEND_MODULES, applied);
      expect(expected.error).toBeNull();
      const actual = db.all<{ type: string; name: string; sql: string | null }>(
        `SELECT type, name, sql FROM sqlite_master WHERE lower(substr(name, 1, 7)) <> 'sqlite_' ORDER BY type, name`,
      );
      expect(actual.length).toBe(expected.objects.size);
      for (const o of actual) {
        const e = expected.objects.get(`${o.type}:${o.name}`);
        expect(e, `${o.type} « ${o.name} » absent du catalogue attendu`).toBeDefined();
        expect(e!.sql, `SQL de ${o.type} « ${o.name} » différent des migrations`).toBe(o.sql);
      }
    } finally {
      db.close();
    }
  });

  it('espace sain : restauration acceptée (contrôle positif)', async () => {
    const { a } = await space();
    const path = await backupOf(a, () => {});
    const r = await a.call('backup.restore', { path, directory: join(env.workspacesDir, 'R') });
    expect(r.workspace.name).toBe('Espace');
  });

  it('table hostile « x\" WHERE 1=1;-- » : refusée (D-1 + D-2)', async () => {
    const { a } = await space();
    const path = await backupOf(a, (db) => db.exec(`CREATE TABLE ${quoteIdent('x" WHERE 1=1;--')} (id TEXT)`));
    const e = await refused(a, path);
    expect(e.code).toBe('WORKSPACE_INVALID');
  });

  it('table inattendue : refusée', async () => {
    const { a } = await space();
    const path = await backupOf(a, (db) => db.exec('CREATE TABLE parasite (id TEXT)'));
    const e = await refused(a, path);
    expect(e.code).toBe('WORKSPACE_INVALID');
    expect(e.message).toContain('parasite');
  });

  it('déclencheur inattendu : refusé', async () => {
    const { a } = await space();
    const path = await backupOf(a, (db) => db.exec('CREATE TRIGGER trg_parasite AFTER INSERT ON events BEGIN SELECT 1; END'));
    const e = await refused(a, path);
    expect(e.code).toBe('WORKSPACE_INVALID');
  });

  it('déclencheur inattendu sur « items » : refusé', async () => {
    const { a } = await space();
    const path = await backupOf(a, (db) => db.exec('CREATE TRIGGER items_trg_parasite AFTER UPDATE ON items BEGIN UPDATE items SET title = title; END'));
    const e = await refused(a, path);
    expect(e.code).toBe('WORKSPACE_INVALID');
  });

  it('déclencheur attendu au corps altéré (inoffensif) : refusé', async () => {
    const { a } = await space();
    const path = await backupOf(a, (db) => {
      db.exec('DROP TRIGGER events_no_update');
      db.exec('CREATE TRIGGER events_no_update BEFORE UPDATE ON events BEGIN SELECT RAISE(IGNORE); END');
    });
    const e = await refused(a, path);
    expect(e.code).toBe('WORKSPACE_INVALID');
    expect(e.message).toContain('events_no_update');
  });

  it('objets nommés « sqlitez_… » (le « _ » de LIKE est un joker) : refusés, jamais pris pour des objets internes', async () => {
    const { a } = await space();
    const path = await backupOf(a, (db) => {
      db.exec('CREATE TRIGGER sqlitez_parasite AFTER INSERT ON events BEGIN SELECT 1; END');
      db.exec('CREATE VIEW sqlite1vue AS SELECT 1 AS x');
    });
    const e = await refused(a, path);
    expect(e.code).toBe('WORKSPACE_INVALID');
    expect(e.message).toMatch(/sqlitez_parasite|sqlite1vue/);
  });

  it('vue inattendue : refusée', async () => {
    const { a } = await space();
    const path = await backupOf(a, (db) => db.exec('CREATE VIEW vue_parasite AS SELECT 1 AS x'));
    const e = await refused(a, path);
    expect(e.code).toBe('WORKSPACE_INVALID');
  });

  it('index inattendu : refusé', async () => {
    const { a } = await space();
    const path = await backupOf(a, (db) => db.exec('CREATE INDEX idx_parasite ON items (ref)'));
    const e = await refused(a, path);
    expect(e.code).toBe('WORKSPACE_INVALID');
  });

  it('inspection : les objets hostiles sont refusés aussi sans restauration', async () => {
    const { a } = await space();
    const path = await backupOf(a, (db) => db.exec('CREATE TABLE parasite (id TEXT)'));
    let caught: unknown = null;
    try {
      await a.call('backup.inspect', { path });
    } catch (e) {
      caught = e;
    }
    expect(PosError.is(caught)).toBe(true);
    expect((caught as PosError).code).toBe('WORKSPACE_INVALID');
  });
});

describe('audit du journal : SQL exact des déclencheurs (D-2)', () => {
  it('déclencheur attendu au corps altéré : la protection est signalée absente', async () => {
    const { a } = await space();
    const db = a.requireSession().db;
    db.exec('DROP TRIGGER events_no_update');
    db.exec('CREATE TRIGGER events_no_update BEFORE UPDATE ON events BEGIN SELECT RAISE(IGNORE); END');
    const r = await a.call('backup.auditIntegrity', {});
    expect(r.protections.noUpdate).toBe(false);
    expect(r.protections.noDelete).toBe(true);
    expect(r.ok).toBe(false);
  });

  it('espace sain : protections signalées actives (contrôle positif)', async () => {
    const { a } = await space();
    const r = await a.call('backup.auditIntegrity', {});
    expect(r.protections).toEqual({ noUpdate: true, noDelete: true });
  });
});
