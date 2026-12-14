/**
 * SM-11, critère (1) — Migration `core.0014_method_draft_archive` sur une base migrée jusqu'à `core.0013` : table d'archive et
 * quatre colonnes neuves (nulles pour l'existant), aucune ligne réécrite, déclencheur d'immuabilité complet (nom, description,
 * origine, auteurs, dates, note, À quels projets, uid, filiation), seuls `status` et `deprecated_*` bougent hors brouillon,
 * archive jamais modifiée, migration autonome sans lecture, table classée (portée espace).
 */
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { classifyTables } from '../../src/backend/modules/projectfile/select';
import { readSchema } from '../../src/backend/modules/projectfile/schema-info';
import { coreMigrations } from '../../src/backend/modules/core/migrations';

const ID = 'core.0014_method_draft_archive';
const dirs: string[] = [];
// Bases fermées avant le retrait de leur dossier : sous Windows, un fichier SQLite ouvert ne se retire pas (EPERM).
const bases: SqliteDb[] = [];
afterEach(() => {
  for (const b of bases.splice(0)) b.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function upTo0013(): SqliteDb {
  const dir = mkdtempSync(join(tmpdir(), 'sm11-0014-'));
  dirs.push(dir);
  const db = new SqliteDb(join(dir, 'base.db'));
  bases.push(db);
  for (const m of coreMigrations) {
    if (m.id === ID) break;
    m.up(db);
  }
  return db;
}
const insert = (db: SqliteDb, version: string, status: string) =>
  db.run(
    `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by, published_at, published_by)
     VALUES ('user.m', ?, ?, 'user', 'Nom', 'Desc', '{"k":1}', 'abc', '2026-10-01', 'Camille', ?, ?)`,
    version,
    status,
    status === 'draft' ? null : '2026-10-02',
    status === 'draft' ? null : 'Camille',
  );
const migration = () => coreMigrations.find((m) => m.id === ID);

describe('SM-11 : core.0014_method_draft_archive', () => {
  it('existe, juste après core.0013 (d’autres migrations du noyau peuvent la suivre : core.0015 de SM-14)', () => {
    expect(migration()).toBeDefined();
    const ids = coreMigrations.map((m) => m.id);
    expect(ids.indexOf(ID)).toBe(ids.indexOf('core.0013_project_trash') + 1);
  });

  it('ajoute la table et les colonnes sans réécrire aucune ligne', () => {
    const db = upTo0013();
    insert(db, '1.0.0', 'published');
    insert(db, '1.1.0', 'deprecated');
    insert(db, '1.2.0', 'draft');
    const before = db.all(`SELECT * FROM method_versions ORDER BY version`);
    migration()!.up(db);
    const cols = db.all<{ name: string }>(`SELECT name FROM pragma_table_info('method_versions')`).map((c) => c.name);
    for (const c of ['release_note', 'applies_to', 'method_uid', 'derived_from_version']) expect(cols).toContain(c);
    const after = db.all<Record<string, unknown>>(`SELECT *, 0 AS _neuf FROM method_versions ORDER BY version`).map(({ _neuf, ...r }) => r);
    for (const r of after) for (const c of ['release_note', 'applies_to', 'method_uid', 'derived_from_version']) expect(r[c]).toBeNull();
    const strip = (rows: Array<Record<string, unknown>>) =>
      rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !['release_note', 'applies_to', 'method_uid', 'derived_from_version'].includes(k))));
    expect(strip(after)).toEqual(strip(before as Array<Record<string, unknown>>));
    const archiveCols = db.all<{ name: string }>(`SELECT name FROM pragma_table_info('method_draft_archive')`).map((c) => c.name);
    for (const c of ['id', 'method_key', 'version', 'origin', 'name', 'description', 'definition', 'checksum', 'created_at', 'created_by', 'derived_from_key', 'derived_from_version', 'method_uid', 'applies_to', 'archived_at', 'archived_by', 'reason'])
      expect(archiveCols).toContain(c);
  });

  it('refuse la modification directe de chaque colonne d’une version publiée (critère 1 : le nom y compris)', () => {
    const db = upTo0013();
    insert(db, '1.0.0', 'published');
    migration()!.up(db);
    const sets: Record<string, string> = {
      name: `name = 'Autre'`,
      description: `description = 'Autre'`,
      origin: `origin = 'imported'`,
      created_by: `created_by = 'Lou'`,
      created_at: `created_at = '2027-01-01'`,
      published_at: `published_at = '2027-01-01'`,
      published_by: `published_by = 'Lou'`,
      release_note: `release_note = 'x'`,
      applies_to: `applies_to = 'x'`,
      method_uid: `method_uid = 'x'`,
      derived_from_version: `derived_from_version = '1.0.0'`,
      derived_from_key: `derived_from_key = 'x'`,
      definition: `definition = '{}'`,
      checksum: `checksum = 'z'`,
    };
    for (const [col, set] of Object.entries(sets)) expect(() => db.run(`UPDATE method_versions SET ${set} WHERE version = '1.0.0'`), col).toThrow(/IMMUTABLE/);
    expect(() => db.run(`UPDATE method_versions SET status = 'draft' WHERE version = '1.0.0'`)).toThrow(/IMMUTABLE/);
    expect(() => db.run(`DELETE FROM method_versions WHERE version = '1.0.0'`)).toThrow(/IMMUTABLE/);
  });

  it('laisse bouger status et deprecated_* d’une version publiée, et tout d’un brouillon', () => {
    const db = upTo0013();
    insert(db, '1.0.0', 'published');
    insert(db, '1.1.0', 'draft');
    migration()!.up(db);
    db.run(`UPDATE method_versions SET status = 'deprecated', deprecated_at = 'x', deprecated_by = 'y', deprecation_reason = 'z' WHERE version = '1.0.0'`);
    db.run(`UPDATE method_versions SET status = 'published', deprecated_at = NULL, deprecated_by = NULL, deprecation_reason = NULL WHERE version = '1.0.0'`);
    db.run(`UPDATE method_versions SET name = 'Autre', release_note = 'n', applies_to = 'a', method_uid = 'u', derived_from_version = '1.0.0' WHERE version = '1.1.0'`);
    db.run(`DELETE FROM method_versions WHERE version = '1.1.0'`);
  });

  it('une archive n’est jamais modifiée', () => {
    const db = upTo0013();
    migration()!.up(db);
    db.run(
      `INSERT INTO method_draft_archive (id, method_key, version, origin, name, description, definition, checksum, created_at, created_by, archived_at, archived_by)
       VALUES ('a', 'user.m', '1.0.0', 'user', 'N', '', '{}', 'c', 't', 'u', 't', 'u')`,
    );
    expect(() => db.run(`UPDATE method_draft_archive SET reason = 'x' WHERE id = 'a'`)).toThrow(/IMMUTABLE/);
    db.run(`DELETE FROM method_draft_archive WHERE id = 'a'`); // retirée seulement par sa restauration
  });

  it('est autonome : DDL seul, aucune lecture', () => {
    const reads: string[] = [];
    const db = {
      exec: () => undefined,
      run: () => ({ changes: 0, lastInsertRowid: 0 }),
      get: (sql: string) => void reads.push(sql),
      all: (sql: string) => (reads.push(sql), []),
      transaction: <T>(fn: () => T) => fn(),
      inTransaction: true,
      path: ':memory:',
      close: () => undefined,
    };
    migration()!.up(db as never);
    expect(reads).toEqual([]);
    expect(createHash('sha256').update(migration()!.up.toString()).digest('hex')).toHaveLength(64);
  });

  it('la table neuve est classée (portée espace), jamais reprise dans le fichier du projet', () => {
    const db = new SqliteDb(':memory:');
    for (const m of BACKEND_MODULES) for (const migration of m.migrations) migration.up(db);
    const { unclassified, classes } = classifyTables(BACKEND_MODULES, readSchema(db));
    expect(unclassified).toEqual([]);
    expect(classes.get('method_draft_archive')).toBeDefined();
    expect(classes.get('method_draft_archive')?.kind).not.toBe('carried');
    db.close();
  });
});
