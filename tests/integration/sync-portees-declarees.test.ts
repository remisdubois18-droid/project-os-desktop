/**
 * R-48, lot L0 : portées déclarées par les modules de K (accès, synchronisation, réunions) contrôlées contre le schéma
 * réel de l'espace ; déclarer une portée n'active pas la capture (relectures MA48-1, MA48B-2). Lot L4.4 : le module
 * des réunions déclare désormais sa réplication (ses sept tables, `meeting_attachments` en fichiers gérés).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { checkTableScopes } from '../../src/backend/modules/sync/scopes';
import { testEnv, type TestEnv } from '../helpers/backend';
import { dispatcherOf } from '../helpers/backend-internals';

let env: TestEnv;
afterEach(() => env.cleanup());

describe('portées déclarées sur un espace réel', () => {
  it('aucun problème ; tables de K toutes couvertes ; réplication des réunions déclarée (L4.4)', async () => {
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
    // Les tables propres au poste (C1 : choix du compte rendu, repères de point) n'ont jamais de portée : elles sont exclues.
    const stationOfMeetings = new Set(meetings.replication?.stationTables ?? []);
    expect(Object.keys(meetings.tableScopes ?? {}).sort()).toEqual(
      db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'meeting\\_%' ESCAPE '\\'`).map((r) => r.name).filter((n) => !stationOfMeetings.has(n)).sort(),
    );
    // Réplication déclarée (L4.4) : les sept tables `meeting_*`, pièces jointes en fichiers gérés.
    expect([...(meetings.replication?.replicatedTables ?? [])]).toEqual([
      'meeting_details',
      'meeting_agenda',
      'meeting_participants',
      'meeting_attachments',
      'meeting_proposals',
      'meeting_minutes_drafts',
      'meeting_minutes',
    ]);
    // Fichiers gérés (L4.7) : la colonne `project_id` (meetings.0003) porte la clé (empreinte, projet) du contenu.
    expect(meetings.replication?.managedFiles).toEqual([{ table: 'meeting_attachments', pathColumn: 'relative_path', sha256Column: 'sha256', sizeColumn: 'size', projectColumn: 'project_id' }]);
    const dispatcher = dispatcherOf(app);
    // Captée désormais (L4.4) ; `addAttachment` garde le motif « chemin local » (`sourcePath`) pour sa forme de
    // premier niveau ; la forme transportée `fileRef` + `projectId` est capturée (L4.7) — jamais un chemin local.
    expect(dispatcher.uncapturedReason('meetings.schedule', { projectId: 'p', title: 't' })).toBeNull();
    expect(dispatcher.uncapturedReason('meetings.addAttachment', { meetingId: 'm', sourcePath: 'C:\\x.txt' })).toBe('local-path');
    expect(
      dispatcher.uncapturedReason('meetings.addAttachment', {
        meetingId: 'm',
        fileRef: { sha256: 'a'.repeat(64), size: 3, fileName: 'x.txt' },
        projectId: 'p',
      }),
    ).toBeNull();
    expect(dispatcher.uncapturedReason('access.createRole', { name: 'r', permissions: [] })).toBeNull();
  });
});
