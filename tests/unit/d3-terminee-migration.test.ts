/**
 * D3 : migration `boards.0003_board_done` (UC-37, UC-42). Sur un espace monté jusqu'à `boards.0002` avec projets, cartes,
 * colonnes, placements et limites : table neuve et vide, aucune autre table ni ligne touchée, lectures identiques ; migration
 * déjà appliquée non rejouée ; un espace migré ne se rouvre pas avec une version qui ne la connaît pas (WORKSPACE_TOO_NEW).
 * Modèle : `d2a-migrations.test.ts`.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { appliedMigrations, migrate, pendingMigrations, type ModuleMigrations } from '../../src/backend/db/migrations';
import { boardsMigrations } from '../../src/backend/modules/boards/migrations';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const migrationsOf = (modules: readonly BackendModule[] = BACKEND_MODULES): ModuleMigrations[] => modules.map((m) => ({ module: m.id, migrations: m.migrations }));
const tableNames = (db: SqliteDb) => db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).map((r) => r.name);
const dump = (db: SqliteDb, tables: string[]) => Object.fromEntries(tables.map((t) => [t, db.all<Record<string, unknown>>(`SELECT * FROM "${t}" ORDER BY rowid`)]));
/** Le module `boards` tel qu'il était à `boards.0002` : l'espace d'avant est un espace réel créé sans la migration. */
const boardsUntil0002: BackendModule = { ...BACKEND_MODULES.find((m) => m.id === 'boards')!, migrations: boardsMigrations.filter((m) => m.id !== 'boards.0003_board_done') };
const withOldBoards = BACKEND_MODULES.map((m) => (m.id === 'boards' ? boardsUntil0002 : m));

describe('D3 : migration boards.0003_board_done', () => {
  it('le module garde ses deux migrations et en ajoute une troisième, additive', () => {
    // K-LIBRE : `boards.0004_free_columns` s'ajoute après (seule ligne changée de cet essai).
    expect(boardsMigrations.map((m) => m.id)).toEqual(['boards.0001_init', 'boards.0002_board_limits', 'boards.0003_board_done', 'boards.0004_free_columns', 'boards.0005_archived_cards', 'boards.0006_archived_columns', 'boards.0007_intake_column', 'boards.0008_card_templates', 'boards.0009_status_choice', 'boards.0010_look', 'boards.0011_extra_boards']);
  });

  it('espace monté jusqu’à boards.0002 : table neuve et vide, rien d’autre n’est touché, lectures identiques', async () => {
    env = testEnv();
    const before = env.makeApp({ modules: withOldBoards });
    const dir = join(env.workspacesDir, 'ws');
    await before.call('workspace.create', { directory: dir, name: 'Avant' });
    const libre = await (async () => {
      const draft = await before.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'Essai libre' });
      const def = structuredClone(draft.definition) as { objectTypes: { workflow?: string }[]; workflows: unknown[] };
      delete def.objectTypes[0]!.workflow;
      def.workflows = [];
      await before.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def as never });
      await before.call('methods.publish', { key: 'essai.libre', version: draft.version });
      return before.call('projects.create', { name: 'Libre', methodKey: 'essai.libre' });
    })();
    const simple = await before.call('projects.create', { name: 'Simple', methodKey: 'builtin.simple' });
    const card = (await before.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Une carte' }))!;
    await before.call('items.create', { projectId: simple.id, typeKey: 'action', title: 'Une action' });
    const [todo] = (await before.call('board.createColumns', { projectId: libre.id, viewKey: 'kanban', columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'Fait', rank: '00000002V' }] })).columns;
    await before.call('board.placeCard', { itemId: card.id, viewKey: 'kanban', columnId: todo!.id });
    await before.call('board.setLimit', { projectId: libre.id, viewKey: 'kanban', columnKey: todo!.id, limit: 3 });
    const db0 = before.requireSession().db as unknown as SqliteDb;
    expect(tableNames(db0)).not.toContain('board_done');
    const otherTables = tableNames(db0).filter((t) => t !== '_migrations');
    const snapshot = dump(db0, otherTables);
    const itemsBefore = await before.call('items.list', { projectId: libre.id });
    const boardBefore = await before.call('board.get', { projectId: libre.id, viewKey: 'kanban' });
    const appliedBefore = appliedMigrations(db0).map((m) => m.id);
    before.dispose();

    const after = env.makeApp();
    await after.call('workspace.open', { directory: dir });
    const db1 = after.requireSession().db as unknown as SqliteDb;
    expect(tableNames(db1)).toContain('board_done');
    expect(db1.get<{ n: number }>('SELECT COUNT(*) AS n FROM board_done')!.n).toBe(0);
    const now = dump(db1, otherTables);
    const stripSeen = (rows: unknown[]) => (rows as Record<string, unknown>[]).map(({ last_seen_at: _seen, ...rest }) => rest);
    for (const t of otherTables) expect(t === 'actors' ? stripSeen(now[t]!) : now[t], `table ${t}`).toEqual(t === 'actors' ? stripSeen(snapshot[t]!) : snapshot[t]);
    expect(appliedMigrations(db1).map((m) => m.id)).toEqual(expect.arrayContaining([...appliedBefore, 'boards.0003_board_done']));
    expect(await after.call('items.list', { projectId: libre.id })).toEqual(itemsBefore);
    expect(await after.call('board.get', { projectId: libre.id, viewKey: 'kanban' })).toEqual(boardBefore);
  });

  it('colonnes de la table : exactement celles du contrat ; clé = la carte ; seul le projet est référencé', () => {
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(), '0.0.0-test', '2026-10-29T00:00:00.000Z');
      const cols = db.all<{ name: string; pk: number }>(`PRAGMA table_info("board_done")`);
      expect(cols.map((c) => c.name)).toEqual(['item_id', 'project_id', 'created_at', 'created_by']);
      expect(cols.filter((c) => c.pk > 0).map((c) => c.name)).toEqual(['item_id']);
      expect(db.all<{ table: string }>(`PRAGMA foreign_key_list("board_done")`).map((f) => f.table)).toEqual(['projects']);
      expect(db.all<{ name: string }>(`PRAGMA index_list("board_done")`).some((i) => /project/.test(i.name))).toBe(true);
    } finally {
      db.close();
    }
  });

  it('migration déjà appliquée : non rejouée ; rejouée à la main, le moteur de tables la refuse', () => {
    const db = new SqliteDb(':memory:');
    try {
      expect(migrate(db, migrationsOf(), '0.0.0-test', '2026-10-29T00:00:00.000Z')).toContain('boards.0003_board_done');
      expect(migrate(db, migrationsOf(), '0.0.0-test', '2026-10-29T00:00:00.000Z')).toEqual([]);
      expect(pendingMigrations(db, migrationsOf())).toEqual([]);
      expect(() => boardsMigrations[2]!.up(db)).toThrow(/already exists/);
    } finally {
      db.close();
    }
  });

  it('un espace migré ne se rouvre pas avec une version qui ne connaît pas boards.0003 (WORKSPACE_TOO_NEW)', () => {
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(), '0.0.0-test', '2026-10-29T00:00:00.000Z');
      expect(() => pendingMigrations(db, migrationsOf(withOldBoards))).toThrowError(expect.objectContaining({ code: 'WORKSPACE_TOO_NEW' }));
    } finally {
      db.close();
    }
  });
});
