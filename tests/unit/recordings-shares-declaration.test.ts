/**
 * Chantier M, lot K-14 (docs/CONTRACTS.md §9.4 points 3 et 4) : migration `recordings.0006_shares` et déclaration du
 * module `recordings` (tables du partage, colonnes imposées sans texte ni titre, aucune clé étrangère vers une table
 * propre au poste, méthodes captées et lectures, file, genres d'historique propres au poste). Aucun gestionnaire
 * `recordingShares.*` n'est enregistré (condition d'ordre K14L-14) : vérifié aussi.
 */
import { describe, expect, it } from 'vitest';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { RECORDINGS_STATION_EVENT_KINDS } from '../../src/backend/modules/recordings';
import { RECORDING_SHARE_CAPTURED_METHODS, RECORDING_SHARE_QUEUE_ONLY_METHODS, RECORDING_SHARE_READ_METHODS } from '../../src/core/contracts/api/recordingShares';
import { SHARED_CONTENT_STATES, SHARED_COPY_STATES } from '../../src/core/contracts/capture';

const mod = BACKEND_MODULES.find((m) => m.id === 'recordings')!;
const rep = mod.replication!;
const shared = rep.sharedContent!;

function schema() {
  const db = new SqliteDb(':memory:');
  for (const m of BACKEND_MODULES) for (const migration of m.migrations) migration.up(db);
  const columns = (t: string) => db.all<{ name: string; notnull: number }>(`PRAGMA table_info("${t}")`);
  const fks = (t: string) => db.all<{ table: string }>(`PRAGMA foreign_key_list("${t}")`).map((f) => f.table);
  return { db, columns, fks };
}

describe('partage des transcriptions : tables et déclaration (lot K-14)', () => {
  it('tables répliquées et propres au poste déclarées ; contenu partagé et file conformes au §9.4', () => {
    expect([...(rep.replicatedTables ?? [])]).toEqual(['recording_shares', 'recording_share_authorizations', 'recording_share_grants']);
    expect(rep.stationTables).toEqual(expect.arrayContaining(['recording_share_contents', 'recording_share_outbox']));
    expect(shared).toEqual({
      sharesTable: 'recording_shares',
      methods: {
        publish: ['recordingShares.publish'],
        stop: ['recordingShares.stop', 'recordingShares.stopAsManager', 'recordingShares.flagConsentWithdrawn'],
        purge: ['recordingShares.purge', 'recordingShares.purgeAsManager', 'recordingShares.retire'],
      },
      contentTable: 'recording_share_contents',
      outboxTable: 'recording_share_outbox',
      outboxMethods: ['recordingShares.flagConsentWithdrawn', 'recordingShares.purge', 'recordingShares.retire'],
    });
    // Méthodes du contenu partagé et de la file : toutes captées ; « file seulement » dans la file.
    for (const m of [...shared.methods.publish, ...shared.methods.stop, ...shared.methods.purge, ...shared.outboxMethods]) expect(RECORDING_SHARE_CAPTURED_METHODS as readonly string[]).toContain(m);
    for (const m of RECORDING_SHARE_QUEUE_ONLY_METHODS) expect(shared.outboxMethods).toContain(m);
    expect(rep.uncapturedMethods).toEqual(['recordings.*', ...RECORDING_SHARE_READ_METHODS]);
    expect(rep.stationEventKinds).toEqual(['recording', 'recording_consent', 'recording_transcript', 'recording_retention', 'recording_capture']);
    expect(RECORDINGS_STATION_EVENT_KINDS).toEqual(rep.stationEventKinds);
  });

  it('colonnes imposées présentes ; aucune colonne de texte ou de titre dans les tables répliquées ; aucune clé vers une table propre au poste', () => {
    const { db, columns, fks } = schema();
    const shares = columns('recording_shares').map((c) => c.name);
    for (const c of ['id', 'project_id', 'kind', 'author_account_id', 'sha256', 'size', 'state', 'state_at', 'state_by_account_id', 'retention_due_at', 'retention_auto']) expect(shares, c).toContain(c);
    const content = columns('recording_share_contents').map((c) => c.name);
    for (const c of ['share_id', 'direction', 'account_id', 'project_id', 'kind', 'sha256', 'size', 'content', 'state', 'received_at', 'notice']) expect(content, c).toContain(c);
    expect(columns('recording_share_outbox').map((c) => c.name)).toEqual(['id', 'method', 'params', 'created_at', 'account_id', 'account_name']);
    const station = new Set(BACKEND_MODULES.flatMap((m) => m.replication?.stationTables ?? []));
    for (const t of rep.replicatedTables ?? []) {
      expect(columns(t).map((c) => c.name).filter((c) => /title|text|excerpt|transcript|summary/.test(c)), t).toEqual([]);
      // Ni date de la réunion ni date de l'enregistrement (R-46 D, MC31-M-1).
      expect(columns(t).map((c) => c.name).filter((c) => /meeting|recording_created/.test(c)), t).toEqual([]);
      expect(fks(t).filter((x) => station.has(x)), t).toEqual([]);
    }
    // États admis par les contraintes = états du contrat.
    const sql = (t: string) => db.get<{ sql: string }>("SELECT sql FROM sqlite_master WHERE name = ?", t)!.sql;
    for (const s of SHARED_CONTENT_STATES) expect(sql('recording_shares')).toContain(`'${s}'`);
    // `kind` sans contrainte (MC31-M-7) : `audio` viendra après C5 sans reconstruire la table répliquée.
    expect(sql('recording_shares')).not.toMatch(/CHECK \(kind/);
    expect(columns('recording_shares').map((c) => c.name)).toContain('covering_scope');
    for (const s of SHARED_COPY_STATES) expect(sql('recording_share_contents')).toContain(`'${s}'`);
    db.close();
  });

  it('aucun gestionnaire recordingShares.* enregistré avant le commit de contrat de K (K14L-14)', () => {
    const handlers = Object.keys(mod.createHandlers?.({} as never) ?? {});
    expect(handlers.filter((m) => m.startsWith('recordingShares.'))).toEqual([]);
  });
});
