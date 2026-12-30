/**
 * D-460 (suite de D-428, restes du mode équipe) : retrait des colonnes du compte de l'auteur qui étaient écrites sans jamais
 * être lues (`timesheets.0005_drop_visa_author_account`, `recordings.0014_drop_author_account`,
 * `providers.0010_drop_author_account`).
 *
 * Une base à l'ancien schéma (toutes les migrations sauf ces trois), avec une ligne remplie dans chaque table touchée, compte
 * colonne comprise, s'ouvre : les trois migrations s'appliquent, chaque ligne garde toutes ses autres valeurs à l'identique,
 * les colonnes retirées n'existent plus, les clés étrangères restent justes, et le schéma obtenu est celui que le contrôle des
 * sauvegardes attend (rejeu des migrations en mémoire, `backup/schema.ts`) : une sauvegarde de cette base se restaure.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { migrate } from '../../src/backend/db/migrations';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { expectedSchemaObjects } from '../../src/backend/modules/backup/schema';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';

const AT = '2026-11-01T08:00:00.000Z';
const NEW = ['timesheets.0005_drop_visa_author_account', 'recordings.0014_drop_author_account', 'providers.0010_drop_author_account', 'providers.0011_drop_answer_account'];
/** Colonnes retirées, par table. */
const DROPPED: Record<string, string> = {
  timesheets_visas: 'created_by_account_id',
  recordings: 'created_by_account_id',
  recording_transcripts: 'created_by_account_id',
  provider_runs: 'account_id',
  provider_fills: 'account_id',
  provider_formula_runs: 'account_id',
  provider_data_consents: 'account_id',
  provider_data_settings: 'set_by_account_id',
};

const modules = (without: readonly string[] = []) =>
  BACKEND_MODULES.map((m) => ({ module: m.id, migrations: (m.migrations ?? []).filter((x) => !without.includes(x.id)) }));

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Base à l'ancien schéma, une ligne par table touchée (compte de l'auteur rempli). */
function legacyBase(): SqliteDb {
  const dir = mkdtempSync(join(tmpdir(), 'pos-d460-'));
  dirs.push(dir);
  const db = new SqliteDb(join(dir, 'workspace.sqlite'));
  migrate(db, modules(NEW), '0.0.0-test', AT);
  db.run(`INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by) VALUES ('m', '1', 'published', 'builtin', 'M', '', '{}', 'x', ?, 'u')`, AT);
  db.run(`INSERT INTO projects (id, name, method_key, method_version, status, created_at, created_by, updated_at, updated_by) VALUES ('pa', 'Alpha', 'm', '1', 'active', ?, 'u', ?, 'u')`, AT, AT);
  db.run(
    `INSERT INTO timesheets_visas (project_id, person_id, period_start, period_end, state, reason, created_at, created_by, created_by_account_id)
     VALUES ('pa', 'per-1', '2026-10-01', '2026-10-31', 'refused', 'Heures à revoir', ?, 'Alix Martin', 'acc-alix')`,
    AT,
  );
  db.run(
    `INSERT INTO recording_consents (id, meeting_id, project_id, kind, decision, participants_informed, data_sent, at, by_name)
     VALUES ('cs1', 'mt1', 'pa', 'recording', 'granted', 1, '[]', ?, 'Alix Martin')`,
    AT,
  );
  db.run(
    `INSERT INTO recordings (id, meeting_id, project_id, consent_id, file_path, file_name, mime_type, size, sha256, created_at, created_by, created_by_account_id, source_kind)
     VALUES ('rec1', 'mt1', 'pa', 'cs1', 'files/recordings/mt1/a.webm', 'a.webm', 'audio/webm', 1234, ?, ?, 'Alix Martin', 'acc-alix', 'capture')`,
    'a'.repeat(64),
    AT,
  );
  db.run(
    `INSERT INTO recording_transcripts (id, recording_id, meeting_id, project_id, version, text, segments, language, provider_label, model, destination, send_consent_id, text_sha256, characters, created_at, created_by, created_by_account_id, corrected_from, partial_until_ms)
     VALUES ('tr1', 'rec1', 'mt1', 'pa', 2, 'Bonjour à tous', '[]', 'fr', 'Moteur du poste', 'petit', 'ce poste', 'cs1', ?, 14, ?, 'Alix Martin', 'acc-alix', 1, 9000)`,
    'b'.repeat(64),
    AT,
  );
  db.run(
    `INSERT INTO provider_configs (id, provider_id, label, base_url, model, options, enabled, consent, rev, created_at, created_by, updated_at, updated_by)
     VALUES ('c1', 'openai', 'Ma connexion', 'https://api.exemple', 'm', '{}', 1, NULL, 1, ?, 'u', ?, 'u')`,
    AT,
    AT,
  );
  db.run(
    `INSERT INTO provider_runs (id, config_id, project_id, assistant, task, account_id, at, by_name, destination, model, sent_chars, sent_sha256, outcome, error, error_kind, proposal_ids, warnings, usage, classes)
     VALUES ('run1', 'c1', 'pa', 'project', 'project.question', 'acc-alix', ?, 'Alix Martin', 'hors du poste', 'm', 10, ?, 'answered', NULL, NULL, '[]', '["A"]', '{"in":3}', '["project.amounts"]')`,
    AT,
    'c'.repeat(64),
  );
  db.run(
    `INSERT INTO provider_fills (id, project_id, item_id, field_key, field_label, config_id, config_label, destination, model, sent_chars, sent_sha256, outcome, error_kind, event_id, at, account_id, by_name, undone_at)
     VALUES ('fill1', 'pa', 'it1', 'description', 'Description', 'c1', 'Ma connexion', 'hors du poste', 'm', 20, ?, 'filled', NULL, 'ev1', ?, 'acc-alix', 'Alix Martin', NULL)`,
    'd'.repeat(64),
    AT,
  );
  db.run(
    `INSERT INTO provider_formula_runs (id, config_id, config_label, destination, model, sent_chars, sent_sha256, outcome, error_kind, at, account_id, by_name)
     VALUES ('fr1', 'c1', 'Ma connexion', 'hors du poste', 'm', 30, ?, 'proposed', NULL, ?, 'acc-alix', 'Alix Martin')`,
    'e'.repeat(64),
    AT,
  );
  db.run(
    `INSERT INTO provider_data_consents (config_id, classes, destination, config_consent_at, by_name, account_id, at)
     VALUES ('c1', '["project.amounts"]', 'hors du poste', ?, 'Alix Martin', 'acc-alix', ?)`,
    AT,
    AT,
  );
  db.run(`INSERT INTO provider_data_settings (id, classes, set_at, set_by, set_by_account_id) VALUES ('space', '["project.amounts"]', ?, 'Alix Martin', 'acc-alix')`, AT);
  return db;
}

const columns = (db: SqliteDb, table: string) => db.all<{ name: string }>('SELECT name FROM pragma_table_info(?)', table).map((c) => c.name);

describe('D-460 : colonnes du compte de l’auteur retirées par migration', () => {
  /** Migrations ajoutées depuis, qui ne touchent pas aux colonnes retirées. */
  const LATER = ['recordings.0015_contents', 'recordings.0016_removed_by_hand', 'timesheets.0006_visa_covered', 'providers.0012_accord_montants_precise', 'providers.0013_trace_des_propositions', 'providers.0014_lecture_par_une_application', 'providers.0015_regles_ia_du_projet', 'providers.0016_propositions_d_une_application'];
  it('les migrations de D-460 suivent toutes les précédentes de leur module', () => {
    for (const id of NEW) {
      const mod = BACKEND_MODULES.find((m) => id.startsWith(`${m.id}.`))!;
      const ids = (mod.migrations ?? []).map((m) => m.id).filter((m) => !LATER.includes(m));
      const mine = NEW.filter((n) => ids.includes(n));
      expect(ids.slice(-mine.length), id).toEqual(mine);
    }
  });

  it('une base à l’ancien schéma s’ouvre ; toutes les autres valeurs des lignes restent identiques', () => {
    const db = legacyBase();
    try {
      const before = new Map(Object.keys(DROPPED).map((t) => [t, db.all<Record<string, unknown>>(`SELECT * FROM ${t} ORDER BY rowid`)]));
      for (const [table, column] of Object.entries(DROPPED)) {
        expect(columns(db, table), table).toContain(column);
        expect(before.get(table), table).toHaveLength(1);
      }
      expect(migrate(db, modules(), '0.0.0-test', AT)).toEqual([...NEW].sort((a, b) => order(a) - order(b)));
      for (const [table, column] of Object.entries(DROPPED)) {
        expect(columns(db, table), table).not.toContain(column);
        // Texte de requête distinct (« AS apres ») : `SqliteDb` garde ses requêtes préparées sur l'ancien schéma.
        const after = db.all<Record<string, unknown>>(`SELECT * FROM ${table} AS apres ORDER BY rowid`);
        const { [column]: gone, ...kept } = before.get(table)![0]!;
        expect(gone, table).toBe('acc-alix');
        expect(after, table).toEqual([kept]);
      }
      expect(db.all('PRAGMA foreign_key_check')).toEqual([]);
      expect(db.get<{ integrity_check: string }>('PRAGMA integrity_check')!.integrity_check).toBe('ok');
      // Le déclencheur de chevauchement des visas marche toujours (il ne citait pas la colonne retirée).
      expect(() =>
        db.run(`INSERT INTO timesheets_visas (project_id, person_id, period_start, period_end, state, reason, created_at, created_by) VALUES ('pa', 'per-1', '2026-10-15', '2026-11-15', 'approved', NULL, ?, 'Alix Martin')`, AT),
      ).toThrow(/chevauchement/);
    } finally {
      db.close();
    }
  });

  it('le schéma obtenu est celui qu’attend le contrôle des sauvegardes (aucun objet inattendu ni modifié)', () => {
    const db = legacyBase();
    try {
      migrate(db, modules(), '0.0.0-test', AT);
      const applied = db.all<{ id: string }>('SELECT id FROM _migrations ORDER BY rowid').map((m) => m.id);
      const expected = expectedSchemaObjects(BACKEND_MODULES.map((m) => ({ migrations: m.migrations ?? [] })), applied);
      expect(expected.error).toBeNull();
      const actual = db.all<{ type: string; name: string; sql: string | null }>(`SELECT type, name, sql FROM sqlite_master WHERE lower(substr(name, 1, 7)) <> 'sqlite_'`);
      const norm = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();
      for (const o of actual) expect(norm(o.sql), `${o.type}:${o.name}`).toBe(norm(expected.objects.get(`${o.type}:${o.name}`)?.sql ?? null));
      expect(actual.length).toBe(expected.objects.size);
    } finally {
      db.close();
    }
  });
});

/** Rang d'une migration dans l'ordre d'application (ordre des modules, puis des migrations). */
function order(id: string): number {
  return BACKEND_MODULES.flatMap((m) => (m.migrations ?? []).map((x) => x.id)).indexOf(id);
}

describe('D-460 : réponses gardées de l’ancien mode équipe effacées (choix du propriétaire du 18/12/2026)', () => {
  it('providers.0011 efface les réponses d’un compte, garde celles du poste, retire la colonne et son index', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pos-d460-'));
    dirs.push(dir);
    const db = new SqliteDb(join(dir, 'workspace.sqlite'));
    migrate(db, modules(['providers.0011_drop_answer_account']), '0.0.0-test', AT);
    const insert = (id: string, account: string | null, question: string) =>
      db.run(
        `INSERT INTO provider_answers (id, run_id, scope_project_id, account_id, by_name, assistant, task, question, answer, sources, warnings, context_reads, at, deleted_at)
         VALUES (?, 'run1', NULL, ?, 'Alix Martin', 'admin', 'admin.question', ?, 'Réponse', '[]', '[]', '[]', ?, NULL)`,
        id,
        account,
        question,
        AT,
      );
    insert('a-poste', null, 'Question du poste');
    insert('a-equipe', 'acc-alix', 'Question de l’équipe');
    expect(migrate(db, modules(), '0.0.0-test', AT)).toEqual(['providers.0011_drop_answer_account']);
    expect(db.all<{ id: string; question: string }>('SELECT id, question FROM provider_answers ORDER BY id')).toEqual([{ id: 'a-poste', question: 'Question du poste' }]);
    expect(columns(db, 'provider_answers')).not.toContain('account_id');
    const indexes = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'provider_answers'").map((i) => i.name);
    expect(indexes).toContain('provider_answers_at');
    expect(indexes).not.toContain('provider_answers_account');
    db.close();
  });
});
