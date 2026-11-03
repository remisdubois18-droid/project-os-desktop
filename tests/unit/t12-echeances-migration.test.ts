/**
 * T12c — migration `rules.0003_due_markers` (UC-37, UC-42) : additive (un espace qui n'a que `rules.0001` et `rules.0002` garde toutes ses données et gagne une
 * table vide), clé primaire sur la règle, la carte et la clé d'échéance, aucune colonne `*_id` hors du projet, déclarée répliquée et de portée projet, jamais
 * rejouée, figée. Modèle : `t12-migration`.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { appliedMigrations, migrate, pendingMigrations, type ModuleMigrations } from '../../src/backend/db/migrations';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { rulesMigrations } from '../../src/backend/modules/rules/migrations';
import { rulesModule } from '../../src/backend/modules/rules';
import type { BackendModule } from '../../src/backend/modules/types';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const migrationsOf = (modules: readonly BackendModule[] = BACKEND_MODULES): ModuleMigrations[] => modules.map((m) => ({ module: m.id, migrations: m.migrations }));
/** Le module tel qu'il était avant T12c : deux migrations seulement. */
const rulesBefore: BackendModule = { ...rulesModule, migrations: rulesMigrations.slice(0, 2) };
const modulesBefore = BACKEND_MODULES.map((m) => (m.id === 'rules' ? rulesBefore : m));
const dump = (db: SqliteDb, tables: string[]) => Object.fromEntries(tables.map((t) => [t, db.all<Record<string, unknown>>(`SELECT * FROM "${t}" ORDER BY rowid`)]));

describe('T12c : migration rules.0003_due_markers', () => {
  it('est la troisième, additive, et ne touche aucune des deux premières', () => {
    expect(rulesMigrations.map((m) => m.id)).toEqual(['rules.0001_init', 'rules.0002_cap', 'rules.0003_due_markers']);
  });

  it('espace de T12b : règles, exécutions et plafond intacts, une table `rule_fired` vide en plus ; une règle d’échéance se relit après une relance', async () => {
    env = testEnv();
    const before = env.makeApp({ modules: modulesBefore });
    const dir = join(env.workspacesDir, 'ws');
    await before.call('workspace.create', { directory: dir, name: 'Avant' });
    const draft = await before.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'Essai libre' });
    const def = structuredClone(draft.definition) as { objectTypes: { workflow?: string }[]; workflows: unknown[] };
    delete def.objectTypes[0]!.workflow;
    def.workflows = [];
    await before.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def as never });
    await before.call('methods.publish', { key: 'essai.libre', version: draft.version });
    const libre = await before.call('projects.create', { name: 'Libre', methodKey: 'essai.libre' });
    const card = (await before.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Une carte', fields: { echeance: '2026-03-12' } }))!;
    const [, done] = (await before.call('board.createColumns', { projectId: libre.id, viewKey: 'kanban', columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'Fait', rank: '00000002V' }] })).columns;
    const rule = (await before.call('rule.create', { projectId: libre.id, viewKey: 'kanban', name: 'Ancienne', spec: { when: { kind: 'done' }, only: [], then: [{ kind: 'move', column: done!.id }] } })).rules[0]!;
    const run = await before.call('rule.begin', { projectId: libre.id, ruleId: rule.id, cardId: card.id, station: 'p' });
    await before.call('rule.finish', { projectId: libre.id, runId: run.id, status: 'done' });
    await before.call('rule.setCap', { projectId: libre.id, maxPerHour: 40 });
    const db0 = before.requireSession().db as unknown as SqliteDb;
    expect(db0.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE name = 'rule_fired'`)).toEqual([]);
    const tables = db0.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> '_migrations' ORDER BY name`).map((r) => r.name);
    const snapshot = dump(db0, tables);
    const appliedBefore = appliedMigrations(db0).map((m) => m.id);
    before.dispose();

    const after = env.makeApp();
    await after.call('workspace.open', { directory: dir });
    const db1 = after.requireSession().db as unknown as SqliteDb;
    expect(appliedMigrations(db1).map((m) => m.id)).toEqual([...appliedBefore, 'rules.0003_due_markers']);
    expect(db1.get<{ n: number }>('SELECT COUNT(*) AS n FROM rule_fired')!.n).toBe(0);
    const stripSeen = (rows: unknown[]) => (rows as Record<string, unknown>[]).map(({ last_seen_at: _s, ...rest }) => rest);
    const now = dump(db1, tables);
    for (const t of tables) expect(t === 'actors' ? stripSeen(now[t]!) : now[t], `table ${t}`).toEqual(t === 'actors' ? stripSeen(snapshot[t]!) : snapshot[t]);
    // Une règle d'échéance écrite : relue après une relance (les marques se réclament avec l'horloge du poste : essais d'API).
    const due = (await after.call('rule.create', { projectId: libre.id, viewKey: 'kanban', name: 'Échéance', spec: { when: { kind: 'dueIn', days: 3 }, only: [], then: [{ kind: 'done', done: true }] } })).rules.find((r) => r.name === 'Échéance')!;
    expect(due.problem).toBeNull();
    after.dispose();
    const again = env.makeApp();
    await again.call('workspace.open', { directory: dir });
    expect((await again.call('rule.list', { projectId: libre.id })).rules.map((r) => r.name)).toEqual(['Ancienne', 'Échéance']);
    expect(await again.call('rule.listFired', { projectId: libre.id })).toEqual({ projectId: libre.id, fired: [] });
  });

  it('colonnes exactes, clé primaire sur (règle, carte, clé), seul le projet est référencé, aucune colonne `*_id` hors `project_id`', () => {
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(), '0.0.0-test', '2026-11-03T00:00:00.000Z');
      const info = db.all<{ name: string; pk: number }>(`PRAGMA table_info("rule_fired")`);
      expect(info.map((c) => c.name)).toEqual(['project_id', 'rule', 'card', 'fire_key', 'fired_at', 'fired_by']);
      expect(info.filter((c) => c.pk > 0).sort((a, b) => a.pk - b.pk).map((c) => c.name)).toEqual(['rule', 'card', 'fire_key']);
      for (const c of info) if (c.name.endsWith('_id')) expect(c.name).toBe('project_id');
      expect(db.all<{ table: string }>(`PRAGMA foreign_key_list("rule_fired")`).map((f) => f.table)).toEqual(['projects']);
    } finally {
      db.close();
    }
  });

  it('jouée deux fois : refusée ; un espace migré ne se rouvre pas avec une version qui ne connaît pas le module', () => {
    const db = new SqliteDb(':memory:');
    try {
      migrate(db, migrationsOf(), '0.0.0-test', '2026-11-03T00:00:00.000Z');
      expect(migrate(db, migrationsOf(), '0.0.0-test', '2026-11-03T00:00:00.000Z')).toEqual([]);
      expect(pendingMigrations(db, migrationsOf())).toEqual([]);
      expect(() => rulesMigrations[2]!.up(db)).toThrow(/already exists/);
      expect(() => pendingMigrations(db, migrationsOf(BACKEND_MODULES.filter((m) => m.id !== 'rules')))).toThrowError(expect.objectContaining({ code: 'WORKSPACE_TOO_NEW' }));
    } finally {
      db.close();
    }
  });

  it('la table est déclarée répliquée et de portée projet (la sauvegarde et le fichier du projet la reprennent par lecture de la déclaration)', () => {
    expect(rulesModule.replication!.replicatedTables).toContain('rule_fired');
    expect(rulesModule.tableScopes!.rule_fired).toEqual({ kind: 'project', project: { column: 'project_id' } });
  });
});
