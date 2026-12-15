/**
 * Moteur de base stable (D-342, US-014, constat ARCH-02 de l'audit du 2026-12-11) : l'adaptateur `backend/db/sqlite.ts` ne
 * dépend plus de `node:sqlite` (expérimental) ni n'imite ses erreurs. Une erreur du vrai moteur porte le nom de son code
 * de résultat SQLite, et les refus du système qu'elle signale sont reconnus et expliqués.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { sqliteSystemCode } from '../../src/backend/workspace/fs-failure';

let dir: string | null = null;
const tmp = () => (dir = mkdtempSync(join(tmpdir(), 'moteur-')));
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = null;
});

function caught(fn: () => unknown): unknown {
  try {
    fn();
  } catch (e) {
    return e;
  }
  throw new Error('aucune erreur levée');
}

describe('moteur SQLite stable (D-342)', () => {
  it('aucun fichier du logiciel ne charge node:sqlite, sous quelque forme que ce soit', () => {
    // Toute chaîne « node:sqlite » hors commentaire : import, require, createRequire, getBuiltinModule, gabarit.
    const used: string[] = [];
    for (const f of readdirSync('src', { recursive: true, encoding: 'utf8' })) {
      if (!/\.(ts|tsx|mts|cts|js|mjs|cjs)$/.test(f)) continue;
      readFileSync(join('src', f), 'utf8')
        .split('\n')
        .forEach((line, n) => {
          if (/^\s*(\*|\/\/|\/\*)/.test(line)) return;
          if (/['"`]node:sqlite['"`/]/.test(line) || line.includes('ERR_SQLITE_ERROR')) used.push(`${f}:${n + 1}`);
        });
    }
    expect(used).toEqual([]);
  });

  it('base absente ouverte en lecture seule : SQLITE_CANTOPEN, reconnu comme refus du système', () => {
    const e = caught(() => new SqliteDb(join(tmp(), 'absente.sqlite'), { readOnly: true }));
    expect(e).toMatchObject({ name: 'SqliteError', code: 'SQLITE_CANTOPEN' });
    expect(sqliteSystemCode(e)).toBe('SQLITE_CANTOPEN');
  });

  it('contrainte d’unicité : code étendu du moteur, message natif gardé, pas un refus du système', () => {
    const db = new SqliteDb(join(tmp(), 'b.sqlite'));
    try {
      db.exec('CREATE TABLE t (id TEXT PRIMARY KEY)');
      db.run('INSERT INTO t (id) VALUES (?)', 'a');
      const e = caught(() => db.run('INSERT INTO t (id) VALUES (?)', 'a'));
      expect(e).toMatchObject({ name: 'SqliteError', code: 'SQLITE_CONSTRAINT_PRIMARYKEY' });
      expect((e as Error).message).toMatch(/UNIQUE constraint failed/);
      expect(sqliteSystemCode(e)).toBeNull();
    } finally {
      db.close();
    }
  });

  it('base chiffrée ouverte avec une autre clé : SQLITE_NOTADB dès l’ouverture, pas un refus du système', () => {
    const path = join(tmp(), 'c.sqlite');
    const db = new SqliteDb(path, { key: new Uint8Array(32).fill(1) });
    db.exec('CREATE TABLE t (x)');
    db.close();
    const e = caught(() => new SqliteDb(path, { key: new Uint8Array(32).fill(2) }));
    expect(e).toMatchObject({ code: 'SQLITE_NOTADB' });
    expect(sqliteSystemCode(e)).toBeNull();
  });

  it('paramètres numérotés réutilisés et entiers lus en nombres', () => {
    const db = new SqliteDb(join(tmp(), 'd.sqlite'));
    try {
      expect(db.get<{ a: number; b: number }>('SELECT ?1 + ?2 AS a, ?1 * ?2 AS b', 3, 4)).toEqual({ a: 7, b: 12 });
      expect(caught(() => db.get('SELECT 9007199254740993 AS x'))).toMatchObject({ code: 'ERR_OUT_OF_RANGE' });
    } finally {
      db.close();
    }
  });
});
