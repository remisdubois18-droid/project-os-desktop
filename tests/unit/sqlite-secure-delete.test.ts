/** Effacement sécurisé de la base de l'espace (R-31 ; revue de la mission 2 de M, M2-M-1). */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';

const roots: string[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
});

describe('effacement sécurisé', () => {
  it('un texte supprimé ou remplacé ne reste pas lisible dans le fichier de la base', () => {
    const root = mkdtempSync(join(tmpdir(), 'pos-secure-'));
    roots.push(root);
    const path = join(root, 'workspace.sqlite');
    const db = new SqliteDb(path);
    expect(db.get<{ secure_delete: number }>('PRAGMA secure_delete')?.secure_delete).toBe(1);
    db.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, text TEXT)');
    const effaced = 'Alice enverra le compte rendu confidentiel avant le 5 octobre';
    const replaced = 'Bob relira la transcription confidentielle du comité';
    db.run('INSERT INTO t (id, text) VALUES (1, ?)', effaced.repeat(50));
    db.run('INSERT INTO t (id, text) VALUES (2, ?)', replaced.repeat(50));
    db.run('INSERT INTO t (id, text) VALUES (3, ?)', 'à garder');
    db.run('DELETE FROM t WHERE id = 1');
    db.run("UPDATE t SET text = '' WHERE id = 2");
    db.close();
    const bytes = readFileSync(path).toString('utf8');
    expect(bytes).not.toContain('Alice enverra');
    expect(bytes).not.toContain('Bob relira');
    expect(bytes).toContain('à garder');
  });
});
