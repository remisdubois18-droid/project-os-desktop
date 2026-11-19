/**
 * Extrémités de remplacement des liens (lot L5-1, gel L5-0 REP-20261008-1715 §D1/D3/D8) :
 * - migration `core.0010_link_ends` : `links` reconstruite sans clé étrangère sur `to_id` (`from_id`, `project_id`
 *   et `UNIQUE (from_id, to_id, kind)` conservés, index `links_to` recréé, données reprises) ; `link_ends` créée
 *   (`link_id` → `links` ON DELETE CASCADE, une ligne par lien) ;
 * - lecture : `links.list` sert `toEnd` (charge D8) quand l'objet `to_id` est absent de la copie détenue ; le vrai
 *   objet prime dès qu'il est présent (D4) ;
 * - `links.delete` fonctionne sur un lien posé : CASCADE emporte l'extrémité et `data.toProjectId` reste tracé (D7).
 * La pose elle-même (document de copie `link-end`, état réduit) relève du lot L5-2 — les lignes sont insérées
 * directement ici, comme le fera l'application d'un document (D3).
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { migrate } from '../../src/backend/db/migrations';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { coreMigrations } from '../../src/backend/modules/core/migrations';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let p1: string;
let p2: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  p1 = (await app.call('projects.create', { name: 'Infrastructure', methodKey: 'builtin.simple' })).id;
  p2 = (await app.call('projects.create', { name: 'Messagerie', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

describe('migration core.0010_link_ends', () => {
  /** Base au schéma des migrations 0001-0009 (ancien `links`), puis `core.0010` appliquée dessus. */
  function legacyDb(dir: string): SqliteDb {
    const db = new SqliteDb(join(dir, 'workspace.sqlite'));
    migrate(db, [{ module: 'core', migrations: coreMigrations.slice(0, 9) }], '0.0.0-test', '2026-10-08T00:00:00Z');
    return db;
  }

  it('reconstruit links en conservant les données, sans clé étrangère sur to_id ; crée link_ends en CASCADE', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pos-l5-1-'));
    const db = legacyDb(dir);
    try {
      const at = '2026-10-01T00:00:00Z';
      db.run(
        `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by)
         VALUES ('m', '1', 'published', 'builtin', 'M', '', '{}', 'x', ?, 'u')`,
        at,
      );
      db.run(
        `INSERT INTO projects (id, name, method_key, method_version, status, created_at, created_by, updated_at, updated_by)
         VALUES ('pa', 'A', 'm', '1', 'active', ?, 'u', ?, 'u'), ('pb', 'B', 'm', '1', 'active', ?, 'u', ?, 'u')`,
        at,
        at,
        at,
        at,
      );
      db.run(
        `INSERT INTO items (id, project_id, type_key, ref, seq, title, created_at, created_by, updated_at, updated_by)
         VALUES ('ia', 'pa', 'action', 'A-1', 1, 'Objet A', ?, 'u', ?, 'u'), ('ib', 'pb', 'action', 'B-1', 1, 'Objet B', ?, 'u', ?, 'u')`,
        at,
        at,
        at,
        at,
      );
      db.run(`INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES ('l1', 'pa', 'ia', 'ib', 'depends_on', ?, 'u')`, at);

      migrate(db, [{ module: 'core', migrations: coreMigrations }], '0.0.0-test', '2026-10-08T00:00:00Z');

      // Données conservées à l'identique ; index et UNIQUE reconstruits.
      expect(db.get('SELECT * FROM links WHERE id = ?', 'l1')).toEqual({
        id: 'l1',
        project_id: 'pa',
        from_id: 'ia',
        to_id: 'ib',
        kind: 'depends_on',
        created_at: at,
        created_by: 'u',
        // `core.0018_link_timing` (GANTT-LIENS), appliquée ensuite par la même migration complète : deux colonnes facultatives,
        // nulles pour un lien d'avant (lu « fin → début, 0 jour »), aucune ligne réécrite.
        dep_type: null,
        lag_days: null,
      });
      expect(db.all<{ name: string }>(`PRAGMA index_list('links')`).map((r) => r.name)).toContain('links_to');
      expect(() =>
        db.run(`INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES ('l2', 'pa', 'ia', 'ib', 'depends_on', ?, 'u')`, at),
      ).toThrowError(/UNIQUE/);

      // `to_id` n'a plus de clé étrangère ; `project_id` et `from_id` gardent les leurs.
      const fks = db.all<{ table: string; from: string }>(`PRAGMA foreign_key_list('links')`);
      expect(fks.map((f) => `${f.from}→${f.table}`).sort()).toEqual(['from_id→items', 'project_id→projects']);

      // `link_ends` : une ligne par lien, retirée avec lui.
      expect(db.all<{ name: string }>(`PRAGMA table_info('link_ends')`).map((c) => c.name)).toEqual([
        'link_id',
        'item_id',
        'project_id',
        'ref',
        'title',
        'state_label',
        'category',
        'deleted',
        'computed_at',
      ]);
      const endFk = db.all<{ id: number; seq: number; table: string; from: string; to: string; on_update: string; on_delete: string; match: string }>(
        `PRAGMA foreign_key_list('link_ends')`,
      );
      expect(endFk).toEqual([{ id: 0, seq: 0, table: 'links', from: 'link_id', to: 'id', on_update: 'NO ACTION', on_delete: 'CASCADE', match: 'NONE' }]);
      expect(db.all('PRAGMA foreign_key_check')).toEqual([]);
    } finally {
      db.close();
      rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
    }
  });
});

describe('extrémités de remplacement servies par links.* (L5-1)', () => {
  let aval: { id: string };
  beforeEach(async () => {
    aval = await app.call('items.create', { projectId: p1, typeKey: 'action', title: 'Objet local' });
  });

  /** Pose une ligne `links` dont la cible est hors de la copie, avec son extrémité (insertion directe, §D3). */
  function poseEnd(end?: { deleted?: number }) {
    const db = app.requireSession().db;
    db.run(
      `INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES ('l-posed', ?, ?, 'objet-de-b', 'depends_on', '2026-10-08T00:00:00Z', 'Point')`,
      p1,
      aval.id,
    );
    db.run(
      `INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at)
       VALUES ('l-posed', 'objet-de-b', ?, 'B-12', 'Fournir le réseau', 'En cours', 'active', ?, '2026-10-08T12:00:00Z')`,
      p2,
      end?.deleted ?? 0,
    );
  }

  it('links.list sert la charge D8 quand l’objet cible est absent ; la clé étrangère retirée ne rompt rien', async () => {
    poseEnd();
    const links = await app.call('links.list', { projectId: p1 });
    expect(links).toHaveLength(1);
    expect(links[0]).toMatchObject({ projectId: p1, fromId: aval.id, toId: 'objet-de-b', kind: 'depends_on' });
    expect(links[0]!.toEnd).toEqual({
      itemId: 'objet-de-b',
      projectId: p2,
      ref: 'B-12',
      title: 'Fournir le réseau',
      stateLabel: 'En cours',
      category: 'active',
      deleted: false,
      computedAt: '2026-10-08T12:00:00Z',
    });
    expect(app.requireSession().db.all('PRAGMA foreign_key_check')).toEqual([]);
  });

  it('le vrai objet prime : aucune extrémité servie quand la cible est présente, même si une ligne link_ends existe', async () => {
    const target = await app.call('items.create', { projectId: p2, typeKey: 'action', title: 'Objet B' });
    const autre = await app.call('items.create', { projectId: p2, typeKey: 'action', title: 'Objet aval' });
    const link = await app.call('links.create', { projectId: p2, fromId: autre.id, toId: target.id, kind: 'depends_on' });
    app
      .requireSession()
      .db.run(
        `INSERT INTO link_ends (link_id, item_id, project_id, ref, title, state_label, category, deleted, computed_at)
         VALUES (?, ?, ?, 'X', 'Périmée', null, null, 0, '2026-10-08T12:00:00Z')`,
        link.id,
        target.id,
        p2,
      );
    const listed = await app.call('links.list', { projectId: p2 });
    expect(listed.find((l) => l.id === link.id)?.toEnd).toBeUndefined();
  });

  it('links.delete emporte l’extrémité (CASCADE) et trace encore le projet de la cible (D7)', async () => {
    poseEnd({ deleted: 1 });
    await app.call('links.delete', { id: 'l-posed' });
    const db = app.requireSession().db;
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM links')!.n).toBe(0);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM link_ends')!.n).toBe(0);
    const deleted = (await app.call('history.list', { projectId: p1 })).find((e) => e.entityKind === 'link' && e.action === 'deleted');
    expect(deleted?.data).toEqual({ fromId: aval.id, toId: 'objet-de-b', kind: 'depends_on', toProjectId: p2 });
  });
});
