/**
 * D1A — migration `core.0012_item_rank` sur une base d'avant (UC-16, UC-42) : colonne `items.rank` additive, remplie dans
 * l'ordre que le Kanban montrait (par projet : numéro de séquence, puis type, puis identifiant, éléments supprimés compris) ;
 * rien d'autre ne change ; l'encodeur de la migration est autonome et identique à `rankFromIndex`.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { coreMigrations, encodeStartRank } from '../../src/backend/modules/core/migrations';
import { rankForNewItem, rankFromIndex } from '../../src/core/domain/rank';

const ID = 'core.0012_item_rank';
const dirs: string[] = [];
// Bases fermées avant le retrait de leur dossier : sous Windows, un fichier SQLite ouvert ne se retire pas (EPERM).
const bases: SqliteDb[] = [];
afterEach(() => {
  for (const b of bases.splice(0)) b.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function upTo(stop: string | null): SqliteDb {
  const dir = mkdtempSync(join(tmpdir(), 'd1a-0012-'));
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

const project = (db: SqliteDb, id: string) =>
  db.run(
    `INSERT INTO projects (id, name, method_key, method_version, status, created_at, created_by, updated_at, updated_by) VALUES (?, ?, 'builtin.simple', '1.3.0', 'active', '2026-10-01', 'Camille', '2026-10-01', 'Camille')`,
    id,
    id,
  );
let n = 0;
const item = (db: SqliteDb, projectId: string, typeKey: string, seq: number, id: string, extra: { state?: string; deleted?: string } = {}) =>
  db.run(
    `INSERT INTO items (id, project_id, type_key, ref, seq, title, state, created_at, created_by, updated_at, updated_by, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, '2026-10-01', 'Camille', '2026-10-02', 'Léa', ?)`,
    id,
    projectId,
    typeKey,
    `${typeKey}-${seq}-${++n}`,
    seq,
    `Carte ${id}`,
    extra.state ?? 'a_faire',
    extra.deleted ?? null,
  );

describe('D1A : migration core.0012_item_rank', () => {
  it('existe, après core.0011, et ajoute la colonne facultative `rank`', () => {
    const ids = coreMigrations.map((m) => m.id);
    expect(ids.indexOf(ID)).toBe(ids.indexOf('core.0011_method_derivation') + 1);
    const db = upTo(ID);
    migration().up(db);
    const cols = db.all<{ name: string; notnull: number; dflt_value: string | null }>(`PRAGMA table_info(items)`);
    const rank = cols.find((c) => c.name === 'rank')!;
    expect(rank).toBeTruthy();
    expect(rank.notnull).toBe(1);
    expect(rank.dflt_value).toBe("''");
  });

  it('remplit dans l’ordre d’avant, projet par projet, sans rien changer d’autre', () => {
    const db = upTo(ID);
    for (const p of ['p1', 'p2', 'p3']) project(db, p);
    // p1 : deux types dont des numéros égaux, un élément supprimé, des états variés, identifiants dans le désordre
    item(db, 'p1', 'tache', 2, 'z2', { state: 'en_cours' });
    item(db, 'p1', 'tache', 1, 'm1', { state: 'fait' });
    item(db, 'p1', 'risque', 1, 'a1');
    item(db, 'p1', 'tache', 3, 'c3', { state: 'annule', deleted: '2026-10-05' });
    item(db, 'p1', 'tache', 4, 'b4');
    item(db, 'p1', 'risque', 2, 'y2', { state: 'en_cours' });
    item(db, 'p2', 'tache', 1, 'q1');
    item(db, 'p2', 'tache', 2, 'q2');
    item(db, 'p3', 'tache', 5, 'r5');
    const before = db.all<Record<string, unknown>>(`SELECT * FROM items ORDER BY id`);

    migration().up(db);

    const after = db.all<Record<string, unknown>>(`SELECT * FROM items ORDER BY id`);
    expect(after).toHaveLength(before.length);
    for (let i = 0; i < before.length; i++) {
      const { rank: _r, ...rest } = after[i]!;
      expect(rest).toEqual(before[i]);
    }
    for (const [p, expected] of [
      ['p1', ['a1', 'm1', 'y2', 'z2', 'c3', 'b4']], // n° 1 : « risque » avant « tache » ; puis 2, 3 (supprimé compris), 4
      ['p2', ['q1', 'q2']],
      ['p3', ['r5']],
    ] as const) {
      const byRank = db.all<{ id: string; rank: string }>(`SELECT id, rank FROM items WHERE project_id = ? ORDER BY rank COLLATE BINARY`, p);
      expect(byRank.map((r) => r.id)).toEqual(expected);
      expect(new Set(byRank.map((r) => r.rank)).size).toBe(byRank.length); // rangs distincts dans un projet
      expect(byRank.every((r) => /^[0-9A-Za-z]{8}$/.test(r.rank))).toBe(true);
    }
  });

  it('un élément créé ensuite se range après tous les autres', () => {
    const db = upTo(ID);
    project(db, 'p1');
    for (let i = 1; i <= 70; i++) item(db, 'p1', 'tache', i, `e${i}`);
    migration().up(db);
    const newest = rankForNewItem(1_790_000_000_000, 71);
    const max = db.get<{ m: string }>(`SELECT MAX(rank) AS m FROM items`)!.m;
    expect(newest > max).toBe(true);
  });

  it('espace vide : rien à remplir, la colonne existe', () => {
    const db = upTo(ID);
    migration().up(db);
    expect(db.all(`SELECT * FROM items`)).toEqual([]);
    expect(db.all<{ name: string }>(`PRAGMA table_info(items)`).some((c) => c.name === 'rank')).toBe(true);
  });

  it('l’encodeur de la migration est autonome et identique à `rankFromIndex` (1 à 10 000)', () => {
    for (let i = 1; i <= 10_000; i++) expect(encodeStartRank(i)).toBe(rankFromIndex(i));
  });

  it('rejouée sur une base déjà migrée : refusée par le moteur de migrations (colonne déjà là)', () => {
    const db = upTo(ID);
    migration().up(db);
    expect(() => migration().up(db)).toThrow();
  });
});
