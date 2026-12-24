/**
 * T4a : migration `boards.0005_archived_cards` (UC-37, UC-42). Sur un espace monté jusqu'à `boards.0004` avec projets, cartes,
 * colonnes, rangements, limites et marques : **une** table neuve et vide, aucune autre table ni ligne touchée, `items.list` et
 * `board.get` identiques ; migration déjà appliquée non rejouée ; un espace migré ne se rouvre pas avec une version qui ne la
 * connaît pas. Modèle : `d3-terminee-migration.test.ts`.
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
const ID = 'boards.0005_archived_cards';
/** Le module `boards` tel qu'il était à `boards.0004` : l'espace d'avant est un espace réel créé sans la migration. `boards.0011_extra_boards` est gardée : le code d'aujourd'hui lit sa table pour ouvrir un projet. */
const boardsUntil0004: BackendModule = { ...BACKEND_MODULES.find((m) => m.id === 'boards')!, migrations: boardsMigrations.filter((m) => m.id !== ID && m.id !== 'boards.0006_archived_columns' && m.id !== 'boards.0007_intake_column' && m.id !== 'boards.0008_card_templates' && m.id !== 'boards.0009_status_choice' && m.id !== 'boards.0010_look') };
const withOldBoards = BACKEND_MODULES.map((m) => (m.id === 'boards' ? boardsUntil0004 : m));

describe('T4a : migration boards.0005_archived_cards', () => {
  it('le module garde ses quatre migrations, ajoute la cinquième (T4a) puis la sixième et la septième (T4b), additives', () => {
    expect(boardsMigrations.map((m) => m.id)).toEqual(['boards.0001_init', 'boards.0002_board_limits', 'boards.0003_board_done', 'boards.0004_free_columns', ID, 'boards.0006_archived_columns', 'boards.0007_intake_column', 'boards.0008_card_templates', 'boards.0009_status_choice', 'boards.0010_look', 'boards.0011_extra_boards']);
  });

  it('espace monté jusqu’à boards.0004 : une table neuve et vide, rien d’autre n’est touché, lectures identiques', async () => {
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
    // Le rangement est posé à la main : l'espace d'avant n'a pas la table que le service de `placeCard` consulte désormais.
    before.requireSession().db.run(
      `INSERT INTO board_placements (item_id, view_key, project_id, column_id, created_at, created_by, updated_at, updated_by) VALUES (?, 'kanban', ?, ?, 'x', 'x', 'x', 'x')`,
      card.id, libre.id, todo!.id,
    );
    // Comme le rangement : la limite est posée à la main (le service de `setLimit` consulte la table des colonnes archivées de T4b).
    before.requireSession().db.run(
      `INSERT INTO board_limits (project_id, view_key, column_key, max_cards, created_at, created_by, updated_at, updated_by) VALUES (?, 'kanban', ?, 3, 'x', 'x', 'x', 'x')`,
      libre.id, todo!.id,
    );
    await before.call('board.setDone', { itemId: card.id, done: true });
    const db0 = before.requireSession().db as unknown as SqliteDb;
    expect(tableNames(db0)).not.toContain('board_archived_cards');
    const otherTables = tableNames(db0).filter((t) => t !== '_migrations');
    const snapshot = dump(db0, otherTables);
    const itemsBefore = await before.call('items.list', { projectId: libre.id });
    const boardBefore = await before.call('board.get', { projectId: libre.id, viewKey: 'kanban' });
    const appliedBefore = appliedMigrations(db0).map((m) => m.id);
    before.dispose();

    const after = env.makeApp();
    await after.call('workspace.open', { directory: dir });
    const db1 = after.requireSession().db as unknown as SqliteDb;
    const added = tableNames(db1).filter((t) => !otherTables.includes(t) && t !== '_migrations');
    expect(added).toEqual(['board_archived_cards', 'board_archived_columns', 'board_card_covers', 'board_card_template_entries', 'board_card_template_labels', 'board_card_templates', 'board_column_looks', 'board_intake', 'board_status_choice', 'board_views']);
    expect(db1.get<{ n: number }>('SELECT COUNT(*) AS n FROM board_archived_cards')!.n).toBe(0);
    const now = dump(db1, otherTables);
    const stripSeen = (rows: unknown[]) => (rows as Record<string, unknown>[]).map(({ last_seen_at: _seen, ...rest }) => rest);
    for (const t of otherTables) expect(t === 'actors' ? stripSeen(now[t]!) : now[t], `table ${t}`).toEqual(t === 'actors' ? stripSeen(snapshot[t]!) : snapshot[t]);
    expect(appliedMigrations(db1).map((m) => m.id)).toEqual([...appliedBefore, ID, 'boards.0006_archived_columns', 'boards.0007_intake_column', 'boards.0008_card_templates', 'boards.0009_status_choice', 'boards.0010_look']);
    expect(await after.call('items.list', { projectId: libre.id })).toEqual(itemsBefore);
    expect(await after.call('board.get', { projectId: libre.id, viewKey: 'kanban' })).toEqual(boardBefore);
    expect((await after.call('board.getArchive', { projectId: libre.id, viewKey: 'kanban' })).cards).toEqual([]);
  });

  it('colonnes de la table : exactement celles du contrat ; clé = la carte ; seul le projet est référencé', () => {
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(), '0.0.0-test', '2026-10-30T00:00:00.000Z');
      const cols = db.all<{ name: string; pk: number }>(`PRAGMA table_info("board_archived_cards")`);
      expect(cols.map((c) => c.name)).toEqual(['item_id', 'project_id', 'archived_at', 'archived_by']);
      expect(cols.filter((c) => c.pk > 0).map((c) => c.name)).toEqual(['item_id']);
      expect(db.all<{ table: string }>(`PRAGMA foreign_key_list("board_archived_cards")`).map((f) => f.table)).toEqual(['projects']);
      expect(db.all<{ name: string }>(`PRAGMA index_list("board_archived_cards")`).some((i) => /project/.test(i.name))).toBe(true);
    } finally {
      db.close();
    }
  });

  it('migration déjà appliquée : non rejouée ; rejouée à la main, le moteur de tables la refuse', () => {
    const db = new SqliteDb(':memory:');
    try {
      expect(migrate(db, migrationsOf(), '0.0.0-test', '2026-10-30T00:00:00.000Z')).toContain(ID);
      expect(migrate(db, migrationsOf(), '0.0.0-test', '2026-10-30T00:00:00.000Z')).toEqual([]);
      expect(pendingMigrations(db, migrationsOf())).toEqual([]);
      expect(() => boardsMigrations[4]!.up(db)).toThrow(/already exists/);
    } finally {
      db.close();
    }
  });

  it('un espace migré ne se rouvre pas avec une version qui ne connaît pas boards.0005 (WORKSPACE_TOO_NEW)', () => {
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(), '0.0.0-test', '2026-10-30T00:00:00.000Z');
      expect(() => pendingMigrations(db, migrationsOf(withOldBoards))).toThrowError(expect.objectContaining({ code: 'WORKSPACE_TOO_NEW' }));
    } finally {
      db.close();
    }
  });
});
