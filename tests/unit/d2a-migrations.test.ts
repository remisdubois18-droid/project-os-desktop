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
