/**
 * Écart EC-26 : la migration `finance.0002_capacity_unit` reprend, pour les capacités existantes, l'unité et la période
 * de la configuration de charge de la méthode du projet ; sans configuration, elles restent inconnues (appliquées
 * telles quelles). Exécutée sur une base au schéma de `finance.0001` (base SQLite réelle, fichier temporaire).
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { financeMigrations } from '../../src/backend/modules/finance/migrations';

let dir: string | null = null;
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = null;
});

describe('migration finance.0002 (EC-26)', () => {
  it('reprend l’unité et la période de la méthode de chaque projet ; inconnues sans configuration de charge', () => {
    dir = mkdtempSync(join(tmpdir(), 'pos-finance-0002-'));
    const db = new SqliteDb(join(dir, 'ws.sqlite'));
    try {
      // Tables minimales du noyau, puis schéma du module tel que livré par finance.0001.
      db.exec(`
        CREATE TABLE method_versions (method_key TEXT NOT NULL, version TEXT NOT NULL, definition TEXT NOT NULL, PRIMARY KEY (method_key, version));
        CREATE TABLE projects (id TEXT PRIMARY KEY, method_key TEXT NOT NULL, method_version TEXT NOT NULL);
      `);
      financeMigrations.find((m) => m.id === 'finance.0001_capacities')!.up(db);
      const withWorkload = { modules: { finance: { workload: { types: [], unit: 'j', period: 'week' } } } };
      db.run('INSERT INTO method_versions VALUES (?, ?, ?)', 'm.charge', '1.0.0', JSON.stringify(withWorkload));
      db.run('INSERT INTO method_versions VALUES (?, ?, ?)', 'm.sans', '1.0.0', JSON.stringify({ modules: {} }));
      db.run('INSERT INTO projects VALUES (?, ?, ?)', 'p1', 'm.charge', '1.0.0');
      db.run('INSERT INTO projects VALUES (?, ?, ?)', 'p2', 'm.sans', '1.0.0');
      for (const [project, resource, capacity] of [['p1', 'Alice', 5], ['p1', 'Bruno', 3], ['p2', 'Carole', 4]] as const) {
        db.run('INSERT INTO finance_capacities (project_id, resource, capacity, updated_at, updated_by) VALUES (?, ?, ?, ?, ?)', project, resource, capacity, '2026-09-27T00:00:00Z', 'Test');
      }

      financeMigrations.find((m) => m.id === 'finance.0002_capacity_unit')!.up(db);
      expect(db.all('SELECT project_id, resource, capacity, unit, period FROM finance_capacities ORDER BY resource')).toEqual([
        { project_id: 'p1', resource: 'Alice', capacity: 5, unit: 'j', period: 'week' },
        { project_id: 'p1', resource: 'Bruno', capacity: 3, unit: 'j', period: 'week' },
        { project_id: 'p2', resource: 'Carole', capacity: 4, unit: null, period: null },
      ]);
      // Une période inconnue est refusée par le schéma.
      expect(() => db.run("UPDATE finance_capacities SET period = 'day' WHERE resource = 'Alice'")).toThrow();
      // D-328 (audit US-012) : la capacité par projet est retirée, la capacité unique est sur la fiche de la personne.
      financeMigrations.find((m) => m.id === 'finance.0003_drop_capacities')!.up(db);
      expect(db.all("SELECT name FROM sqlite_master WHERE name = 'finance_capacities'")).toEqual([]);
    } finally {
      db.close();
    }
  });
});
