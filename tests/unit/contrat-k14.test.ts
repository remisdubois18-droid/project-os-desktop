/**
 * Lot de contrat unique K-14 (coordination, 2026-10-02 ; revue `2026-10-02-revue-ADR-K8-r4.md` et ses suites ;
 * `docs/CONTRACTS.md` §9) — partage des transcriptions entre postes : squelette `recordingShares.*` (formes, bornes,
 * aucun texte ni titre dans les opérations, une seule règle d'identifiants), constantes, états communs, enveloppe
 * stricte du contenu, refus par défaut tant que K n'a pas écrit les précisions d'accès (K14-16), méthodes livrées
 * par M refusées en mode individuel sans rien écrire (moment C MC34, M-14 ; auparavant « non livrées »), capture hors
 * de `recordings.*`, et exécution d'un élément de file comme appel de premier niveau (K14-8) avec les moyens existants
 * du noyau.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { API_MODULE_PARAMS, API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import {
  RECORDING_SHARE_AUDIO_ENVELOPE_MAX_BYTES,
  RECORDING_SHARE_AUDIO_MAX_BYTES,
  RECORDING_SHARE_CAPTURED_METHODS,
  RECORDING_SHARE_DATE_PATTERN,
  RECORDING_SHARE_ENVELOPE_FORMAT,
  RECORDING_SHARE_KINDS,
  RECORDING_SHARE_QUEUE_ONLY_METHODS,
  RECORDING_SHARE_READ_METHODS,
  RECORDING_SHARE_REFUSALS,
  RECORDING_SHARE_TIMESTAMP_PATTERN,
  UNSHARED_RECORDING_MENTION,
  decodeRecordingShareEnvelope,
  encodeRecordingShareAudioEnvelope,
  encodeRecordingShareEnvelope,
  recordingSharesParams,
  type RecordingShareAudioHeader,
  type RecordingShareTranscriptEnvelope,
} from '../../src/core/contracts/api/recordingShares';
import {
  SHARED_CONTENT_STATES,
  SHARED_CONTENT_STATE_EFFECTS,
  SHARED_COPY_STATES,
  SHA256_HEX,
  matchesMethodPattern,
  outboxCallMatches,
} from '../../src/core/contracts/capture';
import { SHARED_CONTENT_MAX_BYTES } from '../../src/core/sync/protocol';
import { idSchema } from '../../src/core/contracts/api/common';
import type { AccessAccount, AccessPermission, AccessRole, AccessAssignment } from '../../src/core/contracts/api/access';
import { WORKSPACE_TARGET, buildRules, decide, profileGrants, type AccessState } from '../../src/core/access';
import { ApiDispatcher } from '../../src/backend/api/dispatcher';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { CaptureCallEnd, CaptureTransaction, ModuleContext } from '../../src/backend/modules/types';
import { testEnv, type TestEnv } from '../helpers/backend';

const METHODS = Object.keys(recordingSharesParams).sort();
const SHA = '0123456789abcdef'.repeat(4);
const parse = (method: string, params: unknown) => API_PARAM_SCHEMAS[method]!.safeParse(params).success;
const retention = { durationDays: 30, justification: 'Durée de la réunion de suivi.', dueAt: '2026-11-01T00:00:00Z', automatic: false };
const publish = {
  recordingId: 'rec-1',
  projectId: 'p1',
  kind: 'transcript',
  version: 2,
  sizeBytes: 1200,
  contentSha256: SHA,
  coveringScope: 'future',
  authorizationRef: 'auth-1',
  authorAccountId: 'acc-1',
  retention,
};

describe('K-14 : clé de l’API et répartition des méthodes', () => {
  it('clé `recordingShares` de l’index ; préfixe = module ; hors du motif `recordings.*`', () => {
    expect(API_MODULE_PARAMS.recordingShares).toBe(recordingSharesParams);
    for (const m of METHODS) {
      expect(m.startsWith('recordingShares.'), m).toBe(true);
      expect(API_PARAM_SCHEMAS[m], m).toBeDefined();
      expect(matchesMethodPattern(m, ['recordings.*']), m).toBe(false);
    }
  });

  it('captées et lectures : partition exacte ; « file seulement » parmi les captées', () => {
    const captured = [...RECORDING_SHARE_CAPTURED_METHODS];
    const reads = [...RECORDING_SHARE_READ_METHODS];
    expect([...captured, ...reads].sort()).toEqual(METHODS);
    expect(captured.filter((m) => (reads as string[]).includes(m))).toEqual([]);
    expect([...RECORDING_SHARE_QUEUE_ONLY_METHODS]).toEqual(['recordingShares.flagConsentWithdrawn', 'recordingShares.retire']);
    for (const m of RECORDING_SHARE_QUEUE_ONLY_METHODS) expect(captured as string[], m).toContain(m);
    // EC-54 livré par la coordination : `publishProposals` est capté, dans la partition ci-dessus.
    expect(METHODS).toContain('recordingShares.publishProposals');
    expect(captured as string[]).toContain('recordingShares.publishProposals');
  });
});

/** Chemins de toutes les clés des paramètres (objets, listes, unions, options). */
function deepKeys(schema: unknown, path = '', out: string[] = [], depth = 0): string[] {
  const def = (schema as { _zod?: { def?: Record<string, unknown> } } | undefined)?._zod?.def;
  if (!def || depth > 12) return out;
  const next = (s: unknown, p: string) => deepKeys(s, p, out, depth + 1);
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
  return out;
}

/** Formats admis d'une chaîne captée autre qu'un identifiant (motifs de date, d'heure et d'empreinte). */
const ALLOWED_PATTERNS = new Set([RECORDING_SHARE_DATE_PATTERN.source, RECORDING_SHARE_TIMESTAMP_PATTERN.source, SHA256_HEX.source]);
/** Seul texte libre admis dans une opération (R-31 ; EC-54 : contenu d'une proposition publiée — donnée d'équipe). */
const FREE_TEXT_ALLOWED = new Set(['retention.justification', 'proposals[].targetTypeKey', 'proposals[].payload.title', 'proposals[].payload.fields']);

/**
 * Chaînes et valeurs libres des paramètres (K14L-5) : chemins des chaînes qui ne sont ni un identifiant (64 caractères au
 * plus), ni un format admis, ni le texte libre admis ; et des valeurs non typées (`unknown`, `any`, dictionnaire).
 */
function freeStrings(schema: unknown, path = '', out: string[] = [], depth = 0): string[] {
  // Identifiant reconnu par identité avec `idSchema` (`.optional()` garde le même nœud intérieur), jamais par sa seule
  // longueur : un titre court tient aussi en 64 caractères (K14V-3).
  if (schema === idSchema) return out;
  const def = (schema as { _zod?: { def?: Record<string, unknown> } } | undefined)?._zod?.def;
  if (!def || depth > 12) return out;
  const next = (s: unknown, p: string) => freeStrings(s, p, out, depth + 1);
  switch (def.type) {
    case 'object':
      for (const [k, v] of Object.entries((def.shape as Record<string, unknown>) ?? {})) next(v, path ? `${path}.${k}` : k);
      break;
    case 'array':
      next(def.element, `${path}[]`);
      break;
    case 'union':
      for (const o of (def.options as unknown[]) ?? []) next(o, path);
      break;
    case 'pipe':
      next(def.in, path);
      break;
    case 'string': {
      const checks = ((def.checks as { _zod: { def: { check: string; maximum?: number; format?: string; pattern?: RegExp } } }[]) ?? []).map((c) => c._zod.def);
      const max = checks.find((c) => c.check === 'max_length')?.maximum;
      const formatted = checks.some((c) => c.check === 'string_format' && c.format === 'regex' && ALLOWED_PATTERNS.has(c.pattern!.source));
      if (!formatted && !(FREE_TEXT_ALLOWED.has(path) && max !== undefined && max <= 2000)) out.push(path);
      break;
    }
    case 'number':
    case 'boolean':
    case 'enum':
    case 'literal':
    case 'null':
    case 'undefined':
      break;
    default:
      if (def.innerType) next(def.innerType, path);
      else if (!FREE_TEXT_ALLOWED.has(path)) out.push(path);
  }
  return out;
}

/** Noms de paramètres qui porteraient du texte ou un titre (règle « aucun texte dans les paramètres d'une opération »). */
const TEXT_KEY = /^(title|meetingTitle|text|content|excerpt|transcript|transcriptText|segments|notes|summary)$/i;

describe('K-14 : schémas des opérations captées', () => {
  it('aucun texte ni titre dans les paramètres captés (K14-12) ; aucun identifiant de création en paramètre (K14-13)', () => {
    for (const m of RECORDING_SHARE_CAPTURED_METHODS) {
      const keys = deepKeys(API_PARAM_SCHEMAS[m]);
      const textual = keys.filter((k) => TEXT_KEY.test(k.split(/[.[\]]+/).filter(Boolean).pop()!));
      // EC-54 (conception §EC-54 de M) : `payload.title` est le titre de la **proposition publiée** — donnée d'équipe
      // répliquée par nature (une proposition à valider), jamais le titre de la réunion ni le texte de la transcription.
      const allowed = m === 'recordingShares.publishProposals' ? ['proposals[].payload.title'] : [];
      expect(textual.filter((k) => !allowed.includes(k)), m).toEqual([]);
    }
    expect(deepKeys(API_PARAM_SCHEMAS['recordingShares.publish'])).not.toContain('shareId');
    expect(deepKeys(API_PARAM_SCHEMAS['recordingShares.requestGrant'])).not.toContain('grantId');
    // Le garde-fou voit un paramètre de texte (témoin).
    expect(TEXT_KEY.test('meetingTitle') && TEXT_KEY.test('text') && !TEXT_KEY.test('contentSha256')).toBe(true);
  });

  it('garde-fou par type (K14L-5) : toute chaîne captée est un identifiant, une date, une heure, une empreinte, une énumération, ou `retention.justification`', () => {
    for (const m of RECORDING_SHARE_CAPTURED_METHODS) expect(freeStrings(API_PARAM_SCHEMAS[m]), m).toEqual([]);
    // Témoins : texte libre, chaîne non bornée, valeur quelconque, dictionnaire ; la justification ailleurs qu'à sa place.
    const witness = z.strictObject({
      shareId: idSchema,
      autreId: idSchema.optional(),
      meetingLabel: z.string().max(60),
      subject: z.string(),
      note: z.string().max(65),
      motif: z.string().regex(/^.+$/),
      libre: z.unknown(),
      dico: z.record(z.string(), z.string()),
      autre: z.strictObject({ justification: z.string().max(2000) }),
      retention: z.strictObject({ justification: z.string().max(2000) }),
    });
    expect(freeStrings(witness)).toEqual(['meetingLabel', 'subject', 'note', 'motif', 'libre', 'dico', 'autre.justification']);
  });

  it('publish : forme acceptée ; titre, texte, identifiant, octets audio et champs inconnus refusés', () => {
    expect(parse('recordingShares.publish', publish)).toBe(true);
    expect(parse('recordingShares.publish', { ...publish, coveringScope: 'grant' })).toBe(true);
    expect(parse('recordingShares.publish', { ...publish, retention: { durationDays: null, justification: '', dueAt: null, automatic: false } })).toBe(true);
    // Sorte `audio` (additive, CH-P2) : version 1 seulement (fichier non versionné), borne d'enveloppe propre.
    expect(parse('recordingShares.publish', { ...publish, kind: 'audio', version: 1 })).toBe(true);
    expect(parse('recordingShares.publish', { ...publish, kind: 'audio', version: 1, sizeBytes: RECORDING_SHARE_AUDIO_ENVELOPE_MAX_BYTES })).toBe(true);
    for (const [label, bad] of Object.entries({
      shareId: { ...publish, shareId: 's1' },
      meetingTitle: { ...publish, meetingTitle: 'Comité de pilotage' },
      text: { ...publish, text: 'bonjour' },
      audioOctets: { ...publish, audio: 'AAAA' },
      sorteInconnue: { ...publish, kind: 'video' },
      audioVersion2: { ...publish, kind: 'audio', version: 2 },
      audioTropGrand: { ...publish, kind: 'audio', version: 1, sizeBytes: RECORDING_SHARE_AUDIO_ENVELOPE_MAX_BYTES + 1 },
      version0: { ...publish, version: 0 },
      majuscules: { ...publish, contentSha256: SHA.toUpperCase() },
      courte: { ...publish, contentSha256: SHA.slice(1) },
      // Date de la réunion et de l'enregistrement : jamais en paramètre (R-46 D, MC31-M-1).
      date: { ...publish, meetingDate: '2026-10-01' },
      heure: { ...publish, recordingCreatedAt: '2026-10-01T09:30:00Z' },
      portee: { ...publish, coveringScope: 'toujours' },
      sansReference: { ...publish, authorizationRef: undefined },
      sansAuteur: { ...publish, authorAccountId: undefined },
    })) expect(parse('recordingShares.publish', bad), label).toBe(false);
  });

  it('publish : taille bornée par sorte — SHARED_CONTENT_MAX_BYTES (4 Mio) pour `transcript`, enveloppe audio pour `audio`', () => {
    expect(SHARED_CONTENT_MAX_BYTES).toBe(4 * 1024 * 1024);
    expect(parse('recordingShares.publish', { ...publish, sizeBytes: SHARED_CONTENT_MAX_BYTES })).toBe(true);
    expect(parse('recordingShares.publish', { ...publish, sizeBytes: SHARED_CONTENT_MAX_BYTES + 1 })).toBe(false);
    expect(parse('recordingShares.publish', { ...publish, kind: 'audio', version: 1, sizeBytes: SHARED_CONTENT_MAX_BYTES + 1 })).toBe(true);
    expect(parse('recordingShares.publish', { ...publish, sizeBytes: 0 })).toBe(false);
    expect(parse('recordingShares.publish', { ...publish, sizeBytes: 10.5 })).toBe(false);
  });

  it('publish : règle de conservation portée cohérente (R-31)', () => {
    const r = (patch: object) => parse('recordingShares.publish', { ...publish, retention: { ...retention, ...patch } });
    expect(r({ automatic: true })).toBe(true);
    expect(r({ justification: '' })).toBe(false);
    expect(r({ justification: '   ' })).toBe(false);
    expect(r({ dueAt: null })).toBe(false);
    expect(r({ durationDays: 0 })).toBe(false);
    expect(r({ durationDays: 36_501 })).toBe(false);
    expect(r({ durationDays: null })).toBe(false); // échéance sans durée
    expect(r({ durationDays: null, dueAt: null, automatic: true })).toBe(false);
    expect(r({ extra: 1 })).toBe(false);
  });

  it('autorisation, demande, décision, arrêt, purge, file : formes strictes', () => {
    // Dates d'effet portées par l'opération (MC35-M-2) ; réponse M-16 (a) : forme complète ici, M rend les dates
    // obligatoires dans le schéma et ajoute la ligne de refus de la forme ancienne `{ future, past }` (exception CH-47).
    expect(parse('recordingShares.setAuthorization', { future: true, past: false, futureSince: '2026-10-02T09:00:00.000Z', pastSince: null })).toBe(true);
    expect(parse('recordingShares.setAuthorization', { future: true, past: false })).toBe(false);
    expect(parse('recordingShares.setAuthorization', { future: true })).toBe(false);
    expect(parse('recordingShares.requestGrant', { recordingId: 'r', projectId: 'p', meetingId: 'm' })).toBe(true);
    expect(parse('recordingShares.requestGrant', { recordingId: 'r', projectId: 'p' })).toBe(false);
    expect(parse('recordingShares.requestGrant', { recordingId: 'r', projectId: 'p', meetingId: 'm', meetingTitle: 'COPIL' })).toBe(false);
    expect(parse('recordingShares.requestGrant', { recordingId: 'r', projectId: 'p', meetingId: 'm', recordingCreatedAt: '2026-10-01T09:30:00Z' })).toBe(false);
    expect(parse('recordingShares.decideGrant', { grantId: 'g', accepted: false })).toBe(true);
    expect(parse('recordingShares.decideGrant', { grantId: 'g' })).toBe(false);
    for (const m of ['stop', 'stopAsManager', 'purge', 'purgeAsManager', 'flagConsentWithdrawn', 'retire', 'content']) {
      expect(parse(`recordingShares.${m}`, { shareId: 's1' }), m).toBe(true);
      expect(parse(`recordingShares.${m}`, {}), m).toBe(false);
      expect(parse(`recordingShares.${m}`, { shareId: '' }), m).toBe(false);
      expect(parse(`recordingShares.${m}`, { shareId: 'x'.repeat(65) }), m).toBe(false);
      expect(parse(`recordingShares.${m}`, { shareId: 's1', at: '2026-10-01T00:00:00Z' }), m).toBe(false);
    }
  });

  it('lectures : paramètres facultatifs et bornés', () => {
    for (const p of [undefined, null, {}]) expect(parse('recordingShares.authorization', p)).toBe(true);
    expect(parse('recordingShares.authorization', { x: 1 })).toBe(false);
    expect(parse('recordingShares.grants', undefined)).toBe(true);
    expect(parse('recordingShares.grants', { state: 'pending' })).toBe(true);
    expect(parse('recordingShares.grants', { state: 'en attente' })).toBe(false);
    expect(parse('recordingShares.list', undefined)).toBe(true);
    expect(parse('recordingShares.list', { projectId: 'p', recordingId: 'r' })).toBe(true);
    expect(parse('recordingShares.received', { projectId: 'p' })).toBe(true);
    expect(parse('recordingShares.received', { recordingId: 'r' })).toBe(false);
    expect(parse('recordingShares.preview', { recordingId: 'r', kind: 'transcript' })).toBe(true);
    expect(parse('recordingShares.preview', { recordingId: 'r', kind: 'audio' })).toBe(true);
    expect(parse('recordingShares.preview', { recordingId: 'r' })).toBe(false);
    expect(parse('recordingShares.preview', {})).toBe(false);
  });
});

describe('K-14 : constantes et états communs', () => {
  it('sortes, refus, mention, états', () => {
    // `audio` ajouté par CH-P2 (additif : un poste ancien présente la sorte inconnue comme un échec reçu).
    expect([...RECORDING_SHARE_KINDS]).toEqual(['transcript', 'audio']);
    expect([...RECORDING_SHARE_REFUSALS]).toEqual([
      'individual_mode',
      'no_authorization',
      'scope',
      'not_author',
      'unknown_author',
      'consent_withdrawn',
      'too_large',
      'not_active',
      'deadline_not_reached',
      'audio_until_c5',
      'queue_only',
      'already_published',
      'drafts_mismatch',
    ]);
    expect(UNSHARED_RECORDING_MENTION).toBe('issue d’un enregistrement non partagé');
    expect([...SHARED_CONTENT_STATES]).toEqual(['active', 'stopped', 'consent_withdrawn', 'purged', 'retired']);
    expect([...SHARED_COPY_STATES]).toEqual(['pending', 'held', 'masked', 'stopped', 'consent_withdrawn', 'expired']);
  });

  it('effets des états : retrait d’accord rangé avec l’arrêt (K14-9) ; purge et copie échue suppriment partout', () => {
    expect(Object.keys(SHARED_CONTENT_STATE_EFFECTS).sort()).toEqual([...SHARED_CONTENT_STATES].sort());
    expect(SHARED_CONTENT_STATE_EFFECTS.active).toEqual({ point: 'kept', copies: 'held', copyState: 'held' });
    expect(SHARED_CONTENT_STATE_EFFECTS.stopped).toEqual({ point: 'removed', copies: 'kept', copyState: 'stopped' });
    expect(SHARED_CONTENT_STATE_EFFECTS.consent_withdrawn).toEqual({ point: 'removed', copies: 'kept', copyState: 'consent_withdrawn' });
    for (const s of ['purged', 'retired'] as const) expect(SHARED_CONTENT_STATE_EFFECTS[s]).toEqual({ point: 'removed', copies: 'deleted', copyState: null });
    for (const e of Object.values(SHARED_CONTENT_STATE_EFFECTS)) if (e.copyState) expect(SHARED_COPY_STATES as readonly string[]).toContain(e.copyState);
  });
});

describe('K-14 : file des appels nés hors d’un appel (K14-8, K14L-3)', () => {
  const element = { method: 'recordingShares.retire', params: { shareId: 's1' }, accountId: 'acc-1' };
  it('l’appel correspond à l’élément : même méthode, mêmes paramètres, compte choisi = compte attendu', () => {
    expect(outboxCallMatches(element, { method: 'recordingShares.retire', params: { shareId: 's1' }, accountId: 'acc-1' })).toBe(true);
    // Ordre des clés indifférent (paramètres relus depuis la table).
    const multi = { method: 'x.y', params: { b: 2, a: { d: 1, c: [1, 2] } }, accountId: 'acc-1' };
    expect(outboxCallMatches(multi, { method: 'x.y', params: { a: { c: [1, 2], d: 1 }, b: 2 }, accountId: 'acc-1' })).toBe(true);
  });

  it('refus (`queue_only`) : autre compte, aucun compte, autre méthode, autres paramètres', () => {
    expect(outboxCallMatches(element, { method: 'recordingShares.retire', params: { shareId: 's1' }, accountId: 'acc-2' })).toBe(false);
    expect(outboxCallMatches(element, { method: 'recordingShares.retire', params: { shareId: 's1' }, accountId: null })).toBe(false);
    expect(outboxCallMatches(element, { method: 'recordingShares.flagConsentWithdrawn', params: { shareId: 's1' }, accountId: 'acc-1' })).toBe(false);
    expect(outboxCallMatches(element, { method: 'recordingShares.retire', params: { shareId: 's2' }, accountId: 'acc-1' })).toBe(false);
    expect(outboxCallMatches(element, { method: 'recordingShares.retire', params: { shareId: 's1', x: 1 }, accountId: 'acc-1' })).toBe(false);
    expect(outboxCallMatches(element, { method: 'recordingShares.retire', params: undefined, accountId: 'acc-1' })).toBe(false);
    expect(RECORDING_SHARE_REFUSALS as readonly string[]).toContain('queue_only');
  });
});

describe('K-14 : enveloppe du contenu (titre hors des opérations, lecture stricte)', () => {
  const envelope: RecordingShareTranscriptEnvelope = { format: RECORDING_SHARE_ENVELOPE_FORMAT, version: 1, kind: 'transcript', meetingTitle: 'Comité de pilotage', meetingDate: '2026-10-01', text: 'Bonjour à tous.' };
  const bytes = (v: unknown) => new TextEncoder().encode(typeof v === 'string' ? v : JSON.stringify(v));

  it('aller-retour ; titre et date dans le contenu seulement', () => {
    const b = encodeRecordingShareEnvelope(envelope);
    expect(decodeRecordingShareEnvelope(b)).toEqual(envelope);
    expect(decodeRecordingShareEnvelope(bytes({ ...envelope, meetingTitle: null, meetingDate: null }))).toMatchObject({ meetingTitle: null });
  });

  it('refus : UTF-8 invalide, JSON invalide, champ inconnu, format, sorte, titre trop long, texte vide, taille', () => {
    const refused = (b: Uint8Array) => {
      try {
        decodeRecordingShareEnvelope(b);
        return null;
      } catch (e) {
        return (e as { code?: string }).code;
      }
    };
    expect(refused(new Uint8Array([0x7b, 0xff, 0x7d]))).toBe('VALIDATION');
    // Octet invalide **dans** une valeur de texte d'une enveloppe sinon conforme : refusé (décodage strict, jamais remplacé).
    const valid = bytes({ ...envelope, text: 'ab#' });
    const hash = valid.lastIndexOf(0x23);
    const broken = new Uint8Array(valid);
    broken[hash] = 0xff;
    expect(refused(valid)).toBeNull();
    expect(refused(broken)).toBe('VALIDATION');
    expect(refused(bytes('pas du JSON'))).toBe('VALIDATION');
    expect(refused(bytes({ ...envelope, html: '<b>x</b>' }))).toBe('VALIDATION');
    expect(refused(bytes({ ...envelope, format: 'autre' }))).toBe('VALIDATION');
    expect(refused(bytes({ ...envelope, version: 2 }))).toBe('VALIDATION');
    expect(refused(bytes({ ...envelope, kind: 'audio' }))).toBe('VALIDATION');
    expect(refused(bytes({ ...envelope, meetingTitle: 'x'.repeat(501) }))).toBe('VALIDATION');
    expect(refused(bytes({ ...envelope, text: '' }))).toBe('VALIDATION');
    expect(refused(new Uint8Array(SHARED_CONTENT_MAX_BYTES + 1))).toBe('VALIDATION');
    expect(() => encodeRecordingShareEnvelope({ ...envelope, text: 'x'.repeat(SHARED_CONTENT_MAX_BYTES) })).toThrow(expect.objectContaining({ code: 'VALIDATION', details: expect.objectContaining({ cause: 'too_large' }) }));
  });

  it('écriture d’une enveloppe non conforme : `VALIDATION` avec le champ en cause, jamais une erreur interne (K14L-11)', () => {
    const encodeError = (e: RecordingShareTranscriptEnvelope) => {
      try {
        encodeRecordingShareEnvelope(e);
        return null;
      } catch (err) {
        return err as { code?: string; message?: string; name?: string };
      }
    };
    for (const [field, bad] of [
      ['text', { ...envelope, text: '' }],
      ['meetingTitle', { ...envelope, meetingTitle: '   ' }],
      ['meetingTitle', { ...envelope, meetingTitle: 'x'.repeat(501) }],
      ['meetingDate', { ...envelope, meetingDate: '2 octobre' }],
    ] as const) {
      const err = encodeError(bad as RecordingShareTranscriptEnvelope);
      expect(err, field).toMatchObject({ code: 'VALIDATION', message: expect.stringContaining(`« ${field} »`) });
      expect(err?.name, field).not.toBe('ZodError');
    }
    expect(encodeError(envelope)).toBeNull();
  });
});

describe('K-14 : enveloppe audio v2 (CH-P2, en-tête JSON + octets bruts)', () => {
  const audio = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x01, 0x02, 0x03, 0x00, 0xff]);
  const head: RecordingShareAudioHeader = {
    format: RECORDING_SHARE_ENVELOPE_FORMAT,
    version: 2,
    kind: 'audio',
    meetingTitle: 'Comité de pilotage',
    meetingDate: '2026-10-01',
    mime: 'audio/wav',
    fileName: 'reunion.wav',
    bytes: audio.length,
  };
  const refused = (b: Uint8Array) => {
    try {
      decodeRecordingShareEnvelope(b);
      return null;
    } catch (e) {
      return (e as { code?: string }).code;
    }
  };

  it('aller-retour : octets et métadonnées identiques ; aucune transcription lue comme audio', () => {
    const b = encodeRecordingShareAudioEnvelope(head, audio);
    const d = decodeRecordingShareEnvelope(b);
    expect(d.kind).toBe('audio');
    if (d.kind !== 'audio') return;
    expect({ ...d, audio: undefined }).toEqual({ ...head, audio: undefined });
    expect(d.audio).toEqual(audio);
    const t = encodeRecordingShareEnvelope({ format: RECORDING_SHARE_ENVELOPE_FORMAT, version: 1, kind: 'transcript', meetingTitle: 'x', meetingDate: null, text: 'ligne\nautre' });
    expect(decodeRecordingShareEnvelope(t).kind).toBe('transcript');
  });

  it('refus : en-tête non conforme, sorte inconnue, octets tronqués ou rallongés, taille', () => {
    const env = (h: unknown, tail = audio) => new Uint8Array([...new TextEncoder().encode(JSON.stringify(h)), 0x0a, ...tail]);
    // En-tête v2 dont la sorte n'est pas `audio` : ni v2 ni v1 (poste ancien idem — échec, jamais de lecture).
    expect(refused(env({ ...head, kind: 'video' }))).toBe('VALIDATION');
    expect(refused(env({ ...head, version: 1 }))).toBe('VALIDATION');
    expect(refused(env({ ...head, mime: 'x' }))).toBe('VALIDATION');
    expect(refused(env({ ...head, fileName: '' }))).toBe('VALIDATION');
    expect(refused(env({ ...head, extra: 1 }))).toBe('VALIDATION');
    expect(refused(env(head, audio.subarray(0, audio.length - 1)))).toBe('VALIDATION');
    expect(refused(env(head, new Uint8Array([...audio, 0x00])))).toBe('VALIDATION');
    expect(refused(env({ ...head, bytes: audio.length + 1 }))).toBe('VALIDATION');
    expect(refused(new Uint8Array(RECORDING_SHARE_AUDIO_ENVELOPE_MAX_BYTES + 1))).toBe('VALIDATION');
    // `bytes` au-delà de la borne utile : en-tête refusé même avec les bons octets.
    expect(refused(env({ ...head, bytes: RECORDING_SHARE_AUDIO_MAX_BYTES + 1 }, new Uint8Array(1)))).toBe('VALIDATION');
  });

  it('écriture : taille déclarée contrôlée ; borne utile audio ; en-tête non conforme → VALIDATION', () => {
    expect(() => encodeRecordingShareAudioEnvelope({ ...head, bytes: audio.length + 1 }, audio)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(() => encodeRecordingShareAudioEnvelope({ ...head, fileName: '' }, audio)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
    expect(() => encodeRecordingShareAudioEnvelope({ ...head, bytes: 1 }, new Uint8Array([0x00]))).not.toThrow();
    expect(RECORDING_SHARE_AUDIO_MAX_BYTES).toBe(96 * 1024 * 1024);
    expect(RECORDING_SHARE_AUDIO_ENVELOPE_MAX_BYTES).toBeGreaterThan(RECORDING_SHARE_AUDIO_MAX_BYTES);
  });
});

/* ------------------------------------------------------------------ Accès : règle par défaut (K14-16) */

const RULES = buildRules(API_MODULE_PARAMS);
const account: AccessAccount = { id: 'a', name: 'Alice', active: true, note: '', createdAt: '', createdBy: '', rev: 1 };
const WS = { kind: 'workspace' } as const;
function stateWith(perms: AccessPermission[]): AccessState {
  const roles: AccessRole[] = [{ id: 'r', name: 'Rôle', description: '', permissions: perms, fromPreset: null, createdAt: '', rev: 1 }];
  const assignments: AccessAssignment[] = [{ id: 'as', accountId: 'a', roleId: 'r', scope: WS, createdAt: '', createdBy: '' }];
  return { accounts: [account], roles, assignments, profileGrants: profileGrants([account], roles, assignments, []) };
}

describe('K-14 : refus par défaut tant que K n’a pas écrit les précisions (K14-16)', () => {
  it('sans précision : portée espace, écriture, permission explicite seulement ; jamais « toujours permise »', () => {
    const defaults = METHODS.filter((m) => RULES.get(m)!.status === 'default');
    console.info(`[K-14] méthodes recordingShares.* sous la règle par défaut : ${defaults.length}/${METHODS.length}`);
    for (const m of METHODS) {
      const r = RULES.get(m)!;
      expect(r.module, m).toBe('recordingShares');
      expect(r.status, m).not.toBe('always');
      if (r.status !== 'default') continue; // précisée par K plus tard : règle de K
      expect([r.nature, r.group, r.target.kind], m).toEqual(['write', 'default', 'workspace']);
      const allowed = (perms: AccessPermission[]) => decide({ rule: r, target: WORKSPACE_TARGET, account, state: stateWith(perms), projectName: (id) => id }).allowed;
      expect(allowed([]), m).toBe(false);
      expect(allowed([{ grant: { kind: 'nature', nature: 'write' }, scope: WS }]), m).toBe(false);
      expect(allowed([{ grant: { kind: 'nature', nature: 'read' }, scope: WS }]), m).toBe(false);
      expect(allowed([{ grant: { kind: 'group', group: 'items' }, scope: WS }]), m).toBe(false);
      expect(allowed([{ grant: { kind: 'capability', method: m }, scope: WS }]), m).toBe(true);
      expect(allowed([{ grant: { kind: 'group', group: 'default' }, scope: WS }]), m).toBe(true);
      expect(allowed([{ grant: { kind: 'all' }, scope: WS }]), m).toBe(true);
    }
  });
});

/* ------------------------------------------------------------------ Application réelle */

let env: TestEnv | null = null;
afterEach(() => {
  env?.cleanup();
  env = null;
});

describe('K-14 : méthodes livrées sur l’application réelle (gestionnaires de M, M-14)', () => {
  it('mode individuel : `publish` et `retire` refusés (`FORBIDDEN`, cause `individual_mode`), `list` vide ; rien n’est écrit', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'k14'), name: 'K14' });
    const before = (await app.call('history.list', {})) as unknown[];
    for (const [m, p] of [['recordingShares.publish', publish], ['recordingShares.retire', { shareId: 's1' }]] as const) {
      const r = await app.invoke(m, p);
      expect(r.ok, m).toBe(false);
      if (!r.ok) {
        expect(r.error.code, m).toBe('FORBIDDEN');
        expect((r.error.details as { cause?: string } | undefined)?.cause, m).toBe('individual_mode');
      }
    }
    expect(await app.call('recordingShares.list', {})).toEqual([]);
    const after = (await app.call('history.list', {})) as unknown[];
    expect(after).toEqual(before);
  });

  it('capture : `recordingShares.*` enregistrées par le module `recordings` restent captées malgré `recordings.*` (ADK9-3)', () => {
    const d = new ApiDispatcher();
    d.setCapturePolicy({ declaredModules: ['recordings'], uncaptured: ['recordings.*', ...RECORDING_SHARE_READ_METHODS], external: [] });
    d.register({ 'recordings.settings': () => null, 'recordingShares.publish': () => null, 'recordingShares.list': () => null }, { module: 'recordings' });
    expect(d.uncapturedReason('recordingShares.publish', publish)).toBeNull();
    expect(d.uncapturedReason('recordingShares.list', {})).toBe('declared');
    expect(d.uncapturedReason('recordings.settings', undefined)).toBe('declared');
    // Sans gestionnaire enregistré par un module déclaré : jamais capté.
    expect(new ApiDispatcher().uncapturedReason('recordingShares.publish', publish)).toBe('undeclared');
  });

  it('file (K14-8) : un élément exécuté hors de l’opération en cours est une opération de premier niveau captée, distincte', async () => {
    env = testEnv();
    const contexts = new Map<string, ModuleContext>();
    const modules = BACKEND_MODULES.map((m) =>
      m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (contexts.set(m.id, ctx), m.createHandlers!(ctx)) } : m,
    );
    const app = env.makeApp({ modules });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'file'), name: 'File' });
    const txs: CaptureTransaction[] = [];
    const ends: CaptureCallEnd[] = [];
    contexts.get('sync')!.capture.setHook({ onTransaction: (t) => txs.push(t), onCallEnd: (e) => ends.push(e) });
    // Gestionnaire d'une méthode du poste (non captée) qui exécute un « élément de file » : comme le ferait `sync`.
    const session = () => contexts.get('sync')!.requireSession();
    app.registerHandlers(
      {
        'hosting.localStatus': async () => {
          await session().outsideOperation(() => app.call('projects.create', { name: 'Né de la file', methodKey: 'builtin.simple' }));
          return { state: 'absent' };
        },
      },
      { override: true },
    );
    await app.call('hosting.localStatus');
    const created = ends.find((e) => e.method === 'projects.create');
    expect(created).toMatchObject({ uncaptured: null, replayed: false, ok: true, transactions: 1 });
    expect(txs.filter((t) => t.method === 'projects.create').every((t) => t.operationId === created!.operationId && t.uncaptured === null)).toBe(true);
    // Témoin : le même appel **imbriqué** appartient à l'opération du poste (non captée), d'où la règle.
    ends.length = 0;
    app.registerHandlers({ 'hosting.localStatus': async () => (await app.call('projects.create', { name: 'Imbriqué', methodKey: 'builtin.simple' }), { state: 'absent' }) }, { override: true });
    await app.call('hosting.localStatus');
    expect(ends.map((e) => [e.method, e.uncaptured])).toEqual([['hosting.localStatus', 'declared']]);
  });
});
