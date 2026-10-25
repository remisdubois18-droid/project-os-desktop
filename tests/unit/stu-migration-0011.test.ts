/**
 * stu-T4 — Migration `core.0011_method_derivation` sur une base d'avant (réservée par la coordination, STU-18) : rattrapage de
 * la filiation depuis `draft_created.data.from` (copie d'une autre clé seulement ; nouvelle version de la même clé ignorée ;
 * clé contenant « _ » sans confusion avec un joker ; clé réutilisée : dernière création), les nouvelles versions de la clé (une
 * version importée n'hérite pas) ; migrations existantes remplies dans la
 * méthode du projet ; filiation immuable sur une version publiée.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { coreMigrations } from '../../src/backend/modules/core/migrations';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function before0011(): SqliteDb {
  const dir = mkdtempSync(join(tmpdir(), 'stu-0011-'));
  dirs.push(dir);
  const db = new SqliteDb(join(dir, 'base.db'));
  for (const m of coreMigrations) {
    if (m.id === 'core.0011_method_derivation') break;
    m.up(db);
  }
  return db;
}

const insertMethod = (db: SqliteDb, key: string, version: string, status: string) =>
  db.run(
    `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by) VALUES (?, ?, ?, 'user', ?, '', '{}', 'x', '2026-10-01', 'Camille')`,
    key,
    version,
    status,
    key,
  );
let seq = 0;
const created = (db: SqliteDb, key: string, version: string, from: { key: string; version: string } | null) =>
  db.run(
    `INSERT INTO events (id, at, entity_kind, entity_id, action, data) VALUES (?, '2026-10-01', 'method', ?, 'draft_created', ?)`,
    `ev${++seq}`,
    `${key}@${version}`,
    JSON.stringify({ from }),
  );

describe('stu-T4 : migration core.0011_method_derivation', () => {
  it('rattrape la filiation des copies, pour toutes les versions de la clé ; jamais devinée', () => {
    const db = before0011();
    insertMethod(db, 'user.structure', '1.0.0', 'published');
    created(db, 'user.structure', '1.0.0', { key: 'builtin.simple', version: '1.3.0' });
    insertMethod(db, 'user.structure', '1.1.0', 'draft');
    created(db, 'user.structure', '1.1.0', { key: 'user.structure', version: '1.0.0' }); // nouvelle version : pas une copie
    insertMethod(db, 'user_structure', '1.0.0', 'published'); // « _ » : joker de LIKE, ne doit pas capter user.structure
    created(db, 'user_structure', '1.0.0', null);
    insertMethod(db, 'user.vierge', '1.0.0', 'published');
    created(db, 'user.vierge', '1.0.0', null);
    insertMethod(db, 'user.sans_journal', '1.0.0', 'published'); // journal tronqué : rien
    // Clé réutilisée : un brouillon copié de la Méthode simple, supprimé, puis la clé recréée par copie de la méthode par phases.
    created(db, 'user.reprise', '1.0.0', { key: 'builtin.simple', version: '1.3.0' });
    insertMethod(db, 'user.reprise', '1.0.0', 'published');
    created(db, 'user.reprise', '1.0.0', { key: 'builtin.phases', version: '1.0.0' });
    // Version importée sous la clé d'une copie : aucune création au journal, elle n'hérite pas.
    insertMethod(db, 'user.structure', '2.0.0', 'published');

    coreMigrations.find((m) => m.id === 'core.0011_method_derivation')!.up(db);
    const derived = Object.fromEntries(db.all<{ k: string; d: string | null }>(`SELECT method_key || '@' || version AS k, derived_from_key AS d FROM method_versions`).map((r) => [r.k, r.d]));
    expect(derived).toEqual({
      'user.structure@1.0.0': 'builtin.simple',
      'user.structure@1.1.0': 'builtin.simple',
      'user_structure@1.0.0': null,
      'user.vierge@1.0.0': null,
      'user.sans_journal@1.0.0': null,
      'user.reprise@1.0.0': 'builtin.phases',
      'user.structure@2.0.0': null,
    });
    // Filiation immuable sur une version publiée ; modifiable sur un brouillon.
    expect(() => db.run(`UPDATE method_versions SET derived_from_key = 'autre' WHERE method_key = 'user.structure' AND version = '1.0.0'`)).toThrow(/IMMUTABLE/);
    db.run(`UPDATE method_versions SET derived_from_key = 'autre' WHERE method_key = 'user.structure' AND version = '1.1.0'`);
    db.close();
  });

  it('migrations existantes : from_key et to_key remplis avec la méthode du projet', () => {
    const db = before0011();
    insertMethod(db, 'builtin.simple', '1.3.0', 'published');
    db.run(`INSERT INTO projects (id, name, method_key, method_version, status, fields, created_at, created_by, updated_at, updated_by, rev) VALUES ('p1', 'Travaux', 'builtin.simple', '1.3.0', 'active', '{}', '', '', '', '', 1)`);
    db.run(`INSERT INTO project_migrations (id, project_id, from_version, to_version, at, by, snapshot, event_seq) VALUES ('m1', 'p1', '1.2.0', '1.3.0', '', '', '{}', 1)`);
    coreMigrations.find((m) => m.id === 'core.0011_method_derivation')!.up(db);
    expect(db.get(`SELECT from_key, to_key FROM project_migrations WHERE id = 'm1'`)).toEqual({ from_key: 'builtin.simple', to_key: 'builtin.simple' });
    db.close();
  });
});
