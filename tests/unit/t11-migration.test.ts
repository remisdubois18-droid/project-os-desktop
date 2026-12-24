/**
 * T11a : migration `automations.0001_buttons` (UC-16, UC-42). Sur un espace monté sans le module avec projets, cartes, colonnes et étiquettes :
 * **trois** tables neuves et vides, aucune autre table ni ligne touchée, lectures identiques ; migration déjà appliquée non rejouée ; un espace
 * migré ne se rouvre pas avec une version qui ne la connaît pas ; colonnes exactement celles du contrat, aucune colonne `*_id` hors du projet
 * (`target_card`, `source_id` : une carte ou une source peut disparaître). Modèle : `t5-migration.test.ts`. Essai écrit dans la même passe que
 * le code (écart dit au journal de la fiche).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { appliedMigrations, migrate, pendingMigrations, type ModuleMigrations } from '../../src/backend/db/migrations';
import { automationsMigrations } from '../../src/backend/modules/automations/migrations';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule } from '../../src/backend/modules/types';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());

const ID = 'automations.0001_buttons';
const ID2 = 'automations.0002_due_repeats';
const ID3 = 'automations.0003_card_repeats';
const ID4 = 'automations.0004_barriere_jours_travail';
const ID5 = 'automations.0005_cadences_fines';
// T11a (trois tables), T11b (deux de plus : séries et occurrences rangées), T11c (une de plus : cartes qui se répètent), par ordre de nom.
const TABLES = ['automation_buttons', 'automation_card_repeats', 'automation_due_occurrences', 'automation_due_repeats', 'automation_runs', 'automation_settings'];
const migrationsOf = (modules: readonly BackendModule[] = BACKEND_MODULES): ModuleMigrations[] => modules.map((m) => ({ module: m.id, migrations: m.migrations }));
const tableNames = (db: SqliteDb) => db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).map((r) => r.name);
const dump = (db: SqliteDb, tables: string[]) => Object.fromEntries(tables.map((t) => [t, db.all<Record<string, unknown>>(`SELECT * FROM "${t}" ORDER BY rowid`)]));
const withoutModule = BACKEND_MODULES.filter((m) => m.id !== 'automations');

describe('T11a : migration automations.0001_buttons', () => {
  it('le module a cinq migrations, additives (les deux dernières, CAL-l et D-564 : un index barrière)', () => {
    expect(automationsMigrations.map((m) => m.id)).toEqual([ID, ID2, ID3, ID4, ID5]);
  });

  it('espace monté sans le module : six tables neuves et vides (T11a : trois ; T11b : deux ; T11c : une), rien d’autre n’est touché, lectures identiques', async () => {
    env = testEnv();
    const before = env.makeApp({ modules: withoutModule });
    const dir = join(env.workspacesDir, 'ws');
    await before.call('workspace.create', { directory: dir, name: 'Avant' });
    const draft = await before.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'Essai libre' });
    const def = structuredClone(draft.definition) as { objectTypes: { workflow?: string }[]; workflows: unknown[] };
    delete def.objectTypes[0]!.workflow;
    def.workflows = [];
    await before.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def as never });
    await before.call('methods.publish', { key: 'essai.libre', version: draft.version });
    const libre = await before.call('projects.create', { name: 'Libre', methodKey: 'essai.libre' });
    const card = (await before.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Une carte' }))!;
    const [todo] = (await before.call('board.createColumns', { projectId: libre.id, viewKey: 'kanban', columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'Fait', rank: '00000002V' }] })).columns;
    await before.call('board.placeCard', { itemId: card.id, viewKey: 'kanban', columnId: todo!.id });
    const label = (await before.call('label.create', { projectId: libre.id, name: 'Urgent', color: 'rouge' })).labels[0]!;
    await before.call('label.attach', { itemId: card.id, labelId: label.id });
    const db0 = before.requireSession().db as unknown as SqliteDb;
    expect(tableNames(db0).filter((t) => TABLES.includes(t))).toEqual([]);
    const otherTables = tableNames(db0).filter((t) => t !== '_migrations');
    const snapshot = dump(db0, otherTables);
    const appliedBefore = appliedMigrations(db0).map((m) => m.id);
    const itemsBefore = await before.call('items.list', { projectId: libre.id });
    const boardBefore = await before.call('board.get', { projectId: libre.id, viewKey: 'kanban' });
    before.dispose();

    const after = env.makeApp();
    await after.call('workspace.open', { directory: dir });
    const db1 = after.requireSession().db as unknown as SqliteDb;
    expect(tableNames(db1).filter((t) => !otherTables.includes(t) && t !== '_migrations')).toEqual(TABLES);
    for (const t of TABLES) expect(db1.get<{ n: number }>(`SELECT COUNT(*) AS n FROM "${t}"`)!.n, t).toBe(0);
    const now = dump(db1, otherTables);
    const stripSeen = (rows: unknown[]) => (rows as Record<string, unknown>[]).map(({ last_seen_at: _seen, ...rest }) => rest);
    for (const t of otherTables) expect(t === 'actors' ? stripSeen(now[t]!) : now[t], `table ${t}`).toEqual(t === 'actors' ? stripSeen(snapshot[t]!) : snapshot[t]);
    expect(appliedMigrations(db1).map((m) => m.id)).toEqual([...appliedBefore, ID, ID2, ID3, ID4, ID5]);
    expect(await after.call('items.list', { projectId: libre.id })).toEqual(itemsBefore);
    expect(await after.call('board.get', { projectId: libre.id, viewKey: 'kanban' })).toEqual(boardBefore);
    const state = await after.call('automation.list', { projectId: libre.id });
    expect(state).toEqual({ projectId: libre.id, paused: false, buttons: [], runs: [], dueRepeats: [], dueOccurrences: [], cardRepeats: [] });
  });

  it('colonnes : exactement celles du contrat ; clé unique de l’exécution ; seul le projet est référencé', () => {
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(), '0.0.0-test', '2026-11-02T00:00:00.000Z');
      const cols = (t: string) => db.all<{ name: string }>(`PRAGMA table_info("${t}")`).map((c) => c.name);
      expect(cols('automation_buttons')).toEqual(['id', 'project_id', 'view_key', 'scope', 'title', 'steps', 'paused', 'archived_at', 'archived_by', 'created_at', 'created_by', 'updated_at', 'updated_by']);
      expect(cols('automation_settings')).toEqual(['project_id', 'paused', 'updated_at', 'updated_by']);
      expect(cols('automation_runs')).toEqual(['id', 'project_id', 'source_kind', 'source_id', 'target_card', 'occurrence_on', 'status', 'effects', 'started_at', 'started_by', 'started_account', 'started_station', 'finished_at', 'undone_at', 'undone_by']);
      // Aucune colonne `*_id` hors `id`, `project_id` et `source_id` (liste d'exception du fichier du projet) : `target_card`, pas `card_id`.
      for (const t of TABLES) for (const c of cols(t)) if (c.endsWith('_id')) expect(['project_id', 'source_id', 'template_id'], `${t}.${c}`).toContain(c);
      for (const t of TABLES) expect(db.all<{ table: string }>(`PRAGMA foreign_key_list("${t}")`).map((f) => f.table)).toEqual(['projects']);
      // `occurrence_on` ne vaut jamais NULL (SQLite n'applique pas UNIQUE aux NULL).
      const info = db.all<{ name: string; notnull: number; dflt_value: string | null }>(`PRAGMA table_info("automation_runs")`).find((c) => c.name === 'occurrence_on')!;
      expect(info.notnull).toBe(1);
      expect(info.dflt_value).toBe("''");
      const uniques = db.all<{ name: string; unique: number }>(`PRAGMA index_list("automation_runs")`).filter((i) => i.unique === 1).map((i) => db.all<{ name: string }>(`PRAGMA index_info("${i.name}")`).map((c) => c.name).join(','));
      expect(uniques).toContain('source_kind,source_id,occurrence_on');
      // T11b : colonnes exactes des deux tables neuves (la cadence n'a aucune contrainte : une cadence discordante reçue se relit sans bloquer le tirage).
      expect(cols('automation_due_repeats')).toEqual(['series', 'project_id', 'view_key', 'target_card', 'unit', 'every', 'anchor_day', 'paused', 'archived_at', 'archived_by', 'created_at', 'created_by', 'updated_at', 'updated_by']);
      expect(cols('automation_card_repeats')).toEqual(['id', 'project_id', 'view_key', 'template_id', 'target_column', 'unit', 'every', 'first_on', 'due_offset', 'paused', 'archived_at', 'archived_by', 'created_at', 'created_by', 'updated_at', 'updated_by']);
      expect(cols('automation_due_occurrences')).toEqual(['id', 'project_id', 'series', 'card', 'next_card', 'due_on', 'undone', 'created_at', 'created_by', 'account']);
    } finally {
      db.close();
    }
  });

  it('migration déjà appliquée : non rejouée ; rejouée à la main, le moteur de tables la refuse', () => {
    const db = new SqliteDb(':memory:');
    try {
      expect(migrate(db, migrationsOf(), '0.0.0-test', '2026-11-02T00:00:00.000Z')).toContain(ID);
      expect(migrate(db, migrationsOf(), '0.0.0-test', '2026-11-02T00:00:00.000Z')).toEqual([]);
      expect(pendingMigrations(db, migrationsOf())).toEqual([]);
      expect(() => automationsMigrations[0]!.up(db)).toThrow(/already exists/);
    } finally {
      db.close();
    }
  });

  it('un espace migré ne se rouvre pas avec une version qui ne connaît pas le module (WORKSPACE_TOO_NEW)', () => {
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(), '0.0.0-test', '2026-11-02T00:00:00.000Z');
      expect(() => pendingMigrations(db, migrationsOf(withoutModule))).toThrowError(expect.objectContaining({ code: 'WORKSPACE_TOO_NEW' }));
    } finally {
      db.close();
    }
  });
});
