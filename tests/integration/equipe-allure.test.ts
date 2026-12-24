/** Un échange ne relit pas tout l'historique (D-532) : les recherches faites à chaque passage rendent la même chose qu'une relecture entière, sans la faire. */
import { afterEach, beforeEach, expect, it } from 'vitest';
import { Chain } from '../../src/backend/modules/team/changes/chain';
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

it('cent vingt mille lots : quelques millisecondes', { timeout: 60_000 }, () => {
  db.transaction(() => remplir(p, 10_000));
  const depart = performance.now();
  for (let i = 0; i < 20; i++) {
    chain.heads(p);
    chain.keys(p);
  }
  // Une seule relecture entière en prend déjà davantage.
  expect((performance.now() - depart) / 20).toBeLessThan(20);
});
