/**
 * R-48, lot L0 (LIV-20261006-1610-M) : portées déclarées par les modules de M (`recordings`, `connectors`) contrôlées
 * contre le schéma réel de l'espace ; tables de connexion de tableur propres au poste (MC86-K-8) ; aucune méthode de
 * `connectors` captée (comme avant la déclaration) ; tables de `recordings` répliquées toutes couvertes.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { checkTableScopes } from '../../src/backend/modules/sync/scopes';
import { stationDataOf } from '../../src/backend/modules/sync/station';
import { testEnv, type TestEnv } from '../helpers/backend';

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
    expect(report.problems.filter((p) => p.module === 'recordings' || p.module === 'connectors')).toEqual([]);
    expect(report.unscoped.filter((u) => u.module === 'recordings' || u.module === 'connectors')).toEqual([]);

    const recordings = BACKEND_MODULES.find((m) => m.id === 'recordings')!;
    expect(recordings.tableScopes).toEqual({
      recording_shares: { kind: 'project', project: { column: 'project_id' } },
      recording_share_grants: { kind: 'project', project: { column: 'project_id' } },
      recording_share_authorizations: { kind: 'workspace' },
    });

    const connectors = BACKEND_MODULES.find((m) => m.id === 'connectors')!;
    const station = stationDataOf(BACKEND_MODULES).tables;
    for (const t of ['connector_connections', 'connector_links', 'connector_syncs']) expect(station).toContain(t);
    // Chaque table du module a exactement un sort : propre au poste ou portée déclarée.
    const tables = db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'connector\\_%' ESCAPE '\\'`).map((r) => r.name).sort();
    const placed = [...(connectors.replication?.stationTables ?? []), ...Object.keys(connectors.tableScopes ?? {})].sort();
    expect(placed).toEqual(tables);
    expect(connectors.tableScopes?.connector_mail_sends).toEqual({ kind: 'project', project: { column: 'account_id', via: [{ table: 'connector_mail_accounts', key: 'id', column: 'project_id' }] } });

    // Déclarer n'active pas la capture : aucune méthode de `connectors` n'est captée.
    const dispatcher = (app as unknown as { dispatcher: { uncapturedReason(m: string, p: unknown): string | null } }).dispatcher;
    expect(dispatcher.uncapturedReason('connectors.mailCreate', { projectId: 'p' })).not.toBeNull();
    expect(dispatcher.uncapturedReason('connectors.create', { projectId: 'p' })).not.toBeNull();
  });
});
