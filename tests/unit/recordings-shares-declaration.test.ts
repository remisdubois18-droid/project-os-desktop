/**
 * Chantier M, lot K-14 (docs/CONTRACTS.md §9.4 points 3 et 4) : migration `recordings.0006_shares` et déclaration du
 * module `recordings` (tables du partage, colonnes imposées sans texte ni titre, aucune clé étrangère vers une table
 * propre au poste, méthodes captées et lectures, file, genres d'historique propres au poste). Gestionnaires
 * `recordingShares.*` enregistrés par le module `recordings` (après le commit de contrat de K, K14L-14).
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { SqliteDb } from '../../src/backend/db/sqlite';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { RECORDINGS_STATION_EVENT_KINDS } from '../../src/backend/modules/recordings';
import {
  RECORDING_SHARE_AUDIO_ENVELOPE_MAX_BYTES,
  RECORDING_SHARE_CAPTURED_METHODS,
  RECORDING_SHARE_DATE_PATTERN,
  RECORDING_SHARE_QUEUE_ONLY_METHODS,
  RECORDING_SHARE_READ_METHODS,
  RECORDING_SHARE_TIMESTAMP_PATTERN,
  recordingSharesParams,
} from '../../src/core/contracts/api/recordingShares';
import { SHARED_CONTENT_STATES, SHARED_COPY_STATES } from '../../src/core/contracts/capture';

const mod = BACKEND_MODULES.find((m) => m.id === 'recordings')!;
const rep = mod.replication!;
const shared = rep.sharedContent!;

/**
 * Colonnes des tables répliquées, **liste fermée** (MC32-M-6) : une colonne nouvelle, quel que soit son nom (une date
 * sous un autre nom, `recorded_on`…), fait échouer le test et passe par une revue. Dates admises : état, échéance,
 * création, autorisation, demande, décision ; ni date de réunion ni date d'enregistrement (R-46 D, §9.1 point 1).
 */
const REPLICATED_COLUMNS: Record<string, string[]> = {
  recording_shares: [
    'id', 'project_id', 'kind', 'author_account_id', 'sha256', 'size', 'state', 'state_at', 'state_by_account_id',
    'retention_due_at', 'retention_auto', 'recording_id', 'version', 'covering_scope', 'authorization_ref',
    'retention_days', 'retention_justification', 'created_at',
  ],
  recording_share_authorizations: ['id', 'future_active', 'future_since', 'past_active', 'past_since', 'set_at', 'set_by_account_id'],
  recording_share_grants: ['id', 'recording_id', 'meeting_id', 'project_id', 'requested_by_account_id', 'requested_at', 'state', 'decided_by_account_id', 'decided_at'],
  recording_share_auto_retention: ['id', 'enabled', 'set_at', 'set_by_account_id'],
};

/**
 * Chemins des paramètres captés **typés** date ou heure (motifs du contrat), quel que soit leur nom (MC32-M-6) : seule
 * l'échéance de la conservation est admise.
 */
function datedPaths(schema: unknown, path = '', out: string[] = [], depth = 0): string[] {
  const def = (schema as { _zod?: { def?: Record<string, unknown> } } | undefined)?._zod?.def;
  if (!def || depth > 12) return out;
  const next = (s: unknown, p: string) => datedPaths(s, p, out, depth + 1);
  if (def.type === 'object') for (const [k, v] of Object.entries((def.shape as Record<string, unknown>) ?? {})) next(v, path ? `${path}.${k}` : k);
  else if (def.type === 'array') next(def.element, `${path}[]`);
  else if (def.type === 'union') for (const o of (def.options as unknown[]) ?? []) next(o, path);
  else if (def.type === 'pipe') next(def.in, path);
  else if (def.type === 'string') {
    const dated = new Set([RECORDING_SHARE_DATE_PATTERN.source, RECORDING_SHARE_TIMESTAMP_PATTERN.source]);
    const checks = ((def.checks as { _zod: { def: { check: string; format?: string; pattern?: RegExp } } }[]) ?? []).map((c) => c._zod.def);
    // Toute contrainte de motif qui reconnaît une date ou une heure, même écrite autrement que les motifs du contrat.
    if (checks.some((c) => c.check === 'string_format' && c.pattern && (dated.has(c.pattern.source) || c.pattern.test('2026-10-01') || c.pattern.test('2026-10-01T09:30:00Z')))) out.push(path);
  } else if (def.innerType) next(def.innerType, path);
  return out;
}

/**
 * Chemins des paramètres captés, **liste fermée** (MC33-M-2) : tout paramètre nouveau, quel que soit son type (une heure
 * en nombre, `recordedAtMs`…), fait échouer le test et passe par une revue (les paramètres partent dans `sync_ops`).
 */
const CAPTURED_PATHS: Record<string, string[]> = {
  'recordingShares.setAuthorization': ['future', 'past', 'futureSince', 'pastSince'],
  'recordingShares.setAutoRetention': ['enabled'],
  'recordingShares.requestGrant': ['recordingId', 'projectId', 'meetingId'],
  'recordingShares.decideGrant': ['grantId', 'accepted'],
  'recordingShares.publish': [
    'recordingId', 'projectId', 'kind', 'version', 'sizeBytes', 'contentSha256', 'coveringScope', 'authorizationRef', 'authorAccountId',
    'retention', 'retention.durationDays', 'retention.justification', 'retention.dueAt', 'retention.automatic',
  ],
  'recordingShares.stop': ['shareId'],
  'recordingShares.stopAsManager': ['shareId'],
  'recordingShares.purge': ['shareId'],
  'recordingShares.purgeAsManager': ['shareId'],
  'recordingShares.flagConsentWithdrawn': ['shareId'],
  'recordingShares.retire': ['shareId'],
  // EC-54 : titre et champs des propositions partent dans `sync_ops` — données d'équipe (la citation et le texte de la
  // transcription restent sur le poste : `recording_excerpts`, `drafts` propres au poste).
  'recordingShares.publishProposals': [
    'extractionId', 'projectId', 'proposals', 'proposals[].proposalId', 'proposals[].targetTypeKey',
    'proposals[].payload', 'proposals[].payload.title', 'proposals[].payload.fields',
  ],
};

/** Tous les chemins de clés d'un schéma (objets, listes, unions, options, enveloppes). */
function allPaths(schema: unknown, path = '', out: string[] = [], depth = 0): string[] {
  const def = (schema as { _zod?: { def?: Record<string, unknown> } } | undefined)?._zod?.def;
  if (!def || depth > 12) return out;
  const next = (s: unknown, p: string) => allPaths(s, p, out, depth + 1);
  if (def.type === 'object') {
    for (const [k, v] of Object.entries((def.shape as Record<string, unknown>) ?? {})) {
      const p = path ? `${path}.${k}` : k;
      out.push(p);
      next(v, p);
    }
  } else if (def.type === 'array') next(def.element, `${path}[]`);
  else if (def.type === 'union') for (const o of (def.options as unknown[]) ?? []) next(o, path);
  else if (def.type === 'pipe') next(def.in, path);
  else if (def.innerType) next(def.innerType, path);
  else if (def.schema) next(def.schema, path);
  return out;
}

function schema() {
  const db = new SqliteDb(':memory:');
  for (const m of BACKEND_MODULES) for (const migration of m.migrations) migration.up(db);
  const columns = (t: string) => db.all<{ name: string; notnull: number }>(`PRAGMA table_info("${t}")`);
  const fks = (t: string) => db.all<{ table: string }>(`PRAGMA foreign_key_list("${t}")`).map((f) => f.table);
  return { db, columns, fks };
}

describe('partage des transcriptions : tables et déclaration (lot K-14)', () => {
  it('tables répliquées et propres au poste déclarées ; contenu partagé et file conformes au §9.4', () => {
    expect([...(rep.replicatedTables ?? [])]).toEqual(['recording_shares', 'recording_share_authorizations', 'recording_share_grants', 'recording_share_auto_retention']);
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
      // Borne producteur portée à l'enveloppe audio (CH-P2) ; la borne par sorte reste imposée dans `publish`.
      maxContentBytes: RECORDING_SHARE_AUDIO_ENVELOPE_MAX_BYTES,
    });
    // Méthodes du contenu partagé et de la file : toutes captées ; « file seulement » dans la file.
    for (const m of [...shared.methods.publish, ...shared.methods.stop, ...shared.methods.purge, ...shared.outboxMethods]) expect(RECORDING_SHARE_CAPTURED_METHODS as readonly string[]).toContain(m);
    for (const m of RECORDING_SHARE_QUEUE_ONLY_METHODS) expect(shared.outboxMethods).toContain(m);
    expect(rep.uncapturedMethods).toEqual(['recordings.*', ...RECORDING_SHARE_READ_METHODS]);
    expect(rep.stationEventKinds).toEqual(['recording', 'recording_consent', 'recording_transcript', 'recording_retention', 'recording_capture', 'recording_share_gap']);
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
      // Ni date de la réunion ni date de l'enregistrement (R-46 D, MC31-M-1) : liste fermée des colonnes (MC32-M-6).
      expect(columns(t).map((c) => c.name), t).toEqual(REPLICATED_COLUMNS[t]);
      expect(columns(t).map((c) => c.name).filter((c) => /meeting_(?!id$)|recording_created/.test(c)), t).toEqual([]);
      expect(fks(t).filter((x) => station.has(x)), t).toEqual([]);
    }
    const sql = (t: string) => db.get<{ sql: string }>("SELECT sql FROM sqlite_master WHERE name = ?", t)!.sql;
    // Aucune contrainte `CHECK` à liste de valeurs dans une table répliquée (§9.1 point 1 ; MC31-M-7, MC32-M-4,
    // MC33-M-3) : `kind`, `covering_scope`, `state` validés par le contrat ; seuls des `CHECK` de bornes ou de booléens.
    for (const t of rep.replicatedTables ?? []) expect(sql(t), t).not.toMatch(/CHECK \(\w+ IN \('/);
    expect(sql('recording_shares')).not.toMatch(/CHECK \((kind|covering_scope|state)/);
    expect(sql('recording_share_grants')).not.toMatch(/CHECK \(state/);
    // États validés par le contrat (schémas des formes rendues et de la sortie des gestionnaires) : ceux de K.
    expect([...SHARED_CONTENT_STATES]).toEqual(['active', 'stopped', 'consent_withdrawn', 'purged', 'retired']);
    // Table propre au poste (copies) : liste des états gardée (aucune concordance entre postes).
    for (const s of SHARED_COPY_STATES) expect(sql('recording_share_contents')).toContain(`'${s}'`);
    db.close();
  });

  it('tables répliquées : une valeur inconnue (`kind`, `covering_scope`, `state`) est acceptée par le schéma, quelle que soit l’écriture du SQL (MC34-MG-1)', () => {
    const { db } = schema();
    const t = '2026-10-02T00:00:00.000Z';
    // Clés étrangères suspendues : seul le comportement des contraintes de valeur est éprouvé ici.
    db.exec('PRAGMA foreign_keys = OFF');
    expect(() =>
      db.run(
        `INSERT INTO recording_shares (id, project_id, kind, author_account_id, sha256, size, state, state_at, state_by_account_id, retention_auto, recording_id, version, covering_scope, authorization_ref, created_at)
         VALUES ('s1', 'p1', 'zz_nouvelle', 'acc', ?, 1, 'zz_nouvelle', ?, 'acc', 0, 'r1', 1, 'zz_nouvelle', 'a1', ?)`,
        'a'.repeat(64),
        t,
        t,
      ),
    ).not.toThrow();
    expect(() =>
      db.run("INSERT INTO recording_share_grants (id, recording_id, meeting_id, project_id, requested_by_account_id, requested_at, state) VALUES ('g1', 'r1', 'm1', 'p1', 'acc', ?, 'zz_nouvelle')", t),
    ).not.toThrow();
    expect(db.get<{ n: number }>("SELECT COUNT(*) AS n FROM recording_shares WHERE state = 'zz_nouvelle' AND kind = 'zz_nouvelle' AND covering_scope = 'zz_nouvelle'")!.n).toBe(1);
    db.close();
  });

  it('paramètres captés : liste fermée des chemins de chaque méthode, tout type compris (MC33-M-2)', () => {
    const paths = Object.fromEntries(RECORDING_SHARE_CAPTURED_METHODS.map((m) => [m, allPaths(recordingSharesParams[m])]));
    expect(paths).toEqual(CAPTURED_PATHS);
    // Témoin : un nombre ajouté (heure en millisecondes) change la liste.
    expect(allPaths(z.strictObject({ recordedAtMs: z.number().int().optional(), shareId: z.string() }))).toEqual(['recordedAtMs', 'shareId']);
  });

  it('paramètres captés : aucune date ni heure hors de l’échéance de conservation et des dates d’effet d’un réglage, quel que soit le nom (MC32-M-6, MC35-M-2)', () => {
    const dated = RECORDING_SHARE_CAPTURED_METHODS.flatMap((m) => datedPaths(recordingSharesParams[m]).map((p) => `${m}:${p}`));
    // Dates admises : l'échéance de conservation et les dates d'effet d'un réglage (dates d'état, MC35-M-2).
    expect(dated).toEqual(['recordingShares.setAuthorization:futureSince', 'recordingShares.setAuthorization:pastSince', 'recordingShares.publish:retention.dueAt']);
    // Témoin : une heure sous un autre nom, une date écrite avec un autre motif.
    expect(datedPaths(z.strictObject({ recordedAt: z.string().regex(RECORDING_SHARE_TIMESTAMP_PATTERN).optional(), jour: z.string().regex(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/), id: z.string().max(64) }))).toEqual(['recordedAt', 'jour']);
  });

  it('gestionnaires recordingShares.* enregistrés par le module recordings : exactement les 20 méthodes du contrat (§9.4 point 5)', () => {
    const handlers = Object.keys(mod.createHandlers?.({} as never) ?? {});
    expect(handlers.filter((m) => m.startsWith('recordingShares.')).sort()).toEqual([...RECORDING_SHARE_CAPTURED_METHODS, ...RECORDING_SHARE_READ_METHODS].sort());
  });
});
