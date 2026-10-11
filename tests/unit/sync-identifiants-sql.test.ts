/**
 * CH-80 / SEC-01, constat D-1 : les identifiants (tables, colonnes) employés dans le SQL dynamique de la
 * synchronisation sont cités par `quoteIdent` et les étapes `via` d'un chemin de portée sont contrôlées
 * **au moment de l'emploi** — une déclaration hostile (`x" WHERE 1=1;--`) est refusée, jamais exécutée.
 */
import { describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { resolveProjectPath } from '../../src/backend/modules/sync/scopes';

describe('résolution d’un chemin de projet — étapes via contrôlées à l’emploi (D-1)', () => {
  const open = () => {
    const db = new SqliteDb(':memory:');
    db.exec('CREATE TABLE items (id TEXT PRIMARY KEY, project_id TEXT)');
    db.run("INSERT INTO items VALUES ('i1', 'p1')");
    return db;
  };

  it('chemin légitime : la jonction est suivie', () => {
    const db = open();
    try {
      const path = { column: 'owner_id', via: [{ table: 'items', key: 'id', column: 'project_id' }] };
      expect(resolveProjectPath(db, { owner_id: 'i1' }, path)).toBe('p1');
    } finally {
      db.close();
    }
  });

  it('table d’étape hostile : refusée (INTERNAL), aucune exécution', () => {
    const db = open();
    try {
      const hostile = { column: 'owner_id', via: [{ table: 'x" WHERE 1=1;--', key: 'id', column: 'project_id' }] };
      let caught: unknown = null;
      try {
        resolveProjectPath(db, { owner_id: 'i1' }, hostile);
      } catch (e) {
        caught = e;
      }
      expect(PosError.is(caught)).toBe(true);
      expect((caught as PosError).code).toBe('INTERNAL');
    } finally {
      db.close();
    }
  });

  it.each([
    ['clé', { table: 'items', key: 'id = id OR 1=1 --', column: 'project_id' }],
    ['colonne', { table: 'items', key: 'id', column: 'project_id) --' }],
  ])('%s d’étape hostile : refusée', (_what, step) => {
    const db = open();
    try {
      const hostile = { column: 'owner_id', via: [step] };
      expect(() => resolveProjectPath(db, { owner_id: 'i1' }, hostile)).toThrowError(PosError);
    } finally {
      db.close();
    }
  });
});
