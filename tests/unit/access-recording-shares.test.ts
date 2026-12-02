/**
 * Lot K-14, commit de contrat seul (CONTRACTS.md §9.3 point 1) : précisions d'accès des 16 méthodes
 * `recordingShares.*` **figées sur le §9.5** (liste de M), méthodes ajoutées par K (`sync.contentDeliveries`,
 * `access.projectReaderCount`), constantes du protocole des contenus (410, en-têtes, motifs du refus d'un jeton) et
 * table reproduite du relevé des numéros d'historique retirés.
 */
import { describe, expect, it } from 'vitest';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { RECORDING_SHARE_CAPTURED_METHODS, RECORDING_SHARE_READ_METHODS } from '../../src/core/contracts/api/recordingShares';
import { SHARED_CONTENT_STATES } from '../../src/core/contracts/capture';
import { buildRules, decide, profileGrants, type AccessState } from '../../src/core/access';
import {
  CONTENT_ERROR_CODES,
  CONTENT_GONE_CODES,
  CONTENT_GONE_STATUS,
  FORBIDDEN_REASONS,
  POS_DELIVERIES_HEADER,
  POS_ERROR_HEADER,
  POS_REASON_HEADER,
  pointErrorBodySchema,
} from '../../src/core/sync/protocol';
import { syncModule } from '../../src/backend/modules/sync';
import { retiredStationEventRanges } from '../../src/backend/modules/sync/station';

const RULES = buildRules(API_MODULE_PARAMS);

/**
 * §9.5 de `docs/CONTRACTS.md` : nature, forme de la cible et « toute portée » (`anyScope`, revue MC31-K14C-10) de chaque
 * méthode ; `flagConsentWithdrawn` en lecture comme `retire` (MC31-K14C-3).
 */
const SECTION_9_5: Record<string, [nature: string, target: string, anyScope?: true]> = {
  'recordingShares.setAuthorization': ['admin', 'workspace'],
  'recordingShares.decideGrant': ['admin', 'workspace'],
  'recordingShares.stopAsManager': ['admin', 'workspace'],
  'recordingShares.setAutoRetention': ['admin', 'workspace'],
  'recordingShares.retireNow': ['admin', 'workspace'],
  'recordingShares.purgeAsManager': ['admin', 'workspace'],
  'recordingShares.requestGrant': ['write', 'project'],
  'recordingShares.publish': ['write', 'project'],
  'recordingShares.publishProposals': ['write', 'project'],
  'recordingShares.stop': ['write', 'moduleEntity'],
  'recordingShares.purge': ['write', 'moduleEntity'],
  'recordingShares.flagConsentWithdrawn': ['read', 'moduleEntity'],
  'recordingShares.retire': ['read', 'moduleEntity'],
  'recordingShares.autoRetention': ['read', 'workspace', true],
  'recordingShares.authorization': ['read', 'workspace', true],
  'recordingShares.grants': ['read', 'workspace', true],
  'recordingShares.list': ['read', 'optionalProject', true],
  'recordingShares.received': ['read', 'optionalProject', true],
  'recordingShares.content': ['read', 'moduleEntity'],
  'recordingShares.copyFile': ['read', 'moduleEntity'],
  'recordingShares.preview': ['write', 'moduleEntity'],
};

describe('K-14 §9.5 : précisions d’accès des méthodes `recordingShares.*`', () => {
  it('les 21 méthodes du contrat sont précisées par K, comme au §9.5 (jamais la règle par défaut, jamais « toujours »)', () => {
    const methods = [...RECORDING_SHARE_CAPTURED_METHODS, ...RECORDING_SHARE_READ_METHODS].sort();
    expect(methods, '21 méthodes du contrat (16 + autoRetention, retireNow, setAutoRetention — ADK9-7 ; publishProposals — EC-54 ; copyFile — CH-P2)').toEqual(Object.keys(SECTION_9_5).sort());
    for (const m of methods) {
      const r = RULES.get(m)!;
      expect(r.status, m).toBe('precise');
      const [nature, target, anyScope] = SECTION_9_5[m]!;
      expect([r.nature, r.target.kind, r.anyScope === true], m).toEqual([nature, target, anyScope === true]);
      expect(r.group, m).toBe('recordings');
    }
  });

  it('cible d’un partage, d’une demande ou d’un enregistrement : celle que le module résout (projet de la ligne)', () => {
    expect(RULES.get('recordingShares.stop')!.target).toEqual({ kind: 'moduleEntity', param: 'shareId' });
    expect(RULES.get('recordingShares.content')!.target).toEqual({ kind: 'moduleEntity', param: 'shareId' });
    expect(RULES.get('recordingShares.preview')!.target).toEqual({ kind: 'moduleEntity', param: 'recordingId' });
    expect(RULES.get('recordingShares.publish')!.target).toEqual({ kind: 'project', param: 'projectId' });
  });

  it('méthodes « file seulement » : dites dans la précision', () => {
    for (const m of ['recordingShares.flagConsentWithdrawn', 'recordingShares.retire']) expect(RULES.get(m)!.note, m).toMatch(/file du poste seulement/);
  });
});

describe('K-14 : méthodes ajoutées par K', () => {
  it('`sync.contentDeliveries` (lecture du projet) et `access.projectReaderCount` (lecture du projet) précisées', () => {
    expect(RULES.get('sync.contentDeliveries')).toMatchObject({ nature: 'read', status: 'precise', target: { kind: 'project' } });
    expect(RULES.get('access.projectReaderCount')).toMatchObject({ nature: 'read', status: 'precise', target: { kind: 'project' } });
  });
});

describe('K-14 : protocole des contenus (§9.1 point 6, K14-2)', () => {
  it('410 d’après l’état de la ligne : chaque état retiré a son code, `active` jamais', () => {
    expect(CONTENT_GONE_STATUS).toBe(410);
    expect(Object.keys(CONTENT_GONE_CODES).sort()).toEqual(SHARED_CONTENT_STATES.filter((s) => s !== 'active').sort());
    expect(CONTENT_GONE_CODES).toEqual({ stopped: 'share_stopped', consent_withdrawn: 'share_stopped', purged: 'share_purged', retired: 'share_purged' });
    for (const c of Object.values(CONTENT_GONE_CODES)) expect(CONTENT_ERROR_CODES).toContain(c);
  });

  it('en-têtes et motifs du refus d’un jeton ; corps d’erreur ancien toujours lu', () => {
    expect([POS_ERROR_HEADER, POS_REASON_HEADER, POS_DELIVERIES_HEADER]).toEqual(['x-pos-error', 'x-pos-reason', 'x-pos-deliveries']);
    // `token_expired` (CH-97) : ajout au motif du refus `forbidden`, sans changer le code.
    expect([...FORBIDDEN_REASONS]).toEqual(['token_refused', 'account_disabled', 'token_expired']);
    expect(pointErrorBodySchema.safeParse({ error: 'forbidden', message: 'Jeton refusé.' }).success).toBe(true);
    expect(pointErrorBodySchema.safeParse({ error: 'forbidden', message: 'Jeton refusé.', reason: 'token_refused' }).success).toBe(true);
    // MC31-K14C-5 : motif inconnu accepté (ajout, §9.2), lu comme un refus `forbidden` ordinaire.
    expect(pointErrorBodySchema.safeParse({ error: 'forbidden', message: 'x', reason: 'autre' }).success).toBe(true);
    expect(FORBIDDEN_REASONS).not.toContain('autre');
  });
});

describe('K-14 : relevé des numéros d’historique retirés (§9.1 point 8, K14L-2)', () => {
  it('table de K reproduite (ni répliquée ni propre au poste)', () => {
    const rep = syncModule.replication!;
    expect(rep.reproducedTables).toEqual(['sync_station_event_ranges']);
    expect(rep.stationTables).not.toContain('sync_station_event_ranges');
    expect(rep.replicatedTables ?? []).not.toContain('sync_station_event_ranges');
  });

  it('fonction de lecture exportée : plages dans l’ordre, sans contenu ; vide si la table manque', () => {
    const rows = [{ first_seq: 4, last_seq: 9, count: 3, context: 'initial-state', removed_at: '2026-10-02T12:00:00.000Z' }];
    expect(retiredStationEventRanges({ all: <T>() => rows as T[] })).toEqual([{ first: 4, last: 9, count: 3, context: 'initial-state', removedAt: '2026-10-02T12:00:00.000Z' }]);
    expect(retiredStationEventRanges({ all: () => { throw new Error('no such table: sync_station_event_ranges'); } })).toEqual([]);
    // MC31-K14C-11 : toute autre erreur remonte (jamais des lacunes inventées).
    expect(() => retiredStationEventRanges({ all: () => { throw new Error('database disk image is malformed'); } })).toThrow(/malformed/);
    // MC32-K-4 (Y6) : une colonne absente n'est pas une table absente.
    expect(() => retiredStationEventRanges({ all: () => { throw new Error('no such column: last_seq'); } })).toThrow(/no such column/);
  });
});

describe('MC31-K14C-3 : retrait d’accord par un auteur réduit à la lecture', () => {
  it('`flagConsentWithdrawn` accordé par la lecture du projet du partage ; jamais sans droit sur le projet', () => {
    const rule = RULES.get('recordingShares.flagConsentWithdrawn')!;
    const account = { id: 'a', name: 'Auteur', active: true, note: '', createdAt: '', createdBy: '', rev: 1 };
    const state = (perms: AccessState['roles'][number]['permissions']): AccessState => {
      const roles: AccessState['roles'] = [{ id: 'r', name: 'Rôle', description: '', permissions: perms, fromPreset: null, createdAt: '', rev: 1 }];
      const assignments: AccessState['assignments'] = [{ id: 'as', accountId: 'a', roleId: 'r', scope: { kind: 'workspace' }, createdAt: '', createdBy: '' }];
      // S3a-1b : champ obligatoire, toujours calculé.
      return { accounts: [account], roles, assignments, profileGrants: profileGrants([account], roles, assignments, []) };
    };
    const allowed = (perms: AccessState['roles'][number]['permissions'], projectId: string) =>
      decide({ rule, target: { projectId }, account, state: state(perms), projectName: (id) => id }).allowed;
    const readP = [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: 'P' } }] as AccessState['roles'][number]['permissions'];
    expect(allowed(readP, 'P')).toBe(true);
    expect(allowed(readP, 'Q')).toBe(false);
    expect(allowed([], 'P')).toBe(false);
  });
});
