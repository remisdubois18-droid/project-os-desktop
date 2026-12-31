/**
 * D2B, étape 1 : migration `comments.0001_init` (UC-37, UC-42). Sur un espace monté jusqu'avant : une table neuve vide,
 * aucune autre table ni ligne touchée, projets existants intacts ; migration déjà appliquée non rejouée ; un espace migré
 * ne se rouvre pas avec une version qui ne la connaît pas. Modèle : `d1b-migration-colonnes.test.ts`.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { appliedMigrations, migrate, pendingMigrations, type ModuleMigrations } from '../../src/backend/db/migrations';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { commentsMigrations } from '../../src/backend/modules/comments/migrations';
import { cardfilesMigrations } from '../../src/backend/modules/cardfiles/migrations';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const TABLES = ['card_comment_threads', 'card_comments'];
const migrationsOf = (withModule: boolean): ModuleMigrations[] => BACKEND_MODULES.filter((m) => withModule || m.id !== 'comments').map((m) => ({ module: m.id, migrations: m.migrations }));
const tableNames = (db: SqliteDb) => db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).map((r) => r.name);
function dump(db: SqliteDb, tables: string[]): Record<string, unknown[]> {
  return Object.fromEntries(tables.map((t) => [t, db.all<Record<string, unknown>>(`SELECT * FROM "${t}" ORDER BY rowid`)]));
}

describe('D2B : migration comments.0001_init', () => {
  it('le module existe et porte sa migration additive, puis l’endroit d’un commentaire (D-726) et les fils (D-1390)', () => {
    expect(BACKEND_MODULES.map((m) => m.id)).toContain('comments');
    expect(commentsMigrations.map((m) => m.id)).toEqual(['comments.0001_init', 'comments.0002_place', 'comments.0003_fils']);
  });

  it('espace monté jusqu’avant : une table neuve vide, rien d’autre n’est touché', async () => {
    env = testEnv();
    const before = env.makeApp({ modules: BACKEND_MODULES.filter((m) => m.id !== 'comments') });
    const dir = join(env.workspacesDir, 'ws');
    await before.call('workspace.create', { directory: dir, name: 'Avant' });
    const project = await before.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await before.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Une action' });
    const db0 = before.requireSession().db as unknown as SqliteDb;
    expect(tableNames(db0).filter((t) => TABLES.includes(t))).toEqual([]);
    const otherTables = tableNames(db0).filter((t) => t !== '_migrations');
    const snapshot = dump(db0, otherTables);
    const appliedBefore = appliedMigrations(db0).map((m) => m.id);
    before.dispose();

    const after = env.makeApp();
    await after.call('workspace.open', { directory: dir });
    const db1 = after.requireSession().db as unknown as SqliteDb;
    expect(tableNames(db1).filter((t) => TABLES.includes(t))).toEqual(TABLES);
    for (const t of TABLES) expect(db1.get<{ n: number }>(`SELECT COUNT(*) AS n FROM "${t}"`)!.n, t).toBe(0);
    const now = dump(db1, otherTables);
    const stripSeen = (rows: unknown[]) => (rows as Record<string, unknown>[]).map(({ last_seen_at: _seen, ...rest }) => rest);
    for (const t of otherTables) expect(t === 'actors' ? stripSeen(now[t]!) : now[t], `table ${t}`).toEqual(t === 'actors' ? stripSeen(snapshot[t]!) : snapshot[t]);
    expect(appliedMigrations(db1).map((m) => m.id)).toEqual([...appliedBefore, 'comments.0001_init', 'comments.0002_place', 'comments.0003_fils']);
    expect((await after.call('projects.list', {})).map((p) => p.name)).toEqual(['Alpha']);
  });

  it('colonnes : exactement celles du contrat, noms d’auteur reconnus par l’export anonymisé', () => {
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(true), '0.0.0-test', '2026-10-28T00:00:00.000Z');
      const cols = db.all<{ name: string }>(`PRAGMA table_info("card_comments")`).map((c) => c.name);
      expect(cols).toEqual(['id', 'item_id', 'project_id', 'author_id', 'text', 'edited_at', 'deleted_at', 'deleted_by', 'created_at', 'created_by', 'updated_at', 'updated_by', 'version_id', 'place_page', 'place_x', 'place_y', 'parent_id']);
      expect(db.all<{ name: string }>(`PRAGMA table_info("card_comment_threads")`).map((c) => c.name)).toEqual(['comment_id', 'item_id', 'project_id', 'settled_ids', 'updated_at', 'updated_by']);
      const idx = db.all<{ name: string }>(`PRAGMA index_list("card_comments")`).map((i) => i.name);
      expect(idx).toEqual(expect.arrayContaining(['card_comments_item', 'card_comments_project']));
    } finally {
      db.close();
    }
  });

  it('migration déjà appliquée : non rejouée ; rejouée à la main, le moteur de tables la refuse', () => {
    const db = new SqliteDb(':memory:');
    try {
      expect(migrate(db, migrationsOf(true), '0.0.0-test', '2026-10-28T00:00:00.000Z')).toContain('comments.0001_init');
      expect(migrate(db, migrationsOf(true), '0.0.0-test', '2026-10-28T00:00:00.000Z')).toEqual([]);
      expect(pendingMigrations(db, migrationsOf(true))).toEqual([]);
      expect(() => commentsMigrations[0]!.up(db)).toThrow(/already exists/);
    } finally {
      db.close();
    }
  });

  it('un espace migré ne se rouvre pas avec une version qui ne connaît pas la migration (WORKSPACE_TOO_NEW)', () => {
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(true), '0.0.0-test', '2026-10-28T00:00:00.000Z');
      expect(() => pendingMigrations(db, migrationsOf(false))).toThrowError(expect.objectContaining({ code: 'WORKSPACE_TOO_NEW' }));
    } finally {
      db.close();
    }
  });
});

describe('D2B : migration cardfiles.0001_init', () => {
  const FILE_TABLES = ['card_files'];
  const without = (id: string): ModuleMigrations[] => BACKEND_MODULES.filter((m) => m.id !== id).map((m) => ({ module: m.id, migrations: m.migrations }));
  it('le module existe et porte sa migration additive, puis les déclencheurs de la table des contenus (D-500)', () => {
    expect(BACKEND_MODULES.map((m) => m.id)).toContain('cardfiles');
    expect(cardfilesMigrations.map((m) => m.id)).toEqual(['cardfiles.0001_init', 'cardfiles.0002_contents']);
  });
  it('espace monté jusqu’avant : une table neuve vide, rien d’autre n’est touché', async () => {
    env = testEnv();
    const before = env.makeApp({ modules: BACKEND_MODULES.filter((m) => m.id !== 'cardfiles') });
    const dir = join(env.workspacesDir, 'ws2');
    await before.call('workspace.create', { directory: dir, name: 'Avant' });
    const project = await before.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await before.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Une action' });
    const db0 = before.requireSession().db as unknown as SqliteDb;
    expect(tableNames(db0).filter((t) => FILE_TABLES.includes(t))).toEqual([]);
    const otherTables = tableNames(db0).filter((t) => t !== '_migrations');
    const snapshot = dump(db0, otherTables);
    const appliedBefore = appliedMigrations(db0).map((m) => m.id);
    before.dispose();
    const after = env.makeApp();
    await after.call('workspace.open', { directory: dir });
    const db1 = after.requireSession().db as unknown as SqliteDb;
    expect(tableNames(db1).filter((t) => FILE_TABLES.includes(t))).toEqual(FILE_TABLES);
    expect(db1.get<{ n: number }>('SELECT COUNT(*) AS n FROM card_files')!.n).toBe(0);
    const now = dump(db1, otherTables);
    const stripSeen = (rows: unknown[]) => (rows as Record<string, unknown>[]).map(({ last_seen_at: _seen, ...rest }) => rest);
    for (const t of otherTables) expect(t === 'actors' ? stripSeen(now[t]!) : now[t], `table ${t}`).toEqual(t === 'actors' ? stripSeen(snapshot[t]!) : snapshot[t]);
    expect(appliedMigrations(db1).map((m) => m.id)).toEqual([...appliedBefore, 'cardfiles.0001_init', 'cardfiles.0002_contents']);
    expect((await after.call('projects.list', {})).map((p) => p.name)).toEqual(['Alpha']);
  });
  it('colonnes du contrat, index ; rejeu refusé ; WORKSPACE_TOO_NEW', () => {
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(true), '0.0.0-test', '2026-10-28T00:00:00.000Z');
      expect(db.all<{ name: string }>(`PRAGMA table_info("card_files")`).map((c) => c.name)).toEqual(['id', 'item_id', 'project_id', 'file_name', 'relative_path', 'size', 'sha256', 'added_at', 'added_by']);
      expect(db.all<{ name: string }>(`PRAGMA index_list("card_files")`).map((i) => i.name)).toEqual(expect.arrayContaining(['card_files_item', 'card_files_project', 'card_files_sha256']));
      expect(() => cardfilesMigrations[0]!.up(db)).toThrow(/already exists/);
      expect(() => pendingMigrations(db, without('cardfiles'))).toThrowError(expect.objectContaining({ code: 'WORKSPACE_TOO_NEW' }));
    } finally {
      db.close();
    }
  });
});
