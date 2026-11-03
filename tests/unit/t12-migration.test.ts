/**
 * T12a/T12b — migrations `rules.0001_init` et `rules.0002_cap` (UC-37, UC-42). Sur un espace monté sans le module avec projets, cartes, colonnes et étiquettes :
 * les tables neuves sont vides, aucune autre table ni ligne touchée, lectures identiques ; une règle écrite par `rule.create` survit à la relance ; migration déjà
 * appliquée non rejouée ; un espace migré ne se rouvre pas avec une version qui ne les connaît pas ; colonnes exactement celles du contrat, aucune colonne `*_id`
 * hors du projet (la règle et la carte d'une exécution peuvent disparaître). Modèle : `t11-migration`. Essai écrit dans la même passe que le code.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { appliedMigrations, migrate, pendingMigrations, type ModuleMigrations } from '../../src/backend/db/migrations';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { rulesMigrations } from '../../src/backend/modules/rules/migrations';
import type { BackendModule } from '../../src/backend/modules/types';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const IDS = ['rules.0001_init', 'rules.0002_cap', 'rules.0003_due_markers'];
const TABLES = ['automation_rules', 'rule_fired', 'rule_runs', 'rule_settings'];
const migrationsOf = (modules: readonly BackendModule[] = BACKEND_MODULES): ModuleMigrations[] => modules.map((m) => ({ module: m.id, migrations: m.migrations }));
const tableNames = (db: SqliteDb) => db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`).map((r) => r.name);
const dump = (db: SqliteDb, tables: string[]) => Object.fromEntries(tables.map((t) => [t, db.all<Record<string, unknown>>(`SELECT * FROM "${t}" ORDER BY rowid`)]));
const withoutModule = BACKEND_MODULES.filter((m) => m.id !== 'rules');

describe('T12 : migrations rules.0001 et rules.0002', () => {
  it('le module n’a que des migrations additives, dans l’ordre', () => {
    expect(rulesMigrations.map((m) => m.id)).toEqual(IDS);
  });

  it('espace monté sans le module : trois tables neuves et vides, rien d’autre n’est touché, lectures identiques ; une règle écrite survit à la relance', async () => {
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
    const [todo, done] = (await before.call('board.createColumns', { projectId: libre.id, viewKey: 'kanban', columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'Fait', rank: '00000002V' }] })).columns;
    await before.call('board.placeCard', { itemId: card.id, viewKey: 'kanban', columnId: todo!.id });
    const db0 = before.requireSession().db as unknown as SqliteDb;
    expect(tableNames(db0).filter((t) => TABLES.includes(t))).toEqual([]);
    const otherTables = tableNames(db0).filter((t) => t !== '_migrations');
    const snapshot = dump(db0, otherTables);
    const appliedBefore = appliedMigrations(db0).map((m) => m.id);
    const itemsBefore = await before.call('items.list', { projectId: libre.id });
    before.dispose();
    const after = env.makeApp();
    await after.call('workspace.open', { directory: dir });
    const db1 = after.requireSession().db as unknown as SqliteDb;
    expect(tableNames(db1).filter((t) => !otherTables.includes(t) && t !== '_migrations')).toEqual(TABLES);
    for (const t of TABLES) expect(db1.get<{ n: number }>(`SELECT COUNT(*) AS n FROM "${t}"`)!.n, t).toBe(0);
    const now = dump(db1, otherTables);
    const stripSeen = (rows: unknown[]) => (rows as Record<string, unknown>[]).map(({ last_seen_at: _seen, ...rest }) => rest);
    for (const t of otherTables) expect(t === 'actors' ? stripSeen(now[t]!) : now[t], `table ${t}`).toEqual(t === 'actors' ? stripSeen(snapshot[t]!) : snapshot[t]);
    expect(appliedMigrations(db1).map((m) => m.id)).toEqual([...appliedBefore, ...IDS]);
    expect(await after.call('items.list', { projectId: libre.id })).toEqual(itemsBefore);
    const state = await after.call('rule.list', { projectId: libre.id });
    expect(state).toMatchObject({ projectId: libre.id, paused: false, capPerHour: 100, usedInHour: 0, skippedInHour: 0, rules: [], runs: [] });
    // Une règle écrite survit à la relance.
    await after.call('rule.create', { projectId: libre.id, viewKey: 'kanban', name: 'Survit', spec: { when: { kind: 'arrives', column: done!.id }, only: [], then: [{ kind: 'done', done: true }] } });
    await after.call('rule.setCap', { projectId: libre.id, maxPerHour: 30 });
    after.dispose();
    const again = env.makeApp();
    await again.call('workspace.open', { directory: dir });
    const reread = await again.call('rule.list', { projectId: libre.id });
    expect(reread.rules.map((r) => r.name)).toEqual(['Survit']);
    expect(reread.capPerHour).toBe(30);
  });

  it('colonnes : exactement celles du contrat ; aucune colonne `*_id` hors `id` et `project_id` ; seul le projet est référencé', () => {
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(), '0.0.0-test', '2026-11-03T00:00:00.000Z');
      const cols = (t: string) => db.all<{ name: string }>(`PRAGMA table_info("${t}")`).map((c) => c.name);
      expect(cols('automation_rules')).toEqual(['id', 'project_id', 'view_key', 'name', 'spec', 'position', 'enabled', 'archived_at', 'archived_by', 'created_at', 'created_by', 'updated_at', 'updated_by']);
      expect(cols('rule_runs')).toEqual(['id', 'project_id', 'rule', 'card', 'status', 'reason', 'started_at', 'started_by', 'started_station', 'finished_at']);
      expect(cols('rule_settings')).toEqual(['project_id', 'max_runs_per_hour', 'updated_at', 'updated_by']);
      expect(cols('rule_fired')).toEqual(['project_id', 'rule', 'card', 'fire_key', 'fired_at', 'fired_by']);
      for (const t of TABLES) for (const c of cols(t)) if (c.endsWith('_id')) expect(c, `${t}.${c}`).toBe('project_id');
      for (const t of TABLES) expect(db.all<{ table: string }>(`PRAGMA foreign_key_list("${t}")`).map((f) => f.table)).toEqual(['projects']);
    } finally {
      db.close();
    }
  });

  it('migrations déjà appliquées : non rejouées ; rejouées à la main, le moteur de tables les refuse', () => {
    const db = new SqliteDb(':memory:');
    try {
      expect(migrate(db, migrationsOf(), '0.0.0-test', '2026-11-03T00:00:00.000Z')).toEqual(expect.arrayContaining(IDS));
      expect(migrate(db, migrationsOf(), '0.0.0-test', '2026-11-03T00:00:00.000Z')).toEqual([]);
      expect(pendingMigrations(db, migrationsOf())).toEqual([]);
      for (const m of rulesMigrations) expect(() => m.up(db)).toThrow(/already exists/);
    } finally {
      db.close();
    }
  });

  it('un espace migré ne se rouvre pas avec une version qui ne connaît pas le module (WORKSPACE_TOO_NEW)', () => {
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(), '0.0.0-test', '2026-11-03T00:00:00.000Z');
      expect(() => pendingMigrations(db, migrationsOf(withoutModule))).toThrowError(expect.objectContaining({ code: 'WORKSPACE_TOO_NEW' }));
    } finally {
      db.close();
    }
  });
});
