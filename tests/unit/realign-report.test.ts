/**
 * Report des données propres au poste dans la copie préparée du réalignement (R-48, lot L2-c ;
 * `reportStationData`, `src/backend/modules/sync/realign.ts`) — essais unitaires sur dossiers de base
 * façonnés (jamais ouverts comme espaces), sans réseau ni session :
 * - heureux : journal recopié avec nouveaux `local_seq` dans l'ordre ; écriture en attente dont tous les
 *   objets sont d'une portée servie par le point et désormais absente → `local` / « hors de votre portée » ;
 *   les autres en attente gardées ; `last_seq` := n ; `served_scope` réécrite ; `needs_realign` retiré ;
 *   `copy_id`/`copy_dir` conservés ; signal `scope_changed` clos ; tables propres filtrées par projet ;
 *   dépendantes orphelines retirées (clé étrangère) ; historique propre ajouté en fin avec plage `realign`
 *   (reconstruction `sync.0013` d'une table de plages ancienne) ; conflits du projet perdu retirés ; dossier
 *   de fichiers propres du projet perdu écarté ; contenu désigné porté ; trace `sync.realigned` ; clés
 *   étrangères contrôlées ;
 * - refus : ligne hors portée dans la copie servie (audit `rowVerdict`) ; clé étrangère rompue hors des
 *   données propres au poste ; table requise absente — la copie précédente n'est jamais échangée.
 */
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { workspacePaths } from '../../src/backend/workspace/layout';
import { reportStationData } from '../../src/backend/modules/sync/realign';
import { retiredStationEventRanges } from '../../src/backend/modules/sync/station';
import type { BackendModule } from '../../src/backend/modules/types';

const roots: string[] = [];
afterEach(() => {
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
});
const tmp = () => {
  const r = mkdtempSync(join(tmpdir(), 'realign-report-'));
  roots.push(r);
  return r;
};

/** Module témoin des déclarations propres au poste (même forme que l'essai d'intégration ; partages L2-f inclus). */
function temoin(): BackendModule {
  return {
    id: 'temoin',
    migrations: [],
    replication: {
      replicatedTables: ['temoin_cibles', 'temoin_joint', 'temoin_fichiers', 'temoin_shares'],
      stationTables: ['temoin_poste', 'temoin_station_fichiers', 'temoin_contenus', 'temoin_file'],
      stationFileDirs: ['temoin-station'],
      stationEventKinds: ['temoin_evenement'],
      managedFiles: [{ table: 'temoin_fichiers', pathColumn: 'path', sha256Column: 'sha256', sizeColumn: 'size', projectColumn: 'project_id' }],
      sharedContent: {
        sharesTable: 'temoin_shares',
        methods: { publish: ['tem.sharePublish'], stop: ['tem.shareStop'], purge: ['tem.sharePurge'] },
        contentTable: 'temoin_contenus',
        outboxTable: 'temoin_file',
        outboxMethods: ['tem.conserve'],
      },
    },
    tableScopes: {
      temoin_cibles: { kind: 'project', project: { column: 'project_id' } },
      temoin_joint: { kind: 'project', project: { column: 'cible_id', via: [{ table: 'temoin_cibles', key: 'id', column: 'project_id' }] } },
      temoin_fichiers: { kind: 'project', project: { column: 'project_id' } },
      temoin_shares: { kind: 'project', project: { column: 'project_id' } },
    },
  };
}

/**
 * Schéma minimal des tables lues par le report — dont `sync_station_event_ranges` à la forme d'avant
 * `sync.0013` (contexte `realign` non admis : la reconstruction est vérifiée par l'essai heureux).
 */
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
  CREATE TABLE sync_station_event_ranges (seq INTEGER PRIMARY KEY AUTOINCREMENT, first_seq INTEGER NOT NULL, last_seq INTEGER NOT NULL, count INTEGER NOT NULL CHECK (count >= 1), context TEXT NOT NULL CHECK (context IN ('initial-state', 'join', 'scope')), project_id TEXT, removed_at TEXT NOT NULL, CHECK (first_seq <= last_seq));
  CREATE TABLE temoin_cibles (id TEXT PRIMARY KEY, project_id TEXT);
  CREATE TABLE temoin_joint (id TEXT PRIMARY KEY, cible_id TEXT NOT NULL REFERENCES temoin_cibles(id));
  CREATE TABLE temoin_fichiers (id TEXT PRIMARY KEY, project_id TEXT, path TEXT NOT NULL, sha256 TEXT NOT NULL, size INTEGER NOT NULL);
  CREATE TABLE temoin_poste (id TEXT PRIMARY KEY, project_id TEXT, data TEXT);
  CREATE TABLE temoin_station_fichiers (id TEXT PRIMARY KEY, project_id TEXT, file_path TEXT NOT NULL, poste_id TEXT REFERENCES temoin_poste(id));
  CREATE TABLE temoin_shares (id TEXT PRIMARY KEY, project_id TEXT, kind TEXT, author_account_id TEXT, sha256 TEXT, size INTEGER, state TEXT, state_at TEXT, state_by_account_id TEXT, retention_due_at TEXT, retention_auto INTEGER);
  CREATE TABLE temoin_contenus (share_id TEXT NOT NULL, direction TEXT NOT NULL, account_id TEXT NOT NULL, project_id TEXT, kind TEXT, sha256 TEXT, size INTEGER, content BLOB, state TEXT NOT NULL, received_at TEXT, notice TEXT, PRIMARY KEY (share_id, direction, account_id));
  CREATE TABLE temoin_file (id TEXT PRIMARY KEY, method TEXT, params TEXT, created_at TEXT, account_id TEXT, account_name TEXT);
`;

/** Dossier de base : le fichier SQLite est posé au nom attendu (`workspacePaths`), schéma exécuté. */
function makeDir(schema: string): string {
  const dir = tmp();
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

const NOW = '2026-10-08T12:00:00.000Z';

/** Copie d'origine : deux projets servis, signal ouvert, données propres et journal peuplés. */
function prepAncienne(dir: string): void {
  withDb(dir, (db) => {
    db.exec(`
      INSERT INTO projects (id, name) VALUES ('alpha', 'Alpha'), ('beta', 'Beta');
      INSERT INTO temoin_cibles (id, project_id) VALUES ('c-a', 'alpha'), ('c-b', 'beta');
      INSERT INTO sync_state (key, value) VALUES
        ('copy_id', 'copie-1'), ('copy_dir', '${dir.replaceAll('\\', '/')}'), ('last_seq', '3'),
        ('served_scope', '{"accountId":"acc-1","projects":["alpha","beta"],"reduced":true}'),
        ('needs_realign', '1'),
        ('scope_changed', '{"served":{"accountId":"acc-1","projects":["alpha","beta"]},"current":{"accountId":"acc-1","projects":["alpha"]},"detectedAt":"t","resolvedAt":null,"source":"point"}'),
        ('token_account', '{"id":"acc-1","name":"Noor"}');
      INSERT INTO sync_point (id, url, profile, updated_at, updated_by) VALUES ('p1', 'https://point.local', 'poste', 't', 'n');
      INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, node, state, reason, updated_at) VALUES
        ('op-appliquee', 'items.create', '{}', '["i-1"]', '{}', 'acc-1', 'Noor', 't1', 'n1', 'applied', NULL, 't1'),
        ('op-gardee', 'items.update', '{"id":"i-1","rev":1}', '[]', '{}', 'acc-1', 'Noor', 't2', 'n1', 'pending', NULL, 't2'),
        ('op-perdue', 'items.update', '{"id":"c-b","rev":1}', '[]', '{"c-b":1}', 'acc-1', 'Noor', 't3', 'n1', 'pending', NULL, 't3'),
        ('op-fantome', 'items.update', '{"id":"introuvable","rev":1}', '[]', '{}', 'acc-1', 'Noor', 't4', 'n1', 'pending', NULL, 't4'),
        ('op-locale', 'items.update', '{"id":"i-1","rev":1}', '[]', '{}', 'acc-1', 'Noor', 't5', 'n1', 'local', 'old-node', 't5'),
        ('op-locale-perdue', 'items.update', '{"id":"c-b","rev":1}', '[]', '{"c-b":1}', 'acc-1', 'Noor', 't6', 'n9', 'local', 'not-registered', 't6');
      INSERT INTO sync_received (id, point_seq, method, account_name, outcome, received_at) VALUES ('op-appliquee', 1, 'items.create', 'Noor', 'own', 't');
      INSERT INTO sync_conflicts (id, op_id, kind, message, entity_kind, entity_id, project_id, fields, detected_at) VALUES
        ('cf-garde', 'o1', 'reference', 'g', 'item', 'i-1', 'alpha', '[]', 't'),
        ('cf-perdu', 'o2', 'reference', 'p', 'item', 'i-2', 'beta', '[]', 't');
      INSERT INTO temoin_poste (id, project_id, data) VALUES ('tp-a', 'alpha', 'g'), ('tp-b', 'beta', 'p');
      INSERT INTO temoin_station_fichiers (id, project_id, file_path, poste_id) VALUES
        ('tsf-a', 'alpha', 'files/temoin-station/garde/note.txt', 'tp-a'),
        ('tsf-b', 'beta', 'files/temoin-station/perdu/note.txt', 'tp-b'),
        ('tsf-c', 'alpha', 'files/temoin-station/garde/autre.txt', 'tp-b');
      INSERT INTO temoin_fichiers (id, project_id, path, sha256, size) VALUES ('f-a', 'alpha', 'files/temoin-station/garde/note.txt', 'dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd', 4);
      INSERT INTO temoin_shares (id, project_id, kind, author_account_id, sha256, size, state, state_at, state_by_account_id, retention_due_at, retention_auto) VALUES
        ('s-a', 'alpha', 'fichier', 'acc-2', 'sa', 3, 'active', 't', 'acc-2', NULL, 0),
        ('s-b', 'beta', 'fichier', 'acc-2', 'b', 3, 'active', 't', 'acc-2', NULL, 0);
      INSERT INTO temoin_contenus (share_id, direction, account_id, project_id, kind, sha256, size, content, state, received_at, notice) VALUES
        ('s-a', 'received', 'acc-1', 'alpha', 'fichier', 'ra', 3, NULL, 'masked', 't', 'notice-masquee'),
        ('s-b', 'received', 'acc-1', 'beta', 'fichier', 'rb', 3, X'01', 'received', 't', NULL),
        ('s-x', 'received', 'acc-1', 'alpha', 'fichier', 'rx', 3, X'02', 'received', 't', NULL),
        ('s-a', 'published', 'acc-2', 'alpha', 'fichier', 'pa', 3, X'03', 'held', 't', NULL),
        ('s-b', 'published', 'acc-2', 'beta', 'fichier', 'pb', 3, X'04', 'held', 't', NULL);
      INSERT INTO sync_content_copies (share_id, account_id, first_seen_at) VALUES
        ('s-a', 'acc-1', 't'), ('s-b', 'acc-1', 't'), ('s-x', 'acc-1', 't');
      INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, data) VALUES
        ('ev-partage', 't', 'acc-1', 'Noor', 'alpha', 'item', 'i-1', 'items.created', '{}'),
        ('ev-station-1', 't', 'acc-1', 'Noor', NULL, 'account', 'a', 'access.denied', '{}'),
        ('ev-station-2', 't', 'acc-1', 'Noor', 'beta', 'temoin_evenement', 'x', 'temoin.action', '{}');
    `);
  });
}

describe('L2-c : report des données propres au poste dans la copie préparée', () => {
  it('heureux : journal, historique, tables, fichiers et contenus reportés ; portée et plages écrites', () => {
    const oldDir = makeDir(SCHEMA);
    const prepDir = makeDir(SCHEMA);
    prepAncienne(oldDir);
    // État réduit servi par le point : Alpha seulement ; tables propres au poste vides (retrait au point) ; un
    // seul partage servi (« s-a », projet gardé) — « s-b » disparaît avec Beta, « s-x » n'a jamais été servi.
    withDb(prepDir, (db) =>
      db.exec(`
        INSERT INTO projects (id, name) VALUES ('alpha', 'Alpha');
        INSERT INTO temoin_cibles (id, project_id) VALUES ('c-a', 'alpha');
        INSERT INTO temoin_shares (id, project_id, kind, author_account_id, sha256, size, state, state_at, state_by_account_id, retention_due_at, retention_auto) VALUES
          ('s-a', 'alpha', 'fichier', 'acc-2', 'sa', 3, 'active', 't', 'acc-2', NULL, 0);
        INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, data) VALUES
          ('ev-partage', 't', 'acc-1', 'Noor', 'alpha', 'item', 'i-1', 'items.created', '{}');
      `),
    );
    // Dossiers de fichiers propres au poste (premier niveau) et contenu désigné.
    mkdirSync(join(oldDir, 'files', 'temoin-station', 'garde'), { recursive: true });
    writeFileSync(join(oldDir, 'files', 'temoin-station', 'garde', 'note.txt'), 'gardé');
    mkdirSync(join(oldDir, 'files', 'temoin-station', 'perdu'), { recursive: true });
    writeFileSync(join(oldDir, 'files', 'temoin-station', 'perdu', 'note.txt'), 'perdu');
    mkdirSync(join(oldDir, 'files', '.contents'), { recursive: true });
    writeFileSync(join(oldDir, 'files', '.contents', 'd'.repeat(64)), 'contenu');

    const report = reportStationData({ oldDirectory: oldDir, prepDirectory: prepDir, modules: [temoin()], accountId: 'acc-1', seq: 7, now: NOW });
    expect(report.keptProjects).toEqual(['alpha']);
    expect(report.removedProjects).toEqual(['beta']);
    expect(report.ops).toMatchObject({ total: 6, pending: 2, outOfScope: 2 });
    expect(report.stationEvents.count).toBe(2);
    expect(report.conflictsDropped).toBe(1);
    expect(report.contentCopiesDropped).toBe(2);
    // tsf-c (projet gardé) pointe vers tp-b (projet perdu) : orpheline par clé étrangère, retirée.
    expect(report.fkDropped).toBe(1);
    expect(report.stationFiles).toMatchObject({ copied: 1, dropped: 1 });
    expect(report.contentsCarried).toBe(1);
    expect(report.stationTables.temoin_poste).toEqual({ copied: 1, dropped: 1 });

    const db = new SqliteDb(workspacePaths(prepDir).db, { readOnly: true });
    try {
      // État : numéro de l'état servi, portée réécrite, demande retirée, signal clos, identité conservée.
      const state = (k: string) => db.get<{ value: string }>('SELECT value FROM sync_state WHERE key = ?', k)?.value ?? null;
      expect(state('last_seq')).toBe('7');
      expect(JSON.parse(state('served_scope')!)).toEqual({ accountId: 'acc-1', projects: ['alpha'], reduced: true });
      expect(state('needs_realign')).toBeNull();
      expect(state('copy_id')).toBe('copie-1');
      expect(JSON.parse(state('scope_changed')!).resolvedAt).toBe(NOW);
      expect(db.get('SELECT 1 AS x FROM sync_point WHERE id = ?', 'p1')).toBeTruthy();
      // Journal : ordre conservé, nouveaux numéros uniques croissants ; opérations attendues.
      const ops = db.all<{ id: string; local_seq: number; state: string; reason: string | null }>('SELECT id, local_seq, state, reason FROM sync_ops ORDER BY local_seq');
      expect(ops.map((o) => o.id)).toEqual(['op-appliquee', 'op-gardee', 'op-perdue', 'op-fantome', 'op-locale', 'op-locale-perdue']);
      expect(new Set(ops.map((o) => o.local_seq)).size).toBe(6);
      expect(ops.map((o) => o.local_seq)).toEqual([...ops.map((o) => o.local_seq)].sort((a, b) => a - b));
      expect(ops[2]).toMatchObject({ id: 'op-perdue', state: 'local', reason: 'out-of-scope' });
      expect(ops[1]).toMatchObject({ id: 'op-gardee', state: 'pending', reason: null });
      expect(ops[3]).toMatchObject({ id: 'op-fantome', state: 'pending', reason: null });
      expect(ops[4]).toMatchObject({ id: 'op-locale', state: 'local', reason: 'old-node' });
      // Locale encore renvoyable mais entièrement sur Beta (L2-d) : marquée hors de portée, jamais renvoyable.
      expect(ops[5]).toMatchObject({ id: 'op-locale-perdue', state: 'local', reason: 'out-of-scope' });
      // Copies de contenus (L2-f) : la reçue du partage gardé est reportée avec son état « masquée » et sa notice ;
      // la reçue du partage perdu, la reçue orpheline (s-x, jamais servi) et les suivis correspondants sont retirés.
      const contenus = db.all<{ share_id: string; direction: string; state: string; notice: string | null }>('SELECT share_id, direction, state, notice FROM temoin_contenus ORDER BY share_id, direction');
      expect(contenus).toEqual([
        { share_id: 's-a', direction: 'published', state: 'held', notice: null },
        { share_id: 's-a', direction: 'received', state: 'masked', notice: 'notice-masquee' },
      ]);
      expect(db.all<{ share_id: string }>('SELECT share_id FROM sync_content_copies').map((x) => x.share_id)).toEqual(['s-a']);
      expect(report.stationTables.temoin_contenus).toEqual({ copied: 2, dropped: 3 });
      // Réceptions, conflits (projet perdu retiré), tables propres filtrées, dépendante orpheline retirée.
      expect(db.get('SELECT 1 AS x FROM sync_received WHERE id = ?', 'op-appliquee')).toBeTruthy();
      expect(db.get('SELECT 1 AS x FROM sync_conflicts WHERE id = ?', 'cf-garde')).toBeTruthy();
      expect(db.get('SELECT 1 AS x FROM sync_conflicts WHERE id = ?', 'cf-perdu')).toBeUndefined();
      expect(db.all<{ id: string }>('SELECT id FROM temoin_poste').map((x) => x.id)).toEqual(['tp-a']);
      expect(db.all<{ id: string }>('SELECT id FROM temoin_station_fichiers').map((x) => x.id)).toEqual(['tsf-a']);
      // Historique propre : les deux lignes ajoutées à la suite, ordre gardé, plage « realign » relevée ;
      // l'événement partagé déjà servi n'est pas réinséré ; `sync.realigned` trace le geste.
      const events = db.all<{ id: string; action: string; seq: number; data: string | null }>('SELECT id, action, seq, data FROM events ORDER BY seq');
      expect(events.map((e) => e.id)).toEqual(['ev-partage', 'ev-station-1', 'ev-station-2', expect.any(String)]);
      expect(events[3]!.action).toBe('sync.realigned');
      const trace = JSON.parse(events[3]!.data!) as { removed: string[]; ops: { outOfScope: number }; contentCopiesDropped: number };
      expect(trace.removed).toEqual(['beta']);
      expect(trace.ops.outOfScope).toBe(2);
      expect(trace.contentCopiesDropped).toBe(2);
      const ranges = retiredStationEventRanges(db).filter((x) => x.context === 'realign');
      expect(ranges).toEqual([{ first: events[1]!.seq, last: events[2]!.seq, count: 2, context: 'realign', removedAt: NOW }]);
      // Clés étrangères cohérentes dans la copie préparée.
      expect(db.all('PRAGMA foreign_key_check')).toEqual([]);
    } finally {
      db.close();
    }
    // Fichiers : entrée du projet gardé copiée, celle du projet perdu écartée ; contenu désigné porté.
    expect(existsSync(join(prepDir, 'files', 'temoin-station', 'garde', 'note.txt'))).toBe(true);
    expect(existsSync(join(prepDir, 'files', 'temoin-station', 'perdu'))).toBe(false);
    expect(existsSync(join(prepDir, 'files', '.contents', 'd'.repeat(64)))).toBe(true);
  });

  it('copie servie d’un schéma plus ancien (point non mis à jour) : mise à niveau avant le report, rien de perdu', () => {
    // Revue du 2026-10-14, zone 2 M3 : la colonne récente d'une table propre au poste était perdue en silence
    // (report « colonnes communes ») puis l'ancienne copie supprimée.
    const MIGRATIONS = `CREATE TABLE _migrations (id TEXT PRIMARY KEY, module TEXT NOT NULL, description TEXT NOT NULL, applied_at TEXT NOT NULL, app_version TEXT NOT NULL);`;
    const recent = { id: 'temoin.0002_extra', description: 'Colonne récente propre au poste', up: (db: { exec(sql: string): void }) => db.exec('ALTER TABLE temoin_poste ADD COLUMN extra TEXT') };
    const module = { ...temoin(), migrations: [recent] } as BackendModule;
    const oldDir = makeDir(SCHEMA + MIGRATIONS + `ALTER TABLE temoin_poste ADD COLUMN extra TEXT; INSERT INTO _migrations VALUES ('temoin.0002_extra', 'temoin', 'x', 't', '0.8.0');`);
    const prepDir = makeDir(SCHEMA + MIGRATIONS);
    prepAncienne(oldDir);
    withDb(oldDir, (db) => db.exec(`UPDATE temoin_poste SET extra = 'précieux' WHERE id = 'tp-a'`));
    withDb(prepDir, (db) => db.exec(`INSERT INTO projects (id, name) VALUES ('alpha', 'Alpha'); INSERT INTO temoin_cibles (id, project_id) VALUES ('c-a', 'alpha');`));
    const report = reportStationData({ oldDirectory: oldDir, prepDirectory: prepDir, modules: [module], accountId: 'acc-1', seq: 7, now: NOW, appVersion: '0.9.0' });
    expect(report.schemaUpgraded).toBe(1);
    withDb(prepDir, (db) => {
      expect(db.get<{ extra: string | null }>(`SELECT extra FROM temoin_poste WHERE id = 'tp-a'`)).toEqual({ extra: 'précieux' });
      expect(db.all<{ id: string }>(`SELECT id FROM _migrations`).map((r) => r.id)).toEqual(['temoin.0002_extra']);
    });
  });

  it('refus : une migration de la copie d’origine inconnue de ce logiciel — la copie actuelle est gardée', () => {
    const MIGRATIONS = `CREATE TABLE _migrations (id TEXT PRIMARY KEY, module TEXT NOT NULL, description TEXT NOT NULL, applied_at TEXT NOT NULL, app_version TEXT NOT NULL);`;
    const oldDir = makeDir(SCHEMA + MIGRATIONS + `INSERT INTO _migrations VALUES ('temoin.0003_inconnue', 'temoin', 'x', 't', '0.8.0');`);
    const prepDir = makeDir(SCHEMA + MIGRATIONS);
    prepAncienne(oldDir);
    expect(() => reportStationData({ oldDirectory: oldDir, prepDirectory: prepDir, modules: [temoin()], accountId: 'acc-1', seq: 7, now: NOW, appVersion: '0.9.0' })).toThrowError(/mise au niveau de ce poste/);
  });

  it('refus : une ligne hors de la portée du compte dans la copie servie refuse tout le report', () => {
    const oldDir = makeDir(SCHEMA);
    const prepDir = makeDir(SCHEMA);
    prepAncienne(oldDir);
    // Ligne « beta » dans une copie qui ne sert qu'« alpha » : l'audit de portée refuse — rien n'est échangé.
    withDb(prepDir, (db) => db.exec(`INSERT INTO projects (id, name) VALUES ('alpha', 'Alpha'); INSERT INTO temoin_cibles (id, project_id) VALUES ('c-a', 'alpha'), ('c-hors', 'beta');`));
    expect(() => reportStationData({ oldDirectory: oldDir, prepDirectory: prepDir, modules: [temoin()], accountId: 'acc-1', seq: 7, now: NOW })).toThrowError(PosError);
    const db = new SqliteDb(workspacePaths(prepDir).db, { readOnly: true });
    try {
      // Transaction annulée : aucune ligne du journal ni des tables propres n'a été reportée.
      expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM sync_ops')!.n).toBe(0);
      expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM temoin_poste')!.n).toBe(0);
    } finally {
      db.close();
    }
  });

  it('refus : une clé étrangère rompue hors des données propres au poste refuse tout le report', () => {
    const oldDir = makeDir(SCHEMA);
    const prepDir = makeDir(SCHEMA);
    prepAncienne(oldDir);
    // Table répliquée du module témoin avec une jonction absente : la copie servie est incohérente (clés
    // étrangères suspendues le temps de poser la ligne fautive, comme une archive l'aurait servie).
    withDb(prepDir, (db) => db.exec(`PRAGMA foreign_keys = OFF; INSERT INTO projects (id, name) VALUES ('alpha', 'Alpha'); INSERT INTO temoin_joint (id, cible_id) VALUES ('j-x', 'absente');`));
    expect(() => reportStationData({ oldDirectory: oldDir, prepDirectory: prepDir, modules: [temoin()], accountId: 'acc-1', seq: 7, now: NOW })).toThrowError(/clés étrangères/);
  });

  it('refus : état servi sans la table du journal — réalignement refusé avant tout transfert', () => {
    const oldDir = makeDir(SCHEMA);
    const prepDir = makeDir(SCHEMA.replace('CREATE TABLE sync_ops (', 'CREATE TABLE sync_ops_bis ('));
    prepAncienne(oldDir);
    expect(() => reportStationData({ oldDirectory: oldDir, prepDirectory: prepDir, modules: [temoin()], accountId: 'acc-1', seq: 7, now: NOW })).toThrowError(/sync_ops/);
  });
});
