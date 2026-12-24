/** Un échange ne relit pas tout l'historique (D-532) : les recherches faites à chaque passage rendent la même chose qu'une relecture entière, sans la faire. */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { Chain } from '../../src/backend/modules/team/changes/chain';
import { TeamBook } from '../../src/backend/modules/team/changes/book';
import { newId } from '../../src/core/domain/ids';
import type { Db } from '../../src/backend/db/sqlite';
import { fermerPostes, postes } from '../helpers/postes';

let db: Db;
let chain: Chain;
const [p, q] = [`project.${newId()}.${newId()}`, `project.${newId()}.${newId()}`];
beforeEach(async () => {
  const [a] = await postes('Ana');
  db = a!.s.db;
  chain = new Chain(db);
});
afterEach(fermerPostes);

const appareils = Array.from({ length: 12 }, () => newId());
const cles = Array.from({ length: 4 }, () => newId());
function remplir(scope: string, parAppareil: number): void {
  for (const [i, d] of appareils.entries()) {
    db.run(
      `WITH RECURSIVE n (x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM n WHERE x < ?3)
       INSERT INTO team_links (scope, device_id, seq, sha256, seal, envelope) SELECT ?1, ?2, x, printf('%s-%d', ?2, x), json_object('header', json_object('keyId', ?4)), NULL FROM n`,
      scope,
      d,
      parAppareil + i,
      cles[i % 3]!,
    );
  }
}

it('derniers lots et clés d’une portée : comme en relisant tout, portée par portée', () => {
  remplir(p, 40);
  db.run("INSERT INTO team_links (scope, device_id, seq, sha256, seal) VALUES (?, ?, 7, 'autre', json_object('header', json_object('keyId', ?)))", q, appareils[0]!, cles[3]!);
  const entier = Object.fromEntries(db.all<{ d: string; seq: number; sha256: string }>('SELECT device_id AS d, max(seq) AS seq, sha256 FROM team_links WHERE scope = ? GROUP BY device_id', p).map(({ d, ...h }) => [d, h]));
  expect(Object.keys(entier)).toHaveLength(12);
  expect(chain.heads(p)).toEqual(entier);
  expect(chain.keys(p)).toEqual(cles.slice(0, 3).sort());
  expect(chain.heads(q)).toEqual({ [appareils[0]!]: { seq: 7, sha256: 'autre' } });
  expect(chain.keys(q)).toEqual([cles[3]]);
  expect(chain.heads(`project.${newId()}.${newId()}`)).toEqual({});
  expect(chain.keys(`project.${newId()}.${newId()}`)).toEqual([]);
});

/** Les recherches d'avant, telles qu'elles étaient écrites : elles relisaient tout. */
const avant = {
  own: 'SELECT scope, max(seq) AS made FROM team_ops WHERE device_id = ? GROUP BY scope',
  unsent: `SELECT o.scope, count(*) AS n FROM team_ops o JOIN team_scopes s ON s.scope = o.scope LEFT JOIN team_sent d ON d.scope = o.scope
     WHERE o.device_id = ? AND o.seq > coalesce(d.seq, 0) AND (s.closed_at IS NULL OR o.sha256 IS NOT NULL) GROUP BY o.scope`,
};

it('bases tirées au hasard : ce qui est écrit ici et ce qui reste à envoyer, comme en relisant tout', () => {
  let etat = 7;
  const tire = (n: number): number => (etat = (etat * 48271) % 2147483647) % n;
  const [moi, autre] = [newId(), newId()];
  // Le journal, sans clés ni membres : tout projet se lit, ou s'est fermé.
  const livre = Object.assign(Object.create(TeamBook.prototype) as { own(): Record<string, { made: number }>; unsent(): number }, {
    s: { db }, foreign: new Map(), erased: new Set(), members: { membership: { state: () => null, self: () => ({ device_id: moi }) } }, deviceId: () => moi, isRenewing: () => false, roleIn: () => 'read', ownDigest: () => null,
  });
  const seen = db.run("INSERT INTO team_seens (seen) VALUES ('{}')").lastInsertRowid;
  const lot = (scope: string, de: string, seq: number, ferme: boolean): unknown =>
    db.run(
      `INSERT INTO team_ops (scope, device_id, seq, op_id, gesture_id, member_id, method, at, schema, part_n, part_of, stamp, seen_id, team_seen_id, files, acts, sha256, state)
       VALUES (?, ?, ?, ?, 'g', 'm', 'x', '2026-12-24', '', 1, 1, '', ?, ?, '[]', '[]', ?, 'accepted')`,
      scope, de, seq, newId(), seen, seen, ferme ? newId() : null,
    );
  for (let tour = 0; tour < 60; tour++) {
    db.transaction(() => {
      for (const t of ['team_rows', 'team_ops', 'team_sent', 'team_scopes']) db.run(`DELETE FROM ${t}`);
      for (let i = 0; i < 1 + tire(5); i++) {
        const scope = `project.${newId()}.${newId()}`;
        db.run("INSERT INTO team_scopes (scope, descriptor, since, closed_at) VALUES (?, '{}', '', ?)", scope, tire(3) === 0 ? '2026-12-24' : null);
        if (tire(3) > 0) db.run('INSERT INTO team_sent (scope, seq) VALUES (?, ?)', scope, tire(12));
        for (const d of [moi, autre]) for (let n = 1, fin = tire(15); n <= fin; n++) lot(scope, d, n, tire(4) > 0);
      }
    });
    expect(Object.fromEntries(Object.entries(livre.own()).map(([k, v]) => [k, v.made]))).toEqual(Object.fromEntries(db.all<{ scope: string; made: number }>(avant.own, moi).map((r) => [r.scope, r.made])));
    expect(livre.unsent()).toBe(db.all<{ n: number }>(avant.unsent, moi).reduce((n, r) => n + r.n, 0));
  }
});

it('cent vingt mille lots : quelques millisecondes', { timeout: 60_000 }, () => {
  db.transaction(() => remplir(p, 10_000));
  const depart = performance.now();
  for (let i = 0; i < 20; i++) {
    chain.heads(p);
    chain.keys(p);
    // Lots encore fermés, cherchés plusieurs fois par passage : dans leur propre index.
    expect([...chain.closedKeys(p), ...chain.closedWith(p, cles[0]!), ...chain.closedDevices(p)]).toEqual([]);
  }
  // Une seule relecture entière en prend déjà davantage.
  expect((performance.now() - depart) / 20).toBeLessThan(20);
});
