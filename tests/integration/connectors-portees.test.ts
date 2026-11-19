/**
 * R-48, lot L0 (LIV-20261006-1610-M) : portées déclarées par les modules de M (`recordings`, `connectors`) contrôlées
 * contre le schéma réel de l'espace ; tables de connexion de tableur et dossier de leurs copies d'échange
 * (`files/connectors/`) propres au poste (MC86-K-8 ; T1 de `sync-documents`) ; aucune méthode de
 * `connectors` captée (comme avant la déclaration) ; tables de `recordings` répliquées toutes couvertes.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { checkTableScopes } from '../../src/backend/modules/sync/scopes';
import { stationDataOf } from '../../src/backend/modules/sync/station';
import { testEnv, type TestEnv } from '../helpers/backend';
import { dispatcherOf } from '../helpers/backend-internals';

let env: TestEnv;
afterEach(() => env.cleanup());

describe('portées des tables de M sur un espace réel', () => {
  it('aucun problème ; tables répliquées de M couvertes ; connexions de tableur propres au poste ; messagerie par projet', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const db = app.requireSession().db;
    const columnsOf = (t: string) => {
      const rows = db.all<{ name: string }>(`SELECT name FROM pragma_table_info(?)`, t);
      return rows.length ? rows.map((r) => r.name) : null;
    };
    const report = checkTableScopes(BACKEND_MODULES, columnsOf);
    const mine = new Set(['recordings', 'connectors', 'providers']);
    expect(report.problems.filter((p) => mine.has(p.module))).toEqual([]);
    expect(report.unscoped.filter((u) => mine.has(u.module))).toEqual([]);

    const recordings = BACKEND_MODULES.find((m) => m.id === 'recordings')!;
    expect(recordings.tableScopes).toEqual({
      recording_shares: { kind: 'project', project: { column: 'project_id' } },
      recording_share_grants: { kind: 'project', project: { column: 'project_id' } },
      recording_share_authorizations: { kind: 'workspace' },
      // CH-P3 : réglage responsable de l'application automatique de la conservation, portée espace comme l'autorisation.
      recording_share_auto_retention: { kind: 'workspace' },
    });

    const connectors = BACKEND_MODULES.find((m) => m.id === 'connectors')!;
    const station = stationDataOf(BACKEND_MODULES).tables;
    for (const t of ['connector_connections', 'connector_links', 'connector_syncs']) expect(station).toContain(t);
    // Chaque table du module a exactement un sort : propre au poste ou portée déclarée.
    const tables = db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'connector\\_%' ESCAPE '\\'`).map((r) => r.name).sort();
    const placed = [...(connectors.replication?.stationTables ?? []), ...Object.keys(connectors.tableScopes ?? {})].sort();
    expect(placed).toEqual(tables);
    // Portées entières comparées (MC88-M-4 : une portée `via` fausse se voit).
    const viaAccount = { kind: 'project', project: { column: 'account_id', via: [{ table: 'connector_mail_accounts', key: 'id', column: 'project_id' }] } };
    expect(connectors.tableScopes).toEqual({
      connector_mail_accounts: { kind: 'project', project: { column: 'project_id' } },
      connector_mail_proposals: viaAccount,
      connector_mail_sends: viaAccount,
    });
    // Copies d'échange `files/connectors/<connexion>/` propres au poste comme leurs connexions (chantier
    // `sync-fichiers-hors-portee`, tranche T1 de `sync-documents`) : `stationFileDirs` ajouté, rien d'autre ne change.
    // CONN-M365 (2026-11-18, migration `connectors.0007`) : comptes Microsoft 365 du poste et traces de leurs envois, propres au poste.
    // CONN-M365, relance 1 (I3) : la vie du compte Microsoft 365 (genre d'historique `m365_account`) est propre au poste.
    expect(connectors.replication).toEqual({ stationTables: ['connector_connections', 'connector_links', 'connector_syncs', 'connector_m365_accounts', 'connector_m365_sends'], stationFileDirs: ['connectors'], stationEventKinds: ['m365_account'], uncapturedMethods: ['connectors.*'] });
    expect(stationDataOf(BACKEND_MODULES).fileDirs).toContain('connectors');

    // `providers` (M-19 répondue) : tables propres au poste (dont `provider_answers`, T6 ; `provider_data_settings` et
    // `provider_data_consents`, AP-T15, réglage non répliqué), aucune portée, aucune méthode captée (ni `assistantSettings.*`).
    const providers = BACKEND_MODULES.find((m) => m.id === 'providers')!;
    expect(providers.replication).toEqual({ stationTables: ['provider_configs', 'provider_tests', 'provider_runs', 'provider_answers', 'provider_data_settings', 'provider_data_consents', 'provider_fills', 'provider_formula_runs'], uncapturedMethods: ['providers.*', 'assistantSettings.*', 'assistantFill.*'] });
    expect(providers.tableScopes).toBeUndefined();
    const providerTables = db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'provider\\_%' ESCAPE '\\'`).map((r) => r.name).sort();
    expect([...(providers.replication?.stationTables ?? [])].sort()).toEqual(providerTables);

    // Déclarer n'active pas la capture : aucune méthode de `connectors` n'est captée.
    const dispatcher = dispatcherOf(app);
    expect(dispatcher.uncapturedReason('connectors.mailCreate', { projectId: 'p' })).not.toBeNull();
    expect(dispatcher.uncapturedReason('connectors.create', { projectId: 'p' })).not.toBeNull();
    expect(dispatcher.uncapturedReason('providers.update', { id: 'p' })).not.toBeNull();
  });
});
