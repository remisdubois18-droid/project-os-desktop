/**
 * T10 (choix 1) : les tables et colonnes que lit la recherche, dites dans `sources.ts`, existent dans un espace neuf. Si une
 * migration d'un autre chantier (T7a, T8…) change une colonne lue, cet essai casse au lieu de laisser la recherche rendre des
 * résultats faux. Le module n'importe aucun autre module : les requêtes de `SQL` sont préparées sur cet espace.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SEARCH_SOURCES, SQL } from '../../src/backend/modules/search/sources';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

describe('t10 — sources lues', () => {
  it('chaque table et chaque colonne annoncées existent ; chaque requête se prépare', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
    const db = app.requireSession().db;
    for (const source of SEARCH_SOURCES) {
      const columns = db.all<{ name: string }>(`PRAGMA table_info(${source.table})`).map((c) => c.name);
      expect(columns.length, `table ${source.table} (${source.owner}) absente`).toBeGreaterThan(0);
      for (const c of source.columns) expect(columns, `${source.table}.${c} (propriétaire : ${source.owner})`).toContain(c);
    }
    // Chaque requête s'exécute sur l'espace neuf (SQL valide, colonnes connues).
    expect(db.all(SQL.projects)).toEqual([]);
    expect(db.all(SQL.itemsPage, 'x', '', 10)).toEqual([]);
    expect(db.all(SQL.meetingTypes, 'x')).toEqual([]);
    expect(db.all(SQL.archivedCards, 'x')).toEqual([]);
    expect(db.all(SQL.archivedColumnCards, 'x')).toEqual([]);
  });
  it('aucune source n’est une table du module `search` (il n’en a pas) et chaque propriétaire est nommé', () => {
    for (const s of SEARCH_SOURCES) {
      expect(s.owner).not.toBe('search');
      expect(s.owner).toMatch(/^[a-z]+$/);
    }
  });
});
