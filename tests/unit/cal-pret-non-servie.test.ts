/**
 * CAL-i, condition I1 (D-177) : les tables « non servies » (`ReplicationDeclaration.unservedTables`). La copie des jours de
 * travail portée par un prêt (`workcal_project_copies`) est reprise par le fichier du projet (F1A, portée projet) mais ne
 * quitte jamais le poste par la synchronisation : le point ne la sert pas (état initial, état réduit, espace rejoint) et le
 * réalignement la reporte depuis l'ancienne copie. Base réelle dans des dossiers d'essai (modèle : `sync-fichiers-objets`,
 * `realign-report`). Un `it` par essai (fiche, « Condition I1 », essais 1 à 6).
 */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { workspacePaths } from '../../src/backend/workspace/layout';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { classifyTables } from '../../src/backend/modules/projectfile/select';
import { readSchema } from '../../src/backend/modules/projectfile/schema-info';
import { replicatedTablesOf } from '../../src/backend/modules/sync/concordance';
import { reportStationData } from '../../src/backend/modules/sync/realign';
import { checkTableScopes } from '../../src/backend/modules/sync/scopes';
import { removeStationData, stationDataOf } from '../../src/backend/modules/sync/station';
import type { BackendModule } from '../../src/backend/modules/types';

const PROJECT_DIRECT = { kind: 'project', project: { column: 'project_id' } } as const;
const COPIES = 'workcal_project_copies';

const roots: string[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
});
function makeDir(schema: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'cal-pret-non-servie-'));
  roots.push(dir);
  mkdirSync(dir, { recursive: true });
  const db = new SqliteDb(workspacePaths(dir).db);
  try {
    db.exec(schema);
  } finally {
    db.close();
  }
  return dir;
}
function withDb<T>(dir: string, fn: (db: SqliteDb) => T): T {
  const db = new SqliteDb(workspacePaths(dir).db);
  try {
    return fn(db);
  } finally {
    db.close();
  }
}
function migrated(): SqliteDb {
  const db = new SqliteDb(':memory:');
  for (const m of BACKEND_MODULES) for (const mig of m.migrations) mig.up(db);
  return db;
}

/** Module témoin : une table propre au poste, une table répliquée, une table non servie (portée projet directe). */
function temoin(extra: Partial<NonNullable<BackendModule['replication']>> = {}): BackendModule {
  return {
    id: 'temoin',
    migrations: [],
    replication: { replicatedTables: ['temoin_cible'], stationTables: ['temoin_poste'], unservedTables: ['temoin_non_servie'], ...extra },
    tableScopes: { temoin_cible: PROJECT_DIRECT, temoin_non_servie: PROJECT_DIRECT },
  };
}
const TEMOIN_SCHEMA = `
  CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT);
  CREATE TABLE temoin_poste (id TEXT PRIMARY KEY, project_id TEXT REFERENCES projects (id));
  CREATE TABLE temoin_cible (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects (id));
  CREATE TABLE temoin_non_servie (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects (id), data TEXT);
`;

describe('CAL-i I1 : tables non servies', () => {
  it('1. La copie est déclarée non servie, à portée projet, hors des trois listes (vrai registre)', () => {
    const mod = BACKEND_MODULES.find((m) => m.id === 'workcal')!;
    // Liste fermée : la seule table non servie du registre.
    const all = BACKEND_MODULES.flatMap((m) => m.replication?.unservedTables ?? []);
    expect(all).toEqual([COPIES]);
    expect([...(mod.replication?.unservedTables ?? [])]).toEqual([COPIES]);
    expect(mod.tableScopes?.[COPIES]).toEqual(PROJECT_DIRECT);
    for (const m of BACKEND_MODULES) {
      expect(m.replication?.stationTables ?? [], m.id).not.toContain(COPIES);
      expect(m.replication?.replicatedTables ?? [], m.id).not.toContain(COPIES);
      expect(m.replication?.reproducedTables ?? [], m.id).not.toContain(COPIES);
    }
    const db = migrated();
    try {
      const columnsOf = (t: string) => {
        const rows = db.all<{ name: string }>('SELECT name FROM pragma_table_info(?)', t);
        return rows.length ? rows.map((r) => r.name) : null;
      };
      expect(checkTableScopes(BACKEND_MODULES, columnsOf).problems).toEqual([]);
    } finally {
      db.close();
    }
    expect(replicatedTablesOf(BACKEND_MODULES)).not.toContain(COPIES);
  });

  it('2. Le fichier du projet la reprend toujours (F1A inchangé)', () => {
    const db = migrated();
    try {
      const { classes } = classifyTables(BACKEND_MODULES, readSchema(db));
      expect(classes.get(COPIES)).toMatchObject({ kind: 'carried', scope: PROJECT_DIRECT, module: 'workcal' });
    } finally {
      db.close();
    }
    // `stationDataOf(...).tables` ne la contient pas ; la liste neuve, à part, la contient.
    const station = stationDataOf(BACKEND_MODULES) as ReturnType<typeof stationDataOf> & { unservedTables?: string[] };
    expect(station.tables).not.toContain(COPIES);
    expect(station.unservedTables).toEqual([COPIES]);
  });

  it('3. Règle du registre : toute table non servie a la portée projet directe sur project_id, une seule clé étrangère (project_id vers projects), ni propre au poste, ni répliquée, ni reproduite', () => {
    const declared = BACKEND_MODULES.flatMap((m) => (m.replication?.unservedTables ?? []).map((table) => ({ module: m, table })));
    expect(declared.length).toBeGreaterThan(0);
    const db = migrated();
    try {
      const owners = new Map<string, string[]>();
      for (const { module, table } of declared) owners.set(table, [...(owners.get(table) ?? []), module.id]);
      for (const { module, table } of declared) {
        expect(module.tableScopes?.[table], table).toEqual(PROJECT_DIRECT);
        expect(owners.get(table), table).toHaveLength(1);
        const fks = db.all<{ table: string; from: string; to: string | null }>(`SELECT "table", "from", "to" FROM pragma_foreign_key_list('${table}')`);
        expect(fks.map((f) => `${f.from}->${f.table}`), table).toEqual(['project_id->projects']);
        for (const m of BACKEND_MODULES) {
          expect(m.replication?.stationTables ?? [], table).not.toContain(table);
          expect(m.replication?.replicatedTables ?? [], table).not.toContain(table);
          expect(m.replication?.reproducedTables ?? [], table).not.toContain(table);
        }
      }
    } finally {
      db.close();
    }
  });

  it('4. Retrait dans une copie de préparation : état initial puis jonction vident la table non servie', async () => {
    for (const context of ['initial-state', 'join'] as const) {
      const dir = makeDir(
        TEMOIN_SCHEMA +
          `INSERT INTO projects (id, name) VALUES ('alpha', 'Alpha');
           INSERT INTO temoin_poste (id, project_id) VALUES ('p1', 'alpha');
           INSERT INTO temoin_cible (id, project_id) VALUES ('c1', 'alpha');
           INSERT INTO temoin_non_servie (id, project_id, data) VALUES ('n1', 'alpha', 'x'), ('n2', 'alpha', 'y');`,
      );
      const removal = await removeStationData(dir, [temoin()], context);
      expect(removal.tables, context).toMatchObject({ temoin_poste: 1, temoin_non_servie: 2 });
      withDb(dir, (db) => {
        expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM temoin_non_servie')!.n, context).toBe(0);
        expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM temoin_poste')!.n, context).toBe(0);
        // La table répliquée et `projects` sont intactes.
        expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM temoin_cible')!.n, context).toBe(1);
        expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM projects')!.n, context).toBe(1);
      });
    }
    // Une table répliquée qui référencerait une ligne non servie refuse le retrait, avec le message existant.
    const dir = makeDir(
      TEMOIN_SCHEMA +
        `CREATE TABLE temoin_lien (id TEXT PRIMARY KEY, non_servie_id TEXT NOT NULL REFERENCES temoin_non_servie (id));
         INSERT INTO projects (id, name) VALUES ('alpha', 'Alpha');
         INSERT INTO temoin_non_servie (id, project_id, data) VALUES ('n1', 'alpha', 'x');
         INSERT INTO temoin_lien (id, non_servie_id) VALUES ('l1', 'n1');`,
    );
    await expect(removeStationData(dir, [temoin({ replicatedTables: ['temoin_cible', 'temoin_lien'] })], 'join')).rejects.toThrow(/Données propres au poste liées à des données de l'espace/);
    withDb(dir, (db) => expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM temoin_non_servie')!.n).toBe(1));
  });

  it('5. Nom mal formé : une table non servie « x y » est refusée', async () => {
    const dir = makeDir(TEMOIN_SCHEMA);
    await expect(removeStationData(dir, [temoin({ unservedTables: ['x y'] })], 'initial-state')).rejects.toMatchObject({ code: 'INTERNAL', message: expect.stringContaining('Table non servie mal nommée') });
  });

  it('6. Report au réalignement, projet perdu compris : la ligne du projet gardé revient, celle du projet perdu est écartée', () => {
    const SCHEMA = `
      CREATE TABLE projects (id TEXT PRIMARY KEY, name TEXT);
      CREATE TABLE events (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, at TEXT, actor_id TEXT, actor_name TEXT, project_id TEXT, entity_kind TEXT NOT NULL, entity_id TEXT NOT NULL, action TEXT NOT NULL, changes TEXT NOT NULL DEFAULT '[]', data TEXT, correlation_id TEXT);
      CREATE TABLE sync_state (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE sync_point (id TEXT PRIMARY KEY, url TEXT, profile TEXT, updated_at TEXT, updated_by TEXT, certificate_sha256 TEXT);
      CREATE TABLE sync_ops (local_seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, method TEXT NOT NULL, params TEXT, created_ids TEXT NOT NULL DEFAULT '[]', base_revs TEXT NOT NULL DEFAULT '{}', account_id TEXT NOT NULL, account_name TEXT NOT NULL, at TEXT NOT NULL, hlc TEXT, node TEXT, state TEXT NOT NULL, reason TEXT, transactions INTEGER NOT NULL DEFAULT 0, error TEXT, point_seq INTEGER, updated_at TEXT NOT NULL);
      CREATE TABLE sync_received (id TEXT PRIMARY KEY, point_seq INTEGER NOT NULL, method TEXT NOT NULL, account_name TEXT NOT NULL, outcome TEXT NOT NULL, error TEXT, received_at TEXT NOT NULL);
      CREATE TABLE sync_received_entities (seq INTEGER PRIMARY KEY AUTOINCREMENT, op_id TEXT NOT NULL, entity_id TEXT NOT NULL, account_id TEXT NOT NULL);
      CREATE TABLE sync_divergences (id INTEGER PRIMARY KEY AUTOINCREMENT, op_id TEXT NOT NULL, entity_id TEXT NOT NULL, local_ref TEXT, point_ref TEXT NOT NULL, detected_at TEXT NOT NULL);
      CREATE TABLE sync_conflicts (id TEXT PRIMARY KEY, op_id TEXT NOT NULL, kind TEXT NOT NULL, message TEXT NOT NULL, entity_kind TEXT NOT NULL, entity_id TEXT NOT NULL, project_id TEXT, fields TEXT NOT NULL, account_id TEXT, detected_at TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'open', resolution TEXT, resolved_by TEXT, resolved_at TEXT);
      CREATE TABLE sync_content_deposits (share_id TEXT PRIMARY KEY, state TEXT, error TEXT, tried_at TEXT);
      CREATE TABLE sync_content_copies (share_id TEXT, account_id TEXT, first_seen_at TEXT, PRIMARY KEY (share_id, account_id));
      CREATE TABLE sync_outbox_attempts (element_id TEXT PRIMARY KEY, method TEXT, tried_at TEXT, outcome TEXT, error TEXT, refused_at TEXT, refusal TEXT);
      CREATE TABLE sync_station_event_ranges (seq INTEGER PRIMARY KEY AUTOINCREMENT, first_seq INTEGER NOT NULL, last_seq INTEGER NOT NULL, count INTEGER NOT NULL CHECK (count >= 1), context TEXT NOT NULL CHECK (context IN ('initial-state', 'join', 'scope', 'realign')), project_id TEXT, removed_at TEXT NOT NULL, CHECK (first_seq <= last_seq));
      CREATE TABLE temoin_cible (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects (id));
      CREATE TABLE temoin_non_servie (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES projects (id), data TEXT);
    `;
    const oldDir = makeDir(SCHEMA);
    const prepDir = makeDir(SCHEMA);
    const dirSql = oldDir.replaceAll('\\', '/');
    withDb(oldDir, (db) =>
      db.exec(`
        INSERT INTO projects (id, name) VALUES ('alpha', 'Alpha'), ('beta', 'Beta');
        INSERT INTO temoin_cible (id, project_id) VALUES ('c-a', 'alpha'), ('c-b', 'beta');
        INSERT INTO temoin_non_servie (id, project_id, data) VALUES ('n-a', 'alpha', 'gardée'), ('n-b', 'beta', 'perdue');
        INSERT INTO sync_state (key, value) VALUES
          ('copy_id', 'copie-1'), ('copy_dir', '${dirSql}'), ('last_seq', '3'),
          ('served_scope', '{"accountId":"acc-1","projects":["alpha","beta"],"reduced":true}'),
          ('needs_realign', '1'),
          ('token_account', '{"id":"acc-1","name":"Noor"}');
        INSERT INTO sync_point (id, url, profile, updated_at, updated_by) VALUES ('p1', 'https://point.local', 'poste', 't', 'n');
      `),
    );
    // Copie servie : Alpha seulement ; la table non servie y est présente et vide (le point n'en a jamais une ligne).
    withDb(prepDir, (db) =>
      db.exec(`
        INSERT INTO projects (id, name) VALUES ('alpha', 'Alpha');
        INSERT INTO temoin_cible (id, project_id) VALUES ('c-a', 'alpha');
      `),
    );
    const report = reportStationData({ oldDirectory: oldDir, prepDirectory: prepDir, modules: [temoin()], accountId: 'acc-1', seq: 7, now: '2026-11-08T12:00:00.000Z' });
    expect(report.removedProjects).toEqual(['beta']);
    expect(report.stationTables.temoin_non_servie).toEqual({ copied: 1, dropped: 1 });
    withDb(prepDir, (db) => {
      expect(db.all<{ id: string; project_id: string; data: string }>('SELECT id, project_id, data FROM temoin_non_servie')).toEqual([{ id: 'n-a', project_id: 'alpha', data: 'gardée' }]);
      expect(db.all('PRAGMA foreign_key_check')).toEqual([]);
    });
  });
});
