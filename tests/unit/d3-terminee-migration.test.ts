/**
 * D3-CARTE-TERMINEE — migration `core.0013_item_done` sur une base d'avant (UC-15, UC-42) : colonne `items.done_at`
 * additive, nulle partout ; rien d'autre ne change ; une migration jouée deux fois est refusée proprement.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { coreMigrations } from '../../src/backend/modules/core/migrations';

const ID = 'core.0013_item_done';
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function upTo(stop: string | null): SqliteDb {
  const dir = mkdtempSync(join(tmpdir(), 'd3-0013-'));
  dirs.push(dir);
  const db = new SqliteDb(join(dir, 'base.db'));
  db.exec('PRAGMA foreign_keys = OFF');
  for (const m of coreMigrations) {
    if (m.id === stop) break;
    m.up(db);
  }
  return db;
}
const migration = () => coreMigrations.find((m) => m.id === ID)!;

const project = (db: SqliteDb, id: string) =>
  db.run(
    `INSERT INTO projects (id, name, method_key, method_version, status, created_at, created_by, updated_at, updated_by) VALUES (?, ?, 'builtin.board', '1.0.0', 'active', '2026-10-01', 'Camille', '2026-10-01', 'Camille')`,
    id,
    id,
  );
const item = (db: SqliteDb, projectId: string, seq: number, id: string, deleted: string | null = null) =>
  db.run(
    `INSERT INTO items (id, project_id, type_key, ref, seq, title, state, created_at, created_by, updated_at, updated_by, deleted_at, rank, rev) VALUES (?, ?, 'carte', ?, ?, ?, NULL, '2026-10-01', 'Camille', '2026-10-02', 'Léa', ?, ?, 7)`,
    id,
    projectId,
    `C-${seq}`,
    seq,
    `Carte ${id}`,
    deleted,
    `0000000${seq}`,
  );

describe('D3 : migration core.0013_item_done', () => {
  it('existe, juste après core.0012, et ajoute la colonne facultative `done_at`', () => {
    const ids = coreMigrations.map((m) => m.id);
    expect(ids.indexOf(ID)).toBe(ids.indexOf('core.0012_item_rank') + 1);
    const db = upTo(ID);
    migration().up(db);
    const col = db.all<{ name: string; notnull: number; dflt_value: string | null }>(`PRAGMA table_info(items)`).find((c) => c.name === 'done_at')!;
    expect(col).toBeTruthy();
    expect(col.notnull).toBe(0);
    expect(col.dflt_value).toBeNull();
  });

  it('colonne neuve, nulle partout ; rangs, révisions, auteurs, états et éléments supprimés inchangés', () => {
    const db = upTo(ID);
    project(db, 'p1');
    project(db, 'p2');
    item(db, 'p1', 1, 'a');
    item(db, 'p1', 2, 'b', '2026-10-05');
    item(db, 'p2', 1, 'c');
    const before = db.all<Record<string, unknown>>(`SELECT * FROM items ORDER BY id`);
    migration().up(db);
    // Texte différent : la base met en cache les instructions préparées, dont la liste des colonnes.
    const after = db.all<Record<string, unknown>>(`SELECT * FROM items ORDER BY id ASC`);
    expect(after).toHaveLength(before.length);
    for (let i = 0; i < before.length; i++) {
      const { done_at, ...rest } = after[i]!;
      expect(done_at).toBeNull();
      expect(rest).toEqual(before[i]);
    }
  });

  it('une seule instruction, sans lecture ni écriture de lignes (autonome)', () => {
    const text = migration().up.toString();
    expect(text.match(/ALTER TABLE/g)).toHaveLength(1);
    expect(text).not.toMatch(/\.all\(|\.get\(|\.run\(|import/);
  });

  it('espace vide : la colonne existe ; rejouée, la migration est refusée proprement', () => {
    const db = upTo(ID);
    migration().up(db);
    expect(db.all(`SELECT * FROM items`)).toEqual([]);
    expect(() => migration().up(db)).toThrow(/duplicate column/i);
    expect(db.all<{ name: string }>(`PRAGMA table_info(items)`).filter((c) => c.name === 'done_at')).toHaveLength(1);
  });
});
