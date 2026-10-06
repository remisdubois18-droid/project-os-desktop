/**
 * R-48, lot L0 : portées déclarées par les modules de K (accès, synchronisation, réunions) contrôlées contre le schéma
 * réel de l'espace ; déclarer une portée n'active pas la capture (relectures MA48-1, MA48B-2).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { checkTableScopes } from '../../src/backend/modules/sync/scopes';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env.cleanup());

describe('portées déclarées sur un espace réel', () => {
  it('aucun problème ; tables de K toutes couvertes ; le module des réunions reste non capté', async () => {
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
    const k = new Set(['access', 'sync', 'meetings']);
    expect(report.unscoped.filter((u) => k.has(u.module))).toEqual([]);
    const meetings = BACKEND_MODULES.find((m) => m.id === 'meetings')!;
    expect(Object.keys(meetings.tableScopes ?? {}).sort()).toEqual(
      db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'meeting\\_%' ESCAPE '\\'`).map((r) => r.name).sort(),
    );
    expect(meetings.replication).toBeUndefined();
    const dispatcher = (app as unknown as { dispatcher: { uncapturedReason(m: string, p: unknown): string | null } }).dispatcher;
    expect(dispatcher.uncapturedReason('meetings.schedule', { projectId: 'p', title: 't' })).toBe('undeclared');
    expect(dispatcher.uncapturedReason('access.createRole', { name: 'r', permissions: [] })).toBeNull();
  });
});
