/**
 * A5 — migration `core.0013_project_trash` sur une base d'avant (UC-37) : colonne `projects.deleted_at` additive, nulle
 * partout ; aucune autre colonne ni ligne ne change ; la contrainte sur `status` reste ; la migration est à sens unique.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { coreMigrations } from '../../src/backend/modules/core/migrations';

const ID = 'core.0013_project_trash';
const dirs: string[] = [];
// Bases fermées avant le retrait de leur dossier : sous Windows, un fichier SQLite ouvert ne se retire pas (EPERM).
const bases: SqliteDb[] = [];
afterEach(() => {
  for (const b of bases.splice(0)) b.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function upTo(stop: string): SqliteDb {
  const dir = mkdtempSync(join(tmpdir(), 'a5-0013-'));
  dirs.push(dir);
  const db = new SqliteDb(join(dir, 'base.db'));
  bases.push(db);
  db.exec('PRAGMA foreign_keys = OFF');
  for (const m of coreMigrations) {
    if (m.id === stop) break;
    m.up(db);
  }
  return db;
}
const migration = () => coreMigrations.find((m) => m.id === ID)!;
const project = (db: SqliteDb, id: string, status: string) =>
  db.run(
    `INSERT INTO projects (id, name, method_key, method_version, status, created_at, created_by, updated_at, updated_by, rev) VALUES (?, ?, 'builtin.simple', '1.3.0', ?, '2026-10-01', 'Camille', '2026-10-02', 'Léa', 4)`,
    id,
    id,
    status,
  );

describe('A5 : migration core.0013_project_trash', () => {
  it('existe, juste après core.0012, en une seule instruction', () => {
    const ids = coreMigrations.map((m) => m.id);
    expect(ids.indexOf(ID)).toBe(ids.indexOf('core.0012_item_rank') + 1);
    expect(migration().up.toString().match(/db\.(exec|run)\(/g)).toHaveLength(1);
  });

  it('colonne neuve, nulle partout ; rien d’autre ne change ; la contrainte de statut reste', () => {
    const db = upTo(ID);
    project(db, 'p1', 'active');
    project(db, 'p2', 'closed');
    project(db, 'p3', 'archived');
    const before = db.all<Record<string, unknown>>(`SELECT * FROM projects ORDER BY id`);
    migration().up(db);
    // Texte différent de la lecture d'avant : le préparé d'avant garderait les anciennes colonnes.
    const after = db.all<Record<string, unknown>>(`SELECT p.* FROM projects p ORDER BY p.id`);
    expect(after).toHaveLength(3);
    for (let i = 0; i < before.length; i++) {
      const { deleted_at, ...rest } = after[i]!;
      expect(deleted_at).toBeNull();
      expect(rest).toEqual(before[i]);
    }
    const cols = db.all<{ name: string; notnull: number }>(`PRAGMA table_info(projects)`);
    expect(cols.filter((c) => c.name === 'deleted_at')).toEqual([expect.objectContaining({ notnull: 0 })]);
    expect(cols).toHaveLength(Object.keys(before[0]!).length + 1);
    expect(() => project(db, 'p4', 'deleted')).toThrow();
  });

  it('rejouée, elle est refusée proprement (colonne déjà là)', () => {
    const db = upTo(ID);
    migration().up(db);
    expect(() => migration().up(db)).toThrow();
  });
});
