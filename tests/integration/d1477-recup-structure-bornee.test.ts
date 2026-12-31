/**
 * D-1477 : à la récupération d'un fichier abîmé, la relecture de la structure d'une table ne rejoue qu'une définition par liste de
 * colonnes. Une définition qui ferait calculer la base (une table bâtie à partir d'une requête) n'est pas rejouée : la récupération
 * retombe sur les colonnes de la table neuve et rend la main tout de suite, même si la requête annoncée ne s'arrêterait jamais.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { sourceColumns } from '../../src/backend/modules/backup/salvage/fill';

let open: SqliteDb[] = [];
const fresh = () => {
  const db = new SqliteDb(':memory:');
  open.push(db);
  return db;
};
afterEach(() => {
  for (const db of open) db.close();
  open = [];
});

const target = () => {
  const db = fresh();
  db.exec('CREATE TABLE items (id TEXT, title TEXT)');
  return db;
};

describe('relecture d’une structure reçue', () => {
  it('une liste de colonnes est rejouée : une colonne de plus est reprise', () => {
    const cols = sourceColumns(fresh(), target(), 'items', 'CREATE TABLE items (id TEXT, title TEXT, note TEXT)');
    expect(cols).toEqual(['id', 'title', 'note']);
  });

  it('une table bâtie à partir d’une requête n’est pas rejouée : colonnes de la table neuve, sans attendre', () => {
    // Texte dont la requête, telle qu'annoncée, ne rendrait jamais la main si on la jouait.
    const sansFin = 'CREATE TABLE items AS WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c) SELECT x FROM c';
    const start = Date.now();
    const cols = sourceColumns(fresh(), target(), 'items', sansFin);
    expect(cols).toEqual(['id', 'title']);
    expect(Date.now() - start).toBeLessThan(1000);
  }, 10_000);

  it('même quand la première parenthèse est dans la requête, elle n’est pas rejouée', () => {
    const sansFin = 'CREATE TABLE items AS SELECT x FROM (WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c) SELECT x FROM c)';
    const start = Date.now();
    const cols = sourceColumns(fresh(), target(), 'items', sansFin);
    expect(cols).toEqual(['id', 'title']);
    expect(Date.now() - start).toBeLessThan(1000);
  }, 10_000);

  it('une structure identique à celle de la table neuve garde ses colonnes', () => {
    const cols = sourceColumns(fresh(), target(), 'items', 'CREATE TABLE items (id TEXT, title TEXT)');
    expect(cols).toEqual(['id', 'title']);
  });

  // Une requête ne doit pas pouvoir se faire passer pour une liste de colonnes en cachant une parenthèse avant le « AS ».
  const sansFin = 'AS WITH RECURSIVE c(x) AS (SELECT 1 UNION ALL SELECT x + 1 FROM c) SELECT x FROM c';
  const piege: [string, string][] = [
    ['nom entre guillemets contenant une parenthèse', `CREATE TABLE "x(" ${sansFin}`],
    ['nom entre crochets contenant une parenthèse', `CREATE TABLE [x(] ${sansFin}`],
    ['nom entre accents graves contenant une parenthèse', `CREATE TABLE \`x(\` ${sansFin}`],
    ['commentaire de bloc contenant une parenthèse avant AS', `CREATE TABLE items /* ( */ ${sansFin}`],
    ['commentaire de ligne contenant une parenthèse avant AS', `CREATE TABLE items --(\n ${sansFin}`],
  ];
  for (const [nom, texte] of piege)
    it(`n’est pas rejouée malgré ${nom}`, () => {
      const start = Date.now();
      const cols = sourceColumns(fresh(), target(), 'items', texte);
      expect(cols).toEqual(['id', 'title']);
      expect(Date.now() - start).toBeLessThan(1000);
    }, 10_000);

  it('une liste de colonnes dont le nom est entre guillemets est rejouée', () => {
    const cols = sourceColumns(fresh(), target(), 'items', 'CREATE TABLE "items" (id TEXT, title TEXT, note TEXT)');
    expect(cols).toEqual(['id', 'title', 'note']);
  });
});
