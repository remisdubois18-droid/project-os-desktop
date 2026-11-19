/**
 * R-48 : portées déclarées par les modules de la coordination (noyau, finance, portefeuille, import), proposées par K
 * au lot L0 (moment C MC86), contrôlées contre le schéma réel de l'espace. Déclarer une portée n'active pas la capture.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { checkTableScopes } from '../../src/backend/modules/sync/scopes';
import { testEnv, type TestEnv } from '../helpers/backend';
import { dispatcherOf } from '../helpers/backend-internals';

let env: TestEnv;
afterEach(() => env.cleanup());

const moduleOf = (id: string) => BACKEND_MODULES.find((m) => m.id === id)!;

describe('portées des modules de la coordination', () => {
  it('aucun problème sur le schéma réel ; toutes leurs tables couvertes ; capture inchangée', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const db = app.requireSession().db;
    const columnsOf = (t: string) => {
      const rows = db.all<{ name: string }>(`SELECT name FROM pragma_table_info(?)`, t);
      return rows.length ? rows.map((r) => r.name) : null;
    };
    const report = checkTableScopes(BACKEND_MODULES, columnsOf);
    expect(report.problems).toEqual([]);
    const coord = new Set(['core', 'finance', 'portfolio', 'imports']);
    expect(report.unscoped.filter((u) => coord.has(u.module))).toEqual([]);

    // Noyau : ses tables répliquées et reproduites, plus `link_ends` (lot L5, §D1/D3 : lignes posées, jamais
    // rejouées — hors `replicatedTables`, mais à portée déclarée) ; la table propre au poste n'a pas de portée.
    const core = moduleOf('core');
    const coreTables = [...(core.replication?.replicatedTables ?? []), ...(core.replication?.reproducedTables ?? []), 'link_ends'];
    expect(Object.keys(core.tableScopes ?? {}).sort()).toEqual([...coreTables].sort());
    expect(core.tableScopes).not.toHaveProperty('actors');

    // Finance, portefeuille, import : chaque table créée par le module a sa portée.
    const tablesLike = (prefix: string) =>
      db
        .all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE ? ESCAPE '\\'`, `${prefix}\\_%`)
        .map((r) => r.name)
        .sort();
    expect(Object.keys(moduleOf('finance').tableScopes ?? {}).sort()).toEqual(tablesLike('finance'));
    expect(Object.keys(moduleOf('portfolio').tableScopes ?? {}).sort()).toEqual(tablesLike('portfolio'));
    expect(Object.keys(moduleOf('imports').tableScopes ?? {}).sort()).toEqual(tablesLike('import'));

    // Portées exactes, table par table (MC87-A-1 : une portée « espace » passe le contrôle sur toute table ; seule la
    // comparaison complète verrait une table de projet déclarée par erreur avec la portée espace).
    const ws = { kind: 'workspace' } as const;
    const byProject = { kind: 'project', project: { column: 'project_id' } } as const;
    expect(core.tableScopes).toEqual({
      workspace_meta: ws,
      method_versions: ws,
      method_draft_archive: ws,
      projects: { kind: 'project', project: { column: 'id' } },
      ref_counters: byProject,
      items: byProject,
      proposals: byProject,
      project_migrations: byProject,
      migration_resolutions: byProject,
      project_phases: byProject,
      milestone_decisions: byProject,
      project_baselines: byProject,
      links: {
        kind: 'link',
        ends: [{ column: 'project_id' }, { column: 'to_id', via: [{ table: 'items', key: 'id', column: 'project_id' }] }],
      },
      link_ends: { kind: 'project', project: { column: 'link_id', via: [{ table: 'links', key: 'id', column: 'project_id' }] } },
      events: byProject,
    });
    expect(moduleOf('finance').tableScopes).toEqual({ finance_capacities: byProject });
    // BAO-17 (DEM-BAO17-7) : critères de l'espace, notes par projet.
    expect(moduleOf('portfolio').tableScopes).toEqual({ portfolio_capacities: ws, portfolio_criteria: ws, portfolio_scores: byProject });
    expect(moduleOf('imports').tableScopes).toEqual({
      import_batches: byProject,
      import_mappings: byProject,
      import_rows: { kind: 'project', project: { column: 'batch_id', via: [{ table: 'import_batches', key: 'id', column: 'project_id' }] } },
    });

    // Capture : finance et portefeuille déclarent la réplication de leurs seules tables (tranche T6 ; rejeu, portée et
    // refus prouvés par `sync-capacites-equipe.test.ts`) ; l'import (REP-IMP) déclare seulement la capture, aucune table.
    expect(moduleOf('finance').replication).toEqual({ replicatedTables: tablesLike('finance') });
    expect(moduleOf('portfolio').replication).toEqual({ replicatedTables: tablesLike('portfolio') });
    // REP-IMP-4 (I) : fichier source propre au poste, `stored_path` remis à NULL.
    expect(moduleOf('imports').replication).toEqual({
      uncapturedMethods: ['imports.mappings.*', 'imports.recordDocuments'],
      stationFileDirs: ['imports'],
      stationColumns: [{ table: 'import_batches', column: 'stored_path' }],
    });
    const dispatcher = dispatcherOf(app);
    expect(dispatcher.uncapturedReason('portfolio.setCapacity', { resource: 'r', unit: 'h', period: 'week', capacity: 1 })).toBeNull();
    expect(dispatcher.uncapturedReason('finance.setCapacity', { projectId: 'p' })).toBeNull();
    expect(dispatcher.uncapturedReason('imports.revert', { id: 'x', reason: 'r' })).toBeNull();
  });
});
