/** Effacer un projet ou vider une grosse corbeille (D-1320, D-1322) : le Journal se lit une fois, et aucune liste n'a de taille maximale. */
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Db } from '../../src/backend/db/sqlite';
import { coreItemTrashSource } from '../../src/backend/modules/core/trash-source';
import { eraseCitedEvents, withProtectionsLifted } from '../../src/backend/modules/trash/purge';
import { newId } from '../../src/core/domain/ids';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeAll(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet test', code: 'PT', methodKey: 'builtin.simple' })).id;
});
afterAll(() => env.cleanup());

/** Rien de ce que fait `fn` n'est gardé. */
function essai<T>(fn: (db: Db) => T): T {
  const s = app.requireSession();
  let out: T;
  expect(() =>
    s.db.transaction(() => {
      out = withProtectionsLifted(s.db, () => fn(s.db));
      throw new Error('essai');
    }),
  ).toThrow('essai');
  return out!;
}
const JETON = JSON.stringify({ purged: 'essai' });
const contenus = (db: Db) => db.all('SELECT seq, data, changes FROM events ORDER BY seq');

describe('contenu du Journal qui cite un élément effacé', () => {
  const SCOPE = '(project_id = ? OR project_id IS NULL)';
  /** Recherche d'avant : une lecture de tout le Journal par identifiant. */
  const unParUn = (db: Db, ids: readonly string[]): number => {
    let n = 0;
    for (const id of ids) n += db.run(`UPDATE events SET changes = '[]', data = ? WHERE ${SCOPE} AND (instr(data, ?) > 0 OR instr(changes, ?) > 0) AND (data IS NULL OR data <> ?)`, JETON, projectId, id, id, JETON).changes;
    return n;
  };
  /** 2 600 événements qui citent des identifiants à toute place, accolés, coupés ou en capitales, dans ce projet, un autre, ou aucun. */
  const remplir = (db: Db, ids: readonly string[], autre: string) => {
    const colonnes = db.all<{ name: string }>("SELECT name FROM pragma_table_info('events') WHERE name NOT IN ('seq', 'id', 'project_id', 'data', 'changes')").map((c) => c.name).join(', ');
    const modele = db.get<{ seq: number }>('SELECT max(seq) AS seq FROM events')!.seq;
    let graine = 7;
    const hasard = (n: number) => ((graine = (graine * 1103515245 + 12345) & 0x7fffffff) >> 12) % n;
    const texte = () => {
      const id = () => ids[hasard(ids.length)]!;
      return ['rien à voir', id(), `${newId()}${id()}`, id().slice(0, 30), newId(), id().toUpperCase(), `x-${id()}-y`, `${newId().slice(0, 8)}${id()}`][hasard(8)]!;
    };
    for (let i = 0; i < 2_600; i += 1) {
      db.run(`INSERT INTO events (id, project_id, data, changes, ${colonnes}) SELECT ?, ?, ?, ?, ${colonnes} FROM events WHERE seq = ?`, newId(), [projectId, null, autre][hasard(3)]!, hasard(5) === 0 ? null : JSON.stringify({ summary: texte() }), hasard(2) === 0 ? '[]' : JSON.stringify([texte()]), modele);
    }
  };

  it('le même effacement qu’une recherche par identifiant, en lisant le Journal une seule fois', async () => {
    const autre = (await app.call('projects.create', { name: 'Autre', code: 'AU', methodKey: 'builtin.simple' })).id;
    for (const combien of [2, 5, 300]) {
      const ids = [...Array.from({ length: combien }, () => newId()), 'ancien-identifiant'];
      const attendu = essai((db) => {
        remplir(db, ids, autre);
        const n = unParUn(db, ids);
        return { n, apres: contenus(db).map((r) => [r['data'], r['changes']]) };
      });
      // Les mêmes textes : le tirage repart du même point, seuls les identifiants étrangers changent.
      const obtenu = essai((db) => {
        remplir(db, ids, autre);
        let lectures = 0;
        const plans = new Set<string>();
        const compte: Db = Object.assign(Object.create(db) as Db, {
          all: (sql: string, ...p: unknown[]) => {
            lectures += 1;
            for (const r of db.all<{ detail: string }>(`EXPLAIN QUERY PLAN ${sql}`, ...p)) plans.add(r.detail);
            return db.all(sql, ...p);
          },
          run: (sql: string, ...p: unknown[]) => ((lectures += sql.includes('instr(') ? 1 : 0), db.run(sql, ...p)),
        });
        const n = eraseCitedEvents(compte, JETON, ids, SCOPE, projectId);
        return { n, apres: contenus(db).map((r) => [r['data'], r['changes']]), lectures, plans: [...plans] };
      });
      const efface = (rows: readonly unknown[][]) => rows.map(([data, changes]) => (data === JETON ? changes : null));
      expect(obtenu.n).toBe(attendu.n);
      expect(efface(obtenu.apres)).toEqual(efface(attendu.apres));
      expect(attendu.n).toBeGreaterThan(100);
      expect(obtenu.lectures).toBeLessThan(12);
      // Chaque page reprend après la précédente : ni tri, ni relecture de ce qui reste du Journal.
      expect(obtenu.plans).toEqual(combien === 2 ? [] : ['SEARCH events USING INTEGER PRIMARY KEY (rowid>?)']);
    }
  });
});

describe('listes sans taille maximale', () => {
  const BEAUCOUP = 33_000;
  it('chaque module, puis le noyau, efface les données de 33 000 éléments d’un coup', () => {
    const itemIds = Array.from({ length: BEAUCOUP }, () => newId());
    essai(() => {
      const s = app.requireSession();
      const purgeurs = app.modules.filter((m) => m.purgeItemData);
      expect(purgeurs.length).toBeGreaterThan(20);
      for (const m of purgeurs) expect(() => m.purgeItemData!(s, { projectId, itemIds }), m.id).not.toThrow();
      expect(() => coreItemTrashSource.purge(s, projectId, itemIds)).not.toThrow();
    });
  });

  it('les liens d’un projet se lisent au-delà de 32 766', async () => {
    const items: string[] = [];
    const { id: batch } = await app.call('batch.begin', {});
    for (let i = 0; i < 190; i += 1) {
      const r = await app.invoke('items.create', { projectId, typeKey: 'action', title: `T${i}` }, { batch });
      if (!r.ok) throw new Error(r.error.message);
      items.push((r.data as { id: string }).id);
    }
    await app.invoke('batch.commit', { id: batch }, { batch });
    const { db } = app.requireSession();
    db.transaction(() => {
      let n = 0;
      for (const from of items)
        for (const to of items) {
          if (from === to || n >= BEAUCOUP) continue;
          n += 1;
          db.run('INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)', newId(), projectId, from, to, 'essai.lien', '2026-12-30T00:00:00.000Z', 'x');
        }
    });
    expect(await app.call('links.list', { projectId })).toHaveLength(BEAUCOUP);
  });
});
