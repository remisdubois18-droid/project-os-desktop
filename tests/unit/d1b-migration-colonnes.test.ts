/**
 * D1B, étape 2 : migration `boards.0001_init` (UC-16, UC-42). Sur un espace monté jusqu'avant : trois tables neuves vides,
 * aucune autre table ni ligne touchée, projets existants intacts ; migration déjà appliquée non rejouée ; un espace migré
 * ne se rouvre pas avec une version qui ne la connaît pas (WORKSPACE_TOO_NEW).
 * Modèle : `stu-migration-0011.test.ts` ; l'espace d'avant est un espace réel créé sans le module.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { appliedMigrations, migrate, pendingMigrations, type ModuleMigrations } from '../../src/backend/db/migrations';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { boardsMigrations } from '../../src/backend/modules/boards/migrations';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const BOARD_TABLES = ['board_columns', 'board_display', 'board_placements'];
const migrationsOf = (withBoards: boolean): ModuleMigrations[] => BACKEND_MODULES.filter((m) => withBoards || m.id !== 'boards').map((m) => ({ module: m.id, migrations: m.migrations }));
const tableNames = (db: SqliteDb) => db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).map((r) => r.name);
function dump(db: SqliteDb, tables: string[]): Record<string, unknown[]> {
  return Object.fromEntries(tables.map((t) => [t, db.all<Record<string, unknown>>(`SELECT * FROM "${t}" ORDER BY rowid`)]));
}

describe('D1B : migration boards.0001_init', () => {
  it('le module existe et porte une seule migration additive', () => {
    expect(BACKEND_MODULES.map((m) => m.id)).toContain('boards');
    // D2a : `boards.0002_board_limits`, puis D3 : `boards.0003_board_done` s'ajoutent après `boards.0001_init` (cette liste et la suivante sont les seules lignes changées).
    // K-LIBRE : `boards.0004_free_columns` s'ajoute après `boards.0003_board_done`.
    expect(boardsMigrations.map((m) => m.id)).toEqual(['boards.0001_init', 'boards.0002_board_limits', 'boards.0003_board_done', 'boards.0004_free_columns', 'boards.0005_archived_cards', 'boards.0006_archived_columns', 'boards.0007_intake_column', 'boards.0008_card_templates', 'boards.0009_status_choice', 'boards.0010_look', 'boards.0011_extra_boards']);
  });

  it('espace monté jusqu’avant : trois tables neuves vides, rien d’autre n’est touché', async () => {
    env = testEnv();
    // Un espace réel, créé et rempli avec les modules d'avant (sans `boards`).
    const before = env.makeApp({ modules: BACKEND_MODULES.filter((m) => m.id !== 'boards') });
    const dir = join(env.workspacesDir, 'ws');
    await before.call('workspace.create', { directory: dir, name: 'Avant' });
    const project = await before.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await before.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Une action' });
    const db0 = before.requireSession().db as unknown as SqliteDb;
    expect(tableNames(db0).filter((t) => BOARD_TABLES.includes(t))).toEqual([]);
    const otherTables = tableNames(db0).filter((t) => t !== '_migrations');
    const snapshot = dump(db0, otherTables);
    const appliedBefore = appliedMigrations(db0).map((m) => m.id);
    before.dispose();

    // Réouverture avec tous les modules : la migration est jouée.
    const after = env.makeApp();
    await after.call('workspace.open', { directory: dir });
    const db1 = after.requireSession().db as unknown as SqliteDb;
    expect(tableNames(db1).filter((t) => BOARD_TABLES.includes(t))).toEqual(BOARD_TABLES);
    // K-LIBRE : `boards.0004_free_columns` remplit, pour le projet à étapes « Alpha » (Méthode simple), une colonne par étape (5)
    // et un placement par carte (1) ; les autres tables restent vides.
    const filled: Record<string, number> = { board_columns: 5, board_placements: 1 };
    for (const t of BOARD_TABLES) expect(db1.get<{ n: number }>(`SELECT COUNT(*) AS n FROM "${t}"`)!.n, t).toBe(filled[t] ?? 0);
    const now = dump(db1, otherTables);
    // Seule l'heure de dernière vue du poste change à chaque ouverture, migration ou non.
    const stripSeen = (rows: unknown[]) => (rows as Record<string, unknown>[]).map(({ last_seen_at: _seen, ...rest }) => rest);
    for (const t of otherTables) expect(t === 'actors' ? stripSeen(now[t]!) : now[t], `table ${t}`).toEqual(t === 'actors' ? stripSeen(snapshot[t]!) : snapshot[t]);
    expect(appliedMigrations(db1).map((m) => m.id)).toEqual([...appliedBefore, 'boards.0001_init', 'boards.0002_board_limits', 'boards.0003_board_done', 'boards.0004_free_columns', 'boards.0005_archived_cards', 'boards.0006_archived_columns', 'boards.0007_intake_column', 'boards.0008_card_templates', 'boards.0009_status_choice', 'boards.0010_look', 'boards.0011_extra_boards']);
    // Les projets existants sont intacts et lisibles.
    expect((await after.call('projects.list', {})).map((p) => p.name)).toEqual(['Alpha']);
  });

  it('colonnes des trois tables : exactement celles du contrat, auteurs nommés created_by / updated_by', () => {
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(true), '0.0.0-test', '2026-10-28T00:00:00.000Z');
      const cols = (t: string) => db.all<{ name: string }>(`PRAGMA table_info("${t}")`).map((c) => c.name);
      const author = ['created_at', 'created_by', 'updated_at', 'updated_by'];
      expect(cols('board_columns')).toEqual(['id', 'project_id', 'view_key', 'label', 'rank', ...author]);
      expect(cols('board_placements')).toEqual(['item_id', 'view_key', 'project_id', 'column_id', ...author]);
      expect(cols('board_display')).toEqual(['project_id', 'view_key', 'state_key', 'label', 'hidden', 'rank', 'merged_into', ...author]);
      const pk = (t: string) => db.all<{ name: string; pk: number }>(`PRAGMA table_info("${t}")`).filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name);
      expect(pk('board_columns')).toEqual(['id']);
      expect(pk('board_placements')).toEqual(['item_id', 'view_key']);
      expect(pk('board_display')).toEqual(['project_id', 'view_key', 'state_key']);
    } finally {
      db.close();
    }
  });

  it('migration déjà appliquée : non rejouée ; rejouée à la main, le moteur de tables la refuse', () => {
    const db = new SqliteDb(':memory:');
    try {
      expect(migrate(db, migrationsOf(true), '0.0.0-test', '2026-10-28T00:00:00.000Z')).toContain('boards.0001_init');
      expect(migrate(db, migrationsOf(true), '0.0.0-test', '2026-10-28T00:00:00.000Z')).toEqual([]);
      expect(pendingMigrations(db, migrationsOf(true))).toEqual([]);
      expect(() => boardsMigrations[0]!.up(db)).toThrow(/already exists/);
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
