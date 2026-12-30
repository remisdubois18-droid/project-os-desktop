/** Migration `connectors.0022_avis_automatiques` (D-1350, D-1351) : canaux et traces gardés à l'identique, aucun avis automatique activé. */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { migrate } from '../../src/backend/db/migrations';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';

const AT = '2026-12-30T00:00:00Z';
const ID = 'connectors.0022_avis_automatiques';
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const modules = (before?: string) =>
  BACKEND_MODULES.map((m) => {
    const all = m.migrations ?? [];
    const at = before ? all.findIndex((x) => x.id === before) : -1;
    return { module: m.id, migrations: at >= 0 ? all.slice(0, at) : all };
  });

it('une base d’avant garde ses canaux et la trace de leurs envois ; la trace reste protégée', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-connectors-0022-'));
  dirs.push(dir);
  const db = new SqliteDb(join(dir, 'workspace.sqlite'));
  try {
    migrate(db, modules(ID), '0.0.0-test', AT);
    db.run(`INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by) VALUES ('m', '1', 'published', 'builtin', 'M', '', '{}', 'x', ?, 'u')`, AT);
    db.run(`INSERT INTO projects (id, name, method_key, method_version, status, created_at, created_by, updated_at, updated_by) VALUES ('pa', 'A', 'm', '1', 'active', ?, 'u', ?, 'u')`, AT, AT);
    for (const [id, tool, archived] of [['c1', 'slack', null], ['c2', 'discord', AT]] as const) {
      db.run('INSERT INTO connector_channels (id, project_id, label, tool, rev, created_at, created_by, updated_at, updated_by, archived_at) VALUES (?, ?, ?, ?, 3, ?, ?, ?, ?, ?)', id, 'pa', `Canal ${id}`, tool, AT, 'Alix', AT, 'Sam', archived);
    }
    for (const [id, kind, outcome] of [['s1', 'item', 'sent'], ['s2', 'text', 'unknown']] as const) {
      db.run('INSERT INTO connector_channel_sends (id, channel_id, project_id, at, by_name, kind, item_id, size, content_sha256, outcome, error) VALUES (?, ?, ?, ?, ?, ?, ?, 12, ?, ?, NULL)', id, 'c1', 'pa', AT, 'Alix', kind, kind === 'item' ? 'i1' : null, 'a'.repeat(64), outcome);
    }
    const rows = () => [db.all('SELECT * FROM connector_channels ORDER BY id'), db.all('SELECT * FROM connector_channel_sends ORDER BY id')];
    const before = rows();
    migrate(db, modules(), '0.0.0-test', AT);
    expect(rows()).toEqual(before);
    expect(db.all('SELECT * FROM connector_channel_autos')).toEqual([]);
    expect(db.all('PRAGMA foreign_key_check')).toEqual([]);
    expect(() => db.run("UPDATE connector_channel_sends SET error = 'x'")).toThrow(/IMMUTABLE/);
    expect(() => db.run('DELETE FROM connector_channel_sends')).toThrow(/IMMUTABLE/);
    expect(() => db.run("DELETE FROM connector_channels WHERE id = 'c1'")).toThrow();
  } finally {
    db.close();
  }
});
