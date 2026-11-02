/**
 * T5b, étape 6 : migration `boards.0008_card_templates` (UC-16, UC-42). Sur un espace monté jusqu'à `boards.0007` avec projets, cartes,
 * colonnes, rangements, étiquettes et listes à cocher : **trois** tables neuves et vides, aucune autre table ni ligne touchée,
 * `items.list` et `board.get` identiques ; migration déjà appliquée non rejouée ; un espace migré ne se rouvre pas avec une version
 * qui ne la connaît pas ; noms de colonnes sans `template_id` (nom réservé de la vérification du fichier du projet). Modèle :
 * `t4-migration.test.ts`. Essai écrit dans la même passe que le code (écart dit au journal).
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

const ID = 'boards.0008_card_templates';
const TABLES = ['board_card_template_entries', 'board_card_template_labels', 'board_card_templates'];
const migrationsOf = (modules: readonly BackendModule[] = BACKEND_MODULES): ModuleMigrations[] => modules.map((m) => ({ module: m.id, migrations: m.migrations }));
const tableNames = (db: SqliteDb) => db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).map((r) => r.name);
const dump = (db: SqliteDb, tables: string[]) => Object.fromEntries(tables.map((t) => [t, db.all<Record<string, unknown>>(`SELECT * FROM "${t}" ORDER BY rowid`)]));
const boardsUntil0007: BackendModule = { ...BACKEND_MODULES.find((m) => m.id === 'boards')!, migrations: boardsMigrations.filter((m) => m.id !== ID) };
const withOldBoards = BACKEND_MODULES.map((m) => (m.id === 'boards' ? boardsUntil0007 : m));

describe('T5b : migration boards.0008_card_templates', () => {
  it('le module garde ses sept migrations et ajoute la huitième, additive', () => {
    expect(boardsMigrations.map((m) => m.id).slice(0, 7)).toEqual(['boards.0001_init', 'boards.0002_board_limits', 'boards.0003_board_done', 'boards.0004_free_columns', 'boards.0005_archived_cards', 'boards.0006_archived_columns', 'boards.0007_intake_column']);
    expect(boardsMigrations[7]!.id).toBe(ID);
  });

  it('espace monté jusqu’à boards.0007 : trois tables neuves et vides, rien d’autre n’est touché, lectures identiques', async () => {
    env = testEnv();
    const before = env.makeApp({ modules: withOldBoards });
    const dir = join(env.workspacesDir, 'ws');
    await before.call('workspace.create', { directory: dir, name: 'Avant' });
    const draft = await before.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'Essai libre' });
    const def = structuredClone(draft.definition) as { objectTypes: { workflow?: string }[]; workflows: unknown[] };
    delete def.objectTypes[0]!.workflow;
    def.workflows = [];
    await before.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def as never });
    await before.call('methods.publish', { key: 'essai.libre', version: draft.version });
    const libre = await before.call('projects.create', { name: 'Libre', methodKey: 'essai.libre' });
    const card = (await before.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Une carte' }))!;
    const [todo] = (await before.call('board.createColumns', { projectId: libre.id, viewKey: 'kanban', columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'Fait', rank: '00000002V' }] })).columns;
    await before.call('board.placeCard', { itemId: card.id, viewKey: 'kanban', columnId: todo!.id });
    const label = (await before.call('label.create', { projectId: libre.id, name: 'Urgent', color: 'rouge' })).labels[0]!;
    await before.call('label.attach', { itemId: card.id, labelId: label.id });
    await before.call('checklist.add', { itemId: card.id, text: 'Une case' });
    const db0 = before.requireSession().db as unknown as SqliteDb;
    expect(tableNames(db0).filter((t) => TABLES.includes(t))).toEqual([]);
    const otherTables = tableNames(db0).filter((t) => t !== '_migrations');
    const snapshot = dump(db0, otherTables);
    const appliedBefore = appliedMigrations(db0).map((m) => m.id);
    const itemsBefore = await before.call('items.list', { projectId: libre.id });
    const boardBefore = await before.call('board.get', { projectId: libre.id, viewKey: 'kanban' });
    before.dispose();

    const after = env.makeApp();
    await after.call('workspace.open', { directory: dir });
    const db1 = after.requireSession().db as unknown as SqliteDb;
    expect(tableNames(db1).filter((t) => !otherTables.includes(t) && t !== '_migrations')).toEqual(TABLES);
    for (const t of TABLES) expect(db1.get<{ n: number }>(`SELECT COUNT(*) AS n FROM "${t}"`)!.n, t).toBe(0);
    const now = dump(db1, otherTables);
    const stripSeen = (rows: unknown[]) => (rows as Record<string, unknown>[]).map(({ last_seen_at: _seen, ...rest }) => rest);
    for (const t of otherTables) expect(t === 'actors' ? stripSeen(now[t]!) : now[t], `table ${t}`).toEqual(t === 'actors' ? stripSeen(snapshot[t]!) : snapshot[t]);
    expect(appliedMigrations(db1).map((m) => m.id)).toEqual([...appliedBefore, ID]);
    expect(await after.call('items.list', { projectId: libre.id })).toEqual(itemsBefore);
    expect(await after.call('board.get', { projectId: libre.id, viewKey: 'kanban' })).toEqual(boardBefore);
    expect((await after.call('board.getTemplates', { projectId: libre.id })).templates).toEqual([]);
  });

  it('colonnes : exactement celles du contrat ; toute référence à une ligne se termine par _id et jamais template_id ; seul le projet est référencé', () => {
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(), '0.0.0-test', '2026-11-02T00:00:00.000Z');
      const cols = (t: string) => db.all<{ name: string }>(`PRAGMA table_info("${t}")`).map((c) => c.name);
      expect(cols('board_card_templates')).toEqual(['id', 'project_id', 'type_key', 'title', 'fields', 'created_at', 'created_by', 'archived_at', 'archived_by']);
      expect(cols('board_card_template_labels')).toEqual(['card_template_id', 'project_id', 'label_name']);
      expect(cols('board_card_template_entries')).toEqual(['id', 'card_template_id', 'project_id', 'position', 'text']);
      for (const t of TABLES) {
        expect(cols(t)).not.toContain('template_id');
        expect(db.all<{ table: string }>(`PRAGMA foreign_key_list("${t}")`).map((f) => f.table)).toEqual(['projects']);
      }
    } finally {
      db.close();
    }
  });

  it('migration déjà appliquée : non rejouée ; rejouée à la main, le moteur de tables la refuse', () => {
    const db = new SqliteDb(':memory:');
    try {
      expect(migrate(db, migrationsOf(), '0.0.0-test', '2026-11-02T00:00:00.000Z')).toContain(ID);
      expect(migrate(db, migrationsOf(), '0.0.0-test', '2026-11-02T00:00:00.000Z')).toEqual([]);
      expect(pendingMigrations(db, migrationsOf())).toEqual([]);
      expect(() => boardsMigrations[7]!.up(db)).toThrow(/already exists/);
    } finally {
      db.close();
    }
  });

  it('un espace migré ne se rouvre pas avec une version qui ne connaît pas boards.0008 (WORKSPACE_TOO_NEW)', () => {
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(), '0.0.0-test', '2026-11-02T00:00:00.000Z');
      expect(() => pendingMigrations(db, migrationsOf(withOldBoards))).toThrowError(expect.objectContaining({ code: 'WORKSPACE_TOO_NEW' }));
    } finally {
      db.close();
    }
  });
});
