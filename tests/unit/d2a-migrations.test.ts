/**
 * D2a : migrations `labels.0001_init` (étape 2) et `boards.0002_board_limits` (étape 6) (UC-37, UC-42). Sur un espace monté
 * jusqu'avant : tables neuves vides, aucune autre table ni ligne touchée, projets existants intacts ; migration déjà
 * appliquée non rejouée ; un espace migré ne se rouvre pas avec une version qui ne la connaît pas (WORKSPACE_TOO_NEW).
 * Modèle : `d1b-migration-colonnes.test.ts`. L'espace d'avant est un espace réel créé sans le module.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { appliedMigrations, migrate, pendingMigrations, type ModuleMigrations } from '../../src/backend/db/migrations';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { labelsMigrations } from '../../src/backend/modules/labels/migrations';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const LABEL_TABLES = ['label_assignments', 'labels'];
const migrationsOf = (without?: string): ModuleMigrations[] => BACKEND_MODULES.filter((m) => m.id !== without).map((m) => ({ module: m.id, migrations: m.migrations }));
const tableNames = (db: SqliteDb) => db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).map((r) => r.name);
function dump(db: SqliteDb, tables: string[]): Record<string, unknown[]> {
  return Object.fromEntries(tables.map((t) => [t, db.all<Record<string, unknown>>(`SELECT * FROM "${t}" ORDER BY rowid`)]));
}

describe('D2a : migration labels.0001_init', () => {
  it('le module existe et porte une seule migration additive', () => {
    expect(BACKEND_MODULES.map((m) => m.id)).toContain('labels');
    expect(labelsMigrations.map((m) => m.id)).toEqual(['labels.0001_init']);
  });

  it('espace monté jusqu’avant : deux tables neuves vides, rien d’autre n’est touché', async () => {
    env = testEnv();
    const before = env.makeApp({ modules: BACKEND_MODULES.filter((m) => m.id !== 'labels') });
    const dir = join(env.workspacesDir, 'ws');
    await before.call('workspace.create', { directory: dir, name: 'Avant' });
    const project = await before.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await before.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Une action' });
    const db0 = before.requireSession().db as unknown as SqliteDb;
    expect(tableNames(db0).filter((t) => LABEL_TABLES.includes(t))).toEqual([]);
    const otherTables = tableNames(db0).filter((t) => t !== '_migrations');
    const snapshot = dump(db0, otherTables);
    const appliedBefore = appliedMigrations(db0).map((m) => m.id);
    before.dispose();

    const after = env.makeApp();
    await after.call('workspace.open', { directory: dir });
    const db1 = after.requireSession().db as unknown as SqliteDb;
    expect(tableNames(db1).filter((t) => LABEL_TABLES.includes(t))).toEqual(LABEL_TABLES);
    for (const t of LABEL_TABLES) expect(db1.get<{ n: number }>(`SELECT COUNT(*) AS n FROM "${t}"`)!.n, t).toBe(0);
    const now = dump(db1, otherTables);
    const stripSeen = (rows: unknown[]) => (rows as Record<string, unknown>[]).map(({ last_seen_at: _seen, ...rest }) => rest);
    for (const t of otherTables) expect(t === 'actors' ? stripSeen(now[t]!) : now[t], `table ${t}`).toEqual(t === 'actors' ? stripSeen(snapshot[t]!) : snapshot[t]);
    expect(appliedMigrations(db1).map((m) => m.id)).toEqual(expect.arrayContaining([...appliedBefore, 'labels.0001_init']));
    expect((await after.call('projects.list', {})).map((p) => p.name)).toEqual(['Alpha']);
  });

  it('colonnes des deux tables : exactement celles du contrat, auteurs nommés created_by / updated_by', () => {
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(), '0.0.0-test', '2026-10-28T00:00:00.000Z');
      const cols = (t: string) => db.all<{ name: string }>(`PRAGMA table_info("${t}")`).map((c) => c.name);
      expect(cols('labels')).toEqual(['id', 'project_id', 'name', 'color', 'created_at', 'created_by', 'updated_at', 'updated_by']);
      expect(cols('label_assignments')).toEqual(['item_id', 'label_id', 'project_id', 'created_at', 'created_by']);
      const pk = (t: string) => db.all<{ name: string; pk: number }>(`PRAGMA table_info("${t}")`).filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name);
      expect(pk('labels')).toEqual(['id']);
      expect(pk('label_assignments')).toEqual(['item_id', 'label_id']);
      // aucune clé étrangère vers la carte ni vers l'étiquette (un rejeu applique ce qu'il reçoit) : seul le projet est référencé
      expect(db.all<{ table: string }>(`PRAGMA foreign_key_list("label_assignments")`).map((f) => f.table)).toEqual(['projects']);
    } finally {
      db.close();
    }
  });

  it('migration déjà appliquée : non rejouée ; rejouée à la main, le moteur de tables la refuse', () => {
    const db = new SqliteDb(':memory:');
    try {
      expect(migrate(db, migrationsOf(), '0.0.0-test', '2026-10-28T00:00:00.000Z')).toContain('labels.0001_init');
      expect(migrate(db, migrationsOf(), '0.0.0-test', '2026-10-28T00:00:00.000Z')).toEqual([]);
      expect(pendingMigrations(db, migrationsOf())).toEqual([]);
      expect(() => labelsMigrations[0]!.up(db)).toThrow(/already exists/);
    } finally {
      db.close();
    }
  });

  it('un espace migré ne se rouvre pas avec une version qui ne connaît pas la migration (WORKSPACE_TOO_NEW)', () => {
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(), '0.0.0-test', '2026-10-28T00:00:00.000Z');
      expect(() => pendingMigrations(db, migrationsOf('labels'))).toThrowError(expect.objectContaining({ code: 'WORKSPACE_TOO_NEW' }));
    } finally {
      db.close();
    }
  });
});

describe('D2a : migration boards.0002_board_limits', () => {
  const BOARD_TABLES_BEFORE = ['board_columns', 'board_display', 'board_placements'];
  it('le module boards porte maintenant deux migrations additives, dans l’ordre', async () => {
    const { boardsMigrations } = await import('../../src/backend/modules/boards/migrations');
    expect(boardsMigrations.map((m) => m.id).slice(0, 2)).toEqual(['boards.0001_init', 'boards.0002_board_limits']);
  });

  it('espace monté jusqu’à boards.0001 : une table neuve vide, aucune autre table ni ligne touchée, les trois tables de D1B intactes', async () => {
    const { boardsMigrations } = await import('../../src/backend/modules/boards/migrations');
    env = testEnv();
    const upToFirst = BACKEND_MODULES.map((m) => (m.id === 'boards' ? { ...m, migrations: boardsMigrations.slice(0, 1) } : m));
    const before = env.makeApp({ modules: upToFirst });
    const dir = join(env.workspacesDir, 'ws2');
    await before.call('workspace.create', { directory: dir, name: 'Avant' });
    const project = await before.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
    await before.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Une action' });
    const db0 = before.requireSession().db as unknown as SqliteDb;
    // Réglage d'affichage écrit comme l'aurait fait la version d'avant (le service d'aujourd'hui lit déjà la table des limites).
    db0.run(`INSERT INTO board_display (project_id, view_key, state_key, label, hidden, rank, merged_into, created_at, created_by, updated_at, updated_by) VALUES (?, 'kanban', 'en_cours', 'En route', 0, NULL, NULL, 'a', 'b', 'a', 'b')`, project.id);
    expect(tableNames(db0)).not.toContain('board_limits');
    const otherTables = tableNames(db0).filter((t) => t !== '_migrations');
    const snapshot = dump(db0, otherTables);
    const appliedBefore = appliedMigrations(db0).map((m) => m.id);
    expect(appliedBefore).toContain('boards.0001_init');
    expect(appliedBefore).not.toContain('boards.0002_board_limits');
    before.dispose();

    const after = env.makeApp();
    await after.call('workspace.open', { directory: dir });
    const db1 = after.requireSession().db as unknown as SqliteDb;
    expect(tableNames(db1)).toContain('board_limits');
    expect(db1.get<{ n: number }>('SELECT COUNT(*) AS n FROM board_limits')!.n).toBe(0);
    const stripSeen = (rows: unknown[]) => (rows as Record<string, unknown>[]).map(({ last_seen_at: _seen, ...rest }) => rest);
    const now = dump(db1, otherTables);
    for (const t of otherTables) expect(t === 'actors' ? stripSeen(now[t]!) : now[t], `table ${t}`).toEqual(t === 'actors' ? stripSeen(snapshot[t]!) : snapshot[t]);
    for (const t of BOARD_TABLES_BEFORE) expect(tableNames(db1)).toContain(t);
    expect(appliedMigrations(db1).map((m) => m.id)).toEqual([...appliedBefore, 'boards.0002_board_limits', 'boards.0003_board_done', 'boards.0004_free_columns', 'boards.0005_archived_cards', 'boards.0006_archived_columns', 'boards.0007_intake_column', 'boards.0008_card_templates', 'boards.0009_status_choice', 'boards.0010_look', 'boards.0011_extra_boards']);
    // K-LIBRE (étape 3b) : `board.get` ne rend plus les réglages d'affichage (colonnes libres) ; la ligne écrite par la version d'avant reste stockée.
    expect((await after.call('board.get', { projectId: project.id, viewKey: 'kanban' })).display).toEqual([]);
    expect(db1.get<{ n: number }>('SELECT COUNT(*) AS n FROM board_display')!.n).toBe(1);
  });

  it('colonnes de la table : celles du contrat, auteurs nommés created_by / updated_by, clé primaire (projet, tableau, colonne)', () => {
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(), '0.0.0-test', '2026-10-28T00:00:00.000Z');
      const cols = db.all<{ name: string; pk: number }>(`PRAGMA table_info("board_limits")`);
      expect(cols.map((c) => c.name)).toEqual(['project_id', 'view_key', 'column_key', 'max_cards', 'created_at', 'created_by', 'updated_at', 'updated_by']);
      expect(cols.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name)).toEqual(['project_id', 'view_key', 'column_key']);
      expect(() => db.run(`INSERT INTO board_limits (project_id, view_key, column_key, max_cards, created_at, created_by, updated_at, updated_by) VALUES ('p', 'k', 'c', 0, 'a', 'b', 'a', 'b')`)).toThrow();
    } finally {
      db.close();
    }
  });

  it('migration rejouée refusée par le moteur ; un espace migré ne se rouvre pas avec une version qui ne la connaît pas (WORKSPACE_TOO_NEW)', async () => {
    const { boardsMigrations } = await import('../../src/backend/modules/boards/migrations');
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(), '0.0.0-test', '2026-10-28T00:00:00.000Z');
      expect(migrate(db, migrationsOf(), '0.0.0-test', '2026-10-28T00:00:00.000Z')).toEqual([]);
      expect(() => boardsMigrations[1]!.up(db)).toThrow(/already exists/);
      const older = BACKEND_MODULES.map((m) => ({ module: m.id, migrations: m.id === 'boards' ? boardsMigrations.slice(0, 1) : m.migrations }));
      expect(() => pendingMigrations(db, older)).toThrowError(expect.objectContaining({ code: 'WORKSPACE_TOO_NEW' }));
    } finally {
      db.close();
    }
  });
});
