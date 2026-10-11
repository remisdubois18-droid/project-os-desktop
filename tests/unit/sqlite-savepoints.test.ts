/**
 * CH-80 / SEC-01, constat D-10 : un appel imbriqué à `Db.transaction()` ouvre un SAVEPOINT, jamais un
 * passage à vide. Un échec de la transaction intérieure, rattrapé par l'extérieure, n'annule que les
 * écritures intérieures ; les écritures extérieures sont validées. `quoteIdent` : identifiant délimité
 * par des guillemets doublés (constat D-1).
 */
import { describe, expect, it } from 'vitest';
import { SqliteDb, quoteIdent } from '../../src/backend/db/sqlite';

const open = () => {
  const db = new SqliteDb(':memory:');
  db.exec('CREATE TABLE t (id TEXT PRIMARY KEY)');
  return db;
};

describe('transactions imbriquées — savepoints (D-10)', () => {
  it('échec intérieur rattrapé par l’extérieure : seules les écritures intérieures sont annulées', () => {
    const db = open();
    try {
      db.transaction(() => {
        db.run('INSERT INTO t VALUES (?)', 'exterieure');
        try {
          db.transaction(() => {
            db.run('INSERT INTO t VALUES (?)', 'interieure');
            throw new Error('panne intérieure');
          });
        } catch {
          /* rattrapée : la transaction extérieure continue */
        }
        db.run('INSERT INTO t VALUES (?)', 'exterieure-2');
      });
      expect(db.all<{ id: string }>('SELECT id FROM t ORDER BY id').map((r) => r.id)).toEqual(['exterieure', 'exterieure-2']);
    } finally {
      db.close();
    }
  });

  it('échec intérieur non rattrapé : toute la transaction est annulée', () => {
    const db = open();
    try {
      expect(() =>
        db.transaction(() => {
          db.run('INSERT INTO t VALUES (?)', 'exterieure');
          db.transaction(() => {
            db.run('INSERT INTO t VALUES (?)', 'interieure');
            throw new Error('panne intérieure');
          });
        }),
      ).toThrow('panne intérieure');
      expect(db.all('SELECT id FROM t')).toEqual([]);
    } finally {
      db.close();
    }
  });

  it('succès intérieur puis échec extérieur : tout est annulé', () => {
    const db = open();
    try {
      expect(() =>
        db.transaction(() => {
          db.transaction(() => db.run('INSERT INTO t VALUES (?)', 'interieure'));
          throw new Error('panne extérieure');
        }),
      ).toThrow('panne extérieure');
      expect(db.all('SELECT id FROM t')).toEqual([]);
    } finally {
      db.close();
    }
  });

  it('trois niveaux : seul le savepoint le plus profond est annulé', () => {
    const db = open();
    try {
      db.transaction(() => {
        db.run('INSERT INTO t VALUES (?)', 'n0');
        db.transaction(() => {
          db.run('INSERT INTO t VALUES (?)', 'n1');
          try {
            db.transaction(() => {
              db.run('INSERT INTO t VALUES (?)', 'n2');
              throw new Error('panne n2');
            });
          } catch {
            /* rattrapée */
          }
          db.run('INSERT INTO t VALUES (?)', 'n1b');
        });
      });
      expect(db.all<{ id: string }>('SELECT id FROM t ORDER BY id').map((r) => r.id)).toEqual(['n0', 'n1', 'n1b']);
    } finally {
      db.close();
    }
  });

  it('la base reste utilisable après une annulation intérieure', () => {
    const db = open();
    try {
      db.transaction(() => {
        try {
          db.transaction(() => {
            throw new Error('x');
          });
        } catch {
          /* rattrapée */
        }
      });
      expect(db.inTransaction).toBe(false);
      db.run('INSERT INTO t VALUES (?)', 'apres');
      expect(db.all('SELECT id FROM t').length).toBe(1);
    } finally {
      db.close();
    }
  });
});

describe('quoteIdent (D-1)', () => {
  it('encadre l’identifiant et double les guillemets qu’il contient', () => {
    expect(quoteIdent('items')).toBe('"items"');
    expect(quoteIdent('x" WHERE 1=1;--')).toBe('"x"" WHERE 1=1;--"');
    expect(quoteIdent('a;b')).toBe('"a;b"');
  });
});
