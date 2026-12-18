/**
 * Migration `providers.0003_runs_scope` (fiche `assistants-projet-admin` v8, tranche T0) : `provider_runs`, table propre
 * au poste, reconstruite pour les traces des demandes aux assistants « Projet » et « Administration » — projet
 * facultatif (espace pour l'Administration), `task`, `account_id`, issue `answered` — en copiant les colonnes par leur
 * nom. Une base au niveau de `providers.0002` (sauvegarde ancienne restaurée comprise) garde chaque envoi à l'identique,
 * empreinte `sent_sha256` comprise ; `task` et `account_id` y restent nuls ; une trace sans tâche garde un projet.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { migrate } from '../../src/backend/db/migrations';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';

const AT = '2026-10-01T00:00:00Z';
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Toutes les migrations des modules ; `providers` arrêté à `upTo` migrations. */
const modules = (upTo?: number) =>
  BACKEND_MODULES.map((m) => ({ module: m.id, migrations: m.id === 'providers' && upTo !== undefined ? (m.migrations ?? []).slice(0, upTo) : (m.migrations ?? []) }));

/** Base au schéma de `providers.0002_run_drafted` (avant cette tranche). */
function legacyDb(): SqliteDb {
  const dir = mkdtempSync(join(tmpdir(), 'pos-providers-0003-'));
  dirs.push(dir);
  const db = new SqliteDb(join(dir, 'workspace.sqlite'));
  const ids = BACKEND_MODULES.find((m) => m.id === 'providers')!.migrations!.map((m) => m.id);
  expect(ids.slice(0, 3)).toEqual(['providers.0001_init', 'providers.0002_run_drafted', 'providers.0003_runs_scope']);
  migrate(db, modules(2), '0.0.0-test', AT);
  return db;
}

/** Envois d'avant 0003 (les trois issues admises par 0002), avec leur empreinte. */
const LEGACY_RUNS = [
  { id: 'r1', outcome: 'proposed', sent_chars: 120, sent_sha256: 'a'.repeat(64), error: null, error_kind: null, proposal_ids: '["p1","p2"]', warnings: '[]', usage: '{"inputTokens":3,"outputTokens":4}' },
  { id: 'r2', outcome: 'drafted', sent_chars: 80, sent_sha256: 'b'.repeat(64), error: null, error_kind: null, proposal_ids: '["p3"]', warnings: '["Mode équipe"]', usage: null },
  { id: 'r3', outcome: 'failed', sent_chars: 0, sent_sha256: 'c'.repeat(64), error: 'Requête refusée par le fournisseur (400).', error_kind: 'bad_request', proposal_ids: '[]', warnings: '[]', usage: null },
] as const;

function seed(db: SqliteDb): void {
  db.run(`INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by) VALUES ('m', '1', 'published', 'builtin', 'M', '', '{}', 'x', ?, 'u')`, AT);
  db.run(`INSERT INTO projects (id, name, method_key, method_version, status, created_at, created_by, updated_at, updated_by) VALUES ('pa', 'A', 'm', '1', 'active', ?, 'u', ?, 'u')`, AT, AT);
  db.run(
    `INSERT INTO provider_configs (id, provider_id, label, base_url, model, options, enabled, consent, rev, created_at, created_by, updated_at, updated_by) VALUES ('c1', 'openai', 'Ma connexion', 'https://api.exemple', 'm', '{}', 1, NULL, 1, ?, 'u', ?, 'u')`,
    AT,
    AT,
  );
  for (const r of LEGACY_RUNS) {
    db.run(
      `INSERT INTO provider_runs (id, config_id, project_id, assistant, at, by_name, destination, model, sent_chars, sent_sha256, outcome, error, error_kind, proposal_ids, warnings, usage)
       VALUES (?, 'c1', 'pa', 'meeting-actions', ?, 'Alix', 'hors du poste', 'm', ?, ?, ?, ?, ?, ?, ?, ?)`,
      r.id,
      AT,
      r.sent_chars,
      r.sent_sha256,
      r.outcome,
      r.error,
      r.error_kind,
      r.proposal_ids,
      r.warnings,
      r.usage,
    );
  }
}

const insertAsk = (db: SqliteDb, id: string, values: { project: string | null; task: string | null; outcome?: string }) =>
  db.run(
    `INSERT INTO provider_runs (id, config_id, project_id, assistant, task, account_id, at, by_name, destination, model, sent_chars, sent_sha256, outcome, error, error_kind, proposal_ids, warnings, usage)
     VALUES (?, 'c1', ?, 'administration', ?, 'acc-1', ?, 'Alix', 'hors du poste', 'm', 10, ?, ?, NULL, NULL, '[]', '[]', NULL)`,
    id,
    values.project,
    values.task,
    AT,
    'd'.repeat(64),
    values.outcome ?? 'answered',
  );

describe('migration providers.0003_runs_scope', () => {
  it('garde chaque envoi existant à l’identique (empreinte comprise) ; tâche et compte nuls pour eux', () => {
    const db = legacyDb();
    try {
      seed(db);
      const before = db.all<Record<string, unknown>>('SELECT * FROM provider_runs ORDER BY id');
      expect(before).toHaveLength(3);
      // Jusqu'à 0009 : 0010 retire ensuite `account_id` (D-460, `d460-colonnes-compte.test.ts`).
      const applied = migrate(db, modules(9), '0.0.0-test', AT);
      expect(applied).toEqual(['providers.0003_runs_scope', 'providers.0004_answers', 'providers.0005_data_settings', 'providers.0006_fills', 'providers.0007_formula_runs', 'providers.0008_runs_classes', 'providers.0009_verifications']);
      // Texte de requête distinct : `SqliteDb` garde ses requêtes préparées, et celle d'avant la reconstruction rendrait
      // encore les seules colonnes de l'ancienne table.
      const after = db.all<Record<string, unknown>>('SELECT * FROM provider_runs AS apres ORDER BY id');
      expect(after).toHaveLength(3);
      for (const [i, row] of after.entries()) {
        const { task, account_id, classes, ...rest } = row;
        expect(rest, String(row.id)).toEqual(before[i]);
        expect([task, account_id, classes], String(row.id)).toEqual([null, null, null]);
      }
      expect(after.map((r) => r.sent_sha256)).toEqual(LEGACY_RUNS.map((r) => r.sent_sha256));
    } finally {
      db.close();
    }
  });

  it('schéma : colonnes nommées, projet facultatif, tâche et compte, index de projet reconstruit', () => {
    const db = legacyDb();
    try {
      migrate(db, modules(9), '0.0.0-test', AT);
      const cols = db.all<{ name: string; notnull: number }>(`SELECT name, "notnull" FROM pragma_table_info('provider_runs') ORDER BY cid`);
      expect(cols.map((c) => c.name)).toEqual([
        'id',
        'config_id',
        'project_id',
        'assistant',
        'task',
        'account_id',
        'at',
        'by_name',
        'destination',
        'model',
        'sent_chars',
        'sent_sha256',
        'outcome',
        'error',
        'error_kind',
        'proposal_ids',
        'warnings',
        'usage',
        'classes',
      ]);
      const notNull = Object.fromEntries(cols.map((c) => [c.name, c.notnull]));
      expect([notNull.project_id, notNull.task, notNull.account_id, notNull.sent_sha256, notNull.config_id]).toEqual([0, 0, 0, 1, 1]);
      expect(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'index' AND name = 'provider_runs_project' AND tbl_name = 'provider_runs'`)!.n).toBe(1);
      // Clé étrangère du projet gardée (étape 8 du réalignement) ; aucune clé étrangère sur la tâche ni le compte.
      const fks = db.all<{ from: string; table: string }>(`SELECT "from", "table" FROM pragma_foreign_key_list('provider_runs') ORDER BY "from"`);
      expect(fks.map((f) => `${f.from}→${f.table}`)).toEqual(['config_id→provider_configs', 'project_id→projects']);
    } finally {
      db.close();
    }
  });

  it('issue « answered » et projet nul admis pour une demande (tâche) ; refusés pour un envoi sans tâche', () => {
    const db = legacyDb();
    try {
      seed(db);
      migrate(db, modules(9), '0.0.0-test', AT);
      insertAsk(db, 'q1', { project: null, task: 'admin.question' });
      insertAsk(db, 'q2', { project: 'pa', task: 'project.question', outcome: 'failed' });
      expect(db.get<{ outcome: string; project_id: string | null }>('SELECT outcome, project_id FROM provider_runs WHERE id = ?', 'q1')).toEqual({ outcome: 'answered', project_id: null });
      // Trace sans tâche (envoi de `providers.run`) sans projet : refusée par la contrainte de la table.
      expect(() => insertAsk(db, 'q3', { project: null, task: null })).toThrow(/CHECK constraint failed/);
      // Issue inconnue : refusée.
      expect(() => insertAsk(db, 'q4', { project: 'pa', task: 'project.status', outcome: 'perdue' })).toThrow(/CHECK constraint failed/);
      // Projet inconnu : clé étrangère.
      expect(() => insertAsk(db, 'q5', { project: 'inconnu', task: 'project.status' })).toThrow(/FOREIGN KEY constraint failed/);
      expect(db.all<{ id: string }>('SELECT id FROM provider_runs ORDER BY id').map((r) => r.id)).toEqual(['q1', 'q2', 'r1', 'r2', 'r3']);
    } finally {
      db.close();
    }
  });
});
