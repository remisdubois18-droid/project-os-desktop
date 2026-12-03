/**
 * Correctif SD-CONTENUS-EMPREINTE (CH-299) : la décision de lecture d'un contenu par empreinte
 * (`src/backend/modules/sync/content-reading.ts`), sur une base seule et des déclarations `managedFiles` témoins.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { contentReadableByDesignation } from '../../src/backend/modules/sync/content-reading';
import type { BackendModule } from '../../src/backend/modules/types';

const h = (c: string): string => c.repeat(64);
/** Deux tables de portée projet, une de portée espace (sans colonne de projet), une déclarée mais absente de la base. */
const modules: BackendModule[] = [
  { id: 'pieces', migrations: [], replication: { managedFiles: [{ table: 'pieces', pathColumn: 'chemin', sha256Column: 'sha', sizeColumn: 'taille', projectColumn: 'projet' }] } },
  {
    id: 'modeles',
    migrations: [],
    replication: {
      managedFiles: [
        { table: 'modeles', pathColumn: 'chemin', sha256Column: 'sha', sizeColumn: 'taille' },
        { table: 'jamais_creee', pathColumn: 'chemin', sha256Column: 'sha', sizeColumn: 'taille', projectColumn: 'projet' },
      ],
    },
  },
  { id: 'sans-fichier', migrations: [] },
] as unknown as BackendModule[];

let dir: string;
let db: SqliteDb;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'sdce-decision-'));
  db = new SqliteDb(join(dir, 'base.db'));
  db.exec(`CREATE TABLE pieces (id TEXT PRIMARY KEY, sha TEXT, taille INTEGER, chemin TEXT, projet TEXT);
           CREATE TABLE modeles (id TEXT PRIMARY KEY, sha TEXT, taille INTEGER, chemin TEXT);`);
  db.run(`INSERT INTO pieces VALUES ('1', ?, 1, 'a', 'alpha'), ('2', ?, 1, 'b', 'beta'), ('3', ?, 1, 'c', NULL), ('4', ?, 1, 'd', 'alpha'), ('5', ?, 1, 'e', 'beta')`, h('a'), h('b'), h('c'), h('d'), h('d'));
  db.run(`INSERT INTO modeles VALUES ('m', ?, 1, 'm')`, h('e'));
});
afterAll(() => {
  db?.close();
  rmSync(dir, { recursive: true, force: true });
});

const lit = (sha: string, ...projets: string[]): boolean => contentReadableByDesignation(db, modules, sha, (p) => projets.includes(p));

describe('SD-CONTENUS-EMPREINTE : décision de lecture d’un contenu par empreinte', () => {
  it('une ligne d’un projet lu en entier désigne son contenu ; celle d’un projet non lu ne désigne rien', () => {
    expect(lit(h('a'), 'alpha')).toBe(true);
    expect(lit(h('b'), 'alpha')).toBe(false);
    expect(lit(h('b'), 'alpha', 'beta')).toBe(true);
    expect(lit(h('a'))).toBe(false);
  });
  it('un contenu désigné dans deux projets est lisible dès que l’un des deux est lu', () => {
    expect(lit(h('d'), 'beta')).toBe(true);
    expect(lit(h('d'), 'gamma')).toBe(false);
  });
  it('une ligne sans projet d’une table de portée projet ne désigne rien (au plus prudent)', () => {
    expect(lit(h('c'), 'alpha', 'beta')).toBe(false);
  });
  it('une ligne d’une table sans colonne de projet (portée espace) désigne son contenu pour tout compte, même sans projet lu', () => {
    expect(lit(h('e'))).toBe(true);
  });
  it('une empreinte qu’aucune ligne ne désigne, une table déclarée absente : rien, sans erreur', () => {
    expect(lit(h('f'), 'alpha', 'beta')).toBe(false);
  });
});
