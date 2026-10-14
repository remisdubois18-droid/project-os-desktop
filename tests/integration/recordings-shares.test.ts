/**
 * Chantier M, lot K-14 (docs/CONTRACTS.md §9.1, §9.4 point 5, §9.5) : gestionnaires `recordingShares.*` sur
 * l'application réelle.
 * - Mode individuel : refus `individual_mode` ; aperçu qui le dit.
 * - Origine : auteur, projet et réunion de l'enregistrement, accord d'enregistrement, portée invoquée et référence de
 *   l'autorisation en vigueur (MC32-M-1), contenu recalculé (empreinte, taille), ligne `published` ; aucun texte, titre
 *   ni date de réunion dans les lignes répliquées, l'historique ni les opérations.
 * - Rejeu (source `point` ou `received`) : portée nommée contrôlée dans les tables répliquées ; échéance de `retire`
 *   (§9.1 point 12) ; « file seulement » (`outboxCallMatches`) ; compte attendu quand le titulaire du jeton est inconnu
 *   (MC32-K-2).
 * - Bout à bout avec un vrai point : partage capté, accepté au point et reçu par un second poste sans texte ;
 *   **origine en retard** (autorisation « à venir » retirée puis réactivée sur l'autre poste) : partage refusé au point.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join, sep } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { enqueueShareCall, SHARE_DUE_MARGIN_AFTER_MS, SHARE_DUE_MARGIN_BEFORE_MS, SWEEP_BATCH, isUnreadHere, sweepReadsOf, sweepRefusedPublished, sweepRetentionDue } from '../../src/backend/modules/recordings/shares';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import type { BackendModule, ModuleContext } from '../../src/backend/modules/types';
import { openPointWorkspace, PointAuthority } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { authorizationSinces, decodeRecordingShareEnvelope, RECORDING_SHARE_AUDIO_ENVELOPE_MAX_BYTES, RECORDING_SHARE_AUDIO_MAX_BYTES, RECORDING_SHARE_CAPTURED_METHODS } from '../../src/core/contracts/api/recordingShares';
import type { FieldValues } from '../../src/core/contracts/entities';
import { newId } from '../../src/core/domain/ids';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const KEY = 'sk-cle-SIMULEE-PART-0099';
/** Texte reconnaissable de la transcription, titre et date de la réunion : jamais hors des tables propres au poste. */
const TEXT = 'TEXTE-PRIVE-du-comite-0077 Lou présente le budget.';
const TITLE = 'Comité-PRIVE-0078';
const DATE = '2026-09-14';

let assistant: SimulatedAssistantServer;
let env: TestEnv;
let root: string;
let now: Date | null = null;
const servers: Server[] = [];
const contexts = new Map<BackendApp, Map<string, ModuleContext>>();

beforeAll(async () => {
  assistant = await startSimulatedAssistantServer({
    key: KEY, transcript: TEXT,
    reply: () => JSON.stringify({ actions: [
      { title: 'Envoyer le compte rendu aux participants', assignee: 'Alice', due: '2026-10-05', excerpt: TEXT.slice(0, 40) },
      { title: 'Préparer le budget révisé', assignee: null, due: null, excerpt: null },
    ] }),
  });
});
afterAll(() => assistant.close());
afterEach(async () => {
  now = null;
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  contexts.clear();
  env.cleanup();
});

/** Application réelle ; contextes des modules gardés pour rejouer une opération comme le point (`sync`). */
function app(name: string): BackendApp {
  const seen = new Map<string, ModuleContext>();
  const modules: BackendModule[] = BACKEND_MODULES.map((m) =>
    m.createHandlers ? { ...m, createHandlers: (ctx: ModuleContext) => (seen.set(m.id, ctx), m.createHandlers!(ctx)) } : m,
  );
  const a = env.makeApp({
    settingsDir: join(root, `reglages-${name}`),
    defaultWorkspacesDir: join(root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    clock: () => now ?? new Date(),
    modules,
  });
  contexts.set(a, seen);
  return a;
}

/**
 * Rejeu d'une opération sur `a`, comme le point (`source: 'point'`), un poste qui reçoit (`'received'`), ou sans source
 * dite (`null` : forme ancienne ; K pose la source depuis le moment C MC35, MC35-M-4).
 */
function replay(a: BackendApp, method: string, params: unknown, account: { id: string; name: string }, source: 'point' | 'received' | null, createdIds: string[] = [], at?: string) {
  return contexts.get(a)!.get('sync')!.capture.replay({ id: newId(), method, params, createdIds, accountId: account.id, accountName: account.name, ...(source ? { source } : {}), ...(at ? { at } : {}) });
}

/** Attente de la fin des tâches différées (retrait hors rejeu des lignes `published`, MC34-M-4). */
const settled = () => new Promise<void>((r) => setImmediate(() => setImmediate(r)));

/** Tables de la base qui contiennent `needle` (recherche brute). */
function tablesWith(x: BackendApp, needle: string): string[] {
  const db = x.requireSession().db;
  const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'").map((t) => t.name);
  return tables.filter((t) => db.all(`SELECT * FROM "${t}"`).some((row) => JSON.stringify(row).includes(needle) || Object.values(row as object).some((v) => v instanceof Uint8Array && Buffer.from(v).toString('utf8').includes(needle))));
}

async function engine(a: BackendApp) {
  let c = await a.call('providers.create', { providerId: 'transcription-external', baseUrl: assistant.base.openai, model: 'modele-simule-a' });
  c = await a.call('providers.setKey', { id: c.id, key: KEY });
  await a.call('providers.test', { id: c.id });
  c = await a.call('providers.get', { id: c.id });
  return a.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
}

/** Espace, projet Alpha, réunion avec accord d'enregistrement, moteur de transcription. */
async function space(a: BackendApp, team = true) {
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const owner = team ? (await a.call('access.enableTeam', { confirm: true })).currentAccount! : null;
  const meetingId = (await a.call('meetings.schedule', { projectId, title: TITLE, date: DATE })).meeting.id;
  await a.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await a.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  const config = await engine(a);
  let n = 0;
  /** Enregistrement importé et transcrit (auteur : compte choisi). */
  const recording = async () => {
    mkdirSync(join(root, 'sources'), { recursive: true });
    const audio = join(root, 'sources', `comite-${++n}.wav`);
    writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, n)]));
    const rec = await a.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const pv = await a.call('recordings.previewSend', { recordingId: rec.id, configId: config.id });
    const t = await a.call('recordings.transcribe', { recordingId: rec.id, configId: config.id, fingerprint: pv.fingerprint, consent: true });
    return { rec, t };
  };
  return { projectId, owner, meetingId, recording };
}

const retention = { durationDays: null, justification: '', dueAt: null, automatic: false };

/** Paramètres de `publish` tirés de l'aperçu (ce que fait l'écran). */
async function prepared(a: BackendApp, recordingId: string, extra: Record<string, unknown> = {}) {
  const pv = await a.call('recordingShares.preview', { recordingId, kind: 'transcript' });
  expect(pv.allowed, `aperçu : ${pv.refusal}`).toBe(true);
  return {
    recordingId,
    projectId: pv.projectId,
    kind: 'transcript' as const,
    version: pv.version!,
    sizeBytes: pv.sizeBytes!,
    contentSha256: pv.contentSha256!,
    coveringScope: pv.coveringScope!,
    authorizationRef: pv.authorizationRef!,
    authorAccountId: a.requireSession().actor.id,
    retention,
    ...extra,
  };
}

/** Paramètres d'un réglage d'autorisation, dates d'effet posées comme le fera l'écran (MC35-M-2). */
async function authParams(x: BackendApp, future: boolean, past: boolean) {
  const current = await x.call('recordingShares.authorization');
  return { future, past, ...authorizationSinces(current, { future, past }, (now ?? new Date()).toISOString()) };
}
const authorize = async (x: BackendApp, future: boolean, past: boolean) => x.call('recordingShares.setAuthorization', await authParams(x, future, past));

const cause = (p: Promise<unknown>) => p.then(() => 'OK', (e: { code?: string; details?: { cause?: string } }) => `${e.code} ${e.details?.cause ?? ''}`.trim());

describe('recordingShares.* : mode individuel', () => {
  it('toute opération refusée (`individual_mode`) ; l’aperçu le dit ; rien n’est écrit', async () => {
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    const { recording } = await space(a, false);
    const { rec } = await recording();
    // Les opérations captées, paramètres valides : toutes refusées `individual_mode` (MC34-MG-5).
    const shareRef = { shareId: newId() };
    const calls: [string, unknown][] = [
      ['recordingShares.setAuthorization', { future: true, past: true, futureSince: new Date().toISOString(), pastSince: new Date().toISOString() }],
      ['recordingShares.setAutoRetention', { enabled: true }],
      ['recordingShares.requestGrant', { recordingId: rec.id, projectId: rec.projectId, meetingId: rec.meetingId }],
      ['recordingShares.decideGrant', { grantId: newId(), accepted: true }],
      ['recordingShares.publish', { recordingId: rec.id, projectId: rec.projectId, kind: 'transcript', version: 1, sizeBytes: 10, contentSha256: 'a'.repeat(64), coveringScope: 'future', authorizationRef: newId(), authorAccountId: newId(), retention }],
      ['recordingShares.publishProposals', { extractionId: newId(), projectId: rec.projectId, proposals: [{ proposalId: newId(), targetTypeKey: 'action', payload: { title: 'T', fields: {} } }] }],
      ...['stop', 'stopAsManager', 'purge', 'purgeAsManager', 'flagConsentWithdrawn', 'retire'].map((m) => [`recordingShares.${m}`, shareRef] as [string, unknown]),
    ];
    expect(calls.map(([m]) => m).sort()).toEqual([...RECORDING_SHARE_CAPTURED_METHODS].sort());
    for (const [m, params] of calls) expect(await cause((a.call as (x: string, y: unknown) => Promise<unknown>)(m, params)), m).toBe('FORBIDDEN individual_mode');
    expect((await a.call('recordingShares.preview', { recordingId: rec.id, kind: 'transcript' })).refusal).toBe('individual_mode');
    const db = a.requireSession().db;
    for (const t of ['recording_share_authorizations', 'recording_shares', 'recording_share_grants', 'recording_share_outbox', 'recording_share_contents']) expect(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`)!.n, t).toBe(0);
    expect(await a.call('recordingShares.authorization')).toBeNull();
  }, 60_000);
});

describe('recordingShares.* : origine et rejeu sur un poste', () => {
  async function ready() {
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    const ctx = await space(a);
    return { a, db: a.requireSession().db, ...ctx };
  }

  it('autorisation, aperçu, partage : contenu recalculé, ligne `published`, aucun texte ni titre ni date hors des tables propres au poste', async () => {
    const { a, db, owner, projectId, recording } = await ready();
    const auth = await authorize(a, true, false);
    expect(auth.future.active).toBe(true);
    // Réglage identique : rien n'est écrit (la référence des partages en préparation reste valable).
    await authorize(a, true, false);
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_share_authorizations')!.n).toBe(1);
    now = new Date(Date.now() + 1000);
    const { rec } = await recording();
    const pv = await a.call('recordingShares.preview', { recordingId: rec.id, kind: 'transcript' });
    expect(pv).toMatchObject({ allowed: true, refusal: null, coveringScope: 'future', version: 1, maxBytes: 4 * 1024 * 1024 });
    expect(pv.limits.some((l) => /sauvegardes du dossier du point/.test(l))).toBe(true);
    const params = await prepared(a, rec.id);
    // Contenu changé depuis la préparation, portée ou référence fausses : refus, rien n'est écrit.
    expect(await cause(a.call('recordingShares.publish', { ...params, contentSha256: 'f'.repeat(64) }))).toBe('CONFLICT');
    expect(await cause(a.call('recordingShares.publish', { ...params, coveringScope: 'past' }))).toBe('FORBIDDEN scope');
    expect(await cause(a.call('recordingShares.publish', { ...params, authorizationRef: newId() }))).toBe('FORBIDDEN scope');
    expect(await cause(a.call('recordingShares.publish', { ...params, authorAccountId: newId() }))).toBe('FORBIDDEN not_author');
    expect(await cause(a.call('recordingShares.publish', { ...params, retention: { durationDays: 30, justification: 'Suivi', dueAt: '2026-12-01T00:00:00Z', automatic: true } }))).toBe('VALIDATION');
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_shares')!.n).toBe(0);
    const share = await a.call('recordingShares.publish', params);
    expect(share).toMatchObject({ masked: false, state: 'active', authorAccountId: owner!.id, projectId, coveringScope: 'future', authorizationRef: params.authorizationRef });
    // Ligne `published` : l'enveloppe complète (titre, date, texte), propre au poste.
    const content = db.get<{ content: Uint8Array; state: string; account_id: string }>("SELECT content, state, account_id FROM recording_share_contents WHERE share_id = ? AND direction = 'published'", share.id)!;
    expect(content).toMatchObject({ state: 'held', account_id: owner!.id });
    expect(decodeRecordingShareEnvelope(content.content)).toMatchObject({ meetingTitle: TITLE, meetingDate: DATE, text: TEXT });
    // Recherche brute : texte, titre et date de la réunion absents des tables répliquées du partage et de l'historique.
    for (const needle of [TEXT, TITLE]) {
      const found = tablesWith(a, needle);
      expect(found.filter((t) => t.startsWith('recording_share') && t !== 'recording_share_contents'), needle).toEqual([]);
    }
    const history = db.all<{ entity_kind: string; data: string }>("SELECT entity_kind, data FROM events WHERE entity_kind LIKE 'recording_share%'");
    expect(history.map((e) => e.entity_kind).sort()).toEqual(['recording_share', 'recording_share_authorization']);
    for (const e of history) for (const needle of [TEXT, TITLE, DATE]) expect(e.data, `${e.entity_kind} ${needle}`).not.toContain(needle);
    for (const needle of [DATE]) expect(JSON.stringify(db.all('SELECT * FROM recording_shares')), needle).not.toContain(needle);
    // Liste : en clair pour qui lit le projet, date de la réunion lue à l'origine.
    expect(await a.call('recordingShares.list', { projectId })).toEqual([expect.objectContaining({ id: share.id, masked: false, meetingDate: DATE, actions: { stop: true, stopAsManager: true, purge: true, purgeAsManager: true } })]);
    // Arrêt par l'auteur : contenu publié retiré ; un second arrêt est refusé.
    expect((await a.call('recordingShares.stop', { shareId: share.id })).state).toBe('stopped');
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_share_contents')!.n).toBe(0);
    expect(await cause(a.call('recordingShares.stop', { shareId: share.id }))).toBe('CONFLICT not_active');
    expect((await a.call('recordingShares.purgeAsManager', { shareId: share.id })).state).toBe('purged');
    expect(await cause(a.call('recordingShares.purge', { shareId: share.id }))).toBe('CONFLICT not_active');
  }, 60_000);

  it('auteur : un autre compte (`not_author`), auteur inconnu (`unknown_author`), accord retiré (`consent_withdrawn`)', async () => {
    const { a, db, projectId, meetingId, recording } = await ready();
    await authorize(a, true, true);
    const { rec } = await recording();
    const params = await prepared(a, rec.id);
    const max = await a.call('access.createAccount', { name: 'Max' });
    const role = await a.call('access.createRole', { name: 'Écriture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }] });
    await a.call('access.assign', { accountId: max.id, roleId: role.id, scope: { kind: 'workspace' } });
    const owner = (await a.call('access.status')).currentAccount!;
    await a.call('access.selectAccount', { accountId: max.id });
    expect(await cause(a.call('recordingShares.publish', { ...params, authorAccountId: max.id }))).toBe('FORBIDDEN not_author');
    expect(await cause(a.call('recordingShares.requestGrant', { recordingId: rec.id, projectId, meetingId }))).toBe('FORBIDDEN not_author');
    expect((await a.call('recordingShares.preview', { recordingId: rec.id, kind: 'transcript' })).refusal).toBe('not_author');
    await a.call('access.selectAccount', { accountId: owner.id });
    db.run('UPDATE recordings SET created_by_account_id = NULL WHERE id = ?', rec.id);
    expect(await cause(a.call('recordingShares.publish', params))).toBe('FORBIDDEN unknown_author');
    db.run('UPDATE recordings SET created_by_account_id = ? WHERE id = ?', owner.id, rec.id);
    await a.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    expect(await cause(a.call('recordingShares.publish', params))).toBe('FORBIDDEN consent_withdrawn');
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_shares')!.n).toBe(0);
  }, 60_000);

  it('demande pour un enregistrement choisi : réunion et projet vérifiés à l’origine ; acceptée, elle couvre le partage ; décidée une fois', async () => {
    const { a, owner, projectId, meetingId, recording } = await ready();
    const { rec } = await recording();
    expect((await a.call('recordingShares.preview', { recordingId: rec.id, kind: 'transcript' })).refusal).toBe('no_authorization');
    const other = (await a.call('meetings.schedule', { projectId, title: 'Autre', date: DATE })).meeting.id;
    expect(await cause(a.call('recordingShares.requestGrant', { recordingId: rec.id, projectId, meetingId: other }))).toBe('VALIDATION');
    const beta = (await a.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' })).id;
    expect(await cause(a.call('recordingShares.requestGrant', { recordingId: rec.id, projectId: beta, meetingId }))).toBe('VALIDATION');
    const g = await a.call('recordingShares.requestGrant', { recordingId: rec.id, projectId, meetingId });
    expect(g).toMatchObject({ state: 'pending', meetingId, meetingTitle: null });
    expect(await a.call('recordingShares.grants', { state: 'pending' })).toEqual([expect.objectContaining({ id: g.id, meetingId, meetingTitle: TITLE })]);
    await a.call('recordingShares.decideGrant', { grantId: g.id, accepted: true });
    expect(await cause(a.call('recordingShares.decideGrant', { grantId: g.id, accepted: false }))).toBe('CONFLICT not_active');
    const params = await prepared(a, rec.id);
    expect(params).toMatchObject({ coveringScope: 'grant', authorizationRef: g.id });
    expect((await a.call('recordingShares.publish', params)).coveringScope).toBe('grant');
    // Au rejeu : une demande en attente ou refusée ne couvre rien (`no_authorization`).
    const account = { id: owner!.id, name: owner!.name };
    const pending = await a.call('recordingShares.requestGrant', { recordingId: rec.id, projectId, meetingId });
    expect(await replay(a, 'recordingShares.publish', { ...params, authorizationRef: pending.id }, account, 'point', [newId()])).toMatchObject({ ok: false, error: { details: { cause: 'no_authorization' } } });
    await a.call('recordingShares.decideGrant', { grantId: pending.id, accepted: false });
    expect(await replay(a, 'recordingShares.publish', { ...params, authorizationRef: pending.id }, account, 'point', [newId()])).toMatchObject({ ok: false, error: { details: { cause: 'no_authorization' } } });
    // MC33-M-5 : au rejeu aussi, `meetingId` doit désigner une réunion du projet donné (`items`).
    const action = await a.call('items.create', { projectId, typeKey: 'action', title: 'Action' });
    const betaMeeting = (await a.call('meetings.schedule', { projectId: beta, title: 'Réunion Bêta', date: DATE })).meeting.id;
    for (const bad of [action.id, betaMeeting, newId()]) {
      expect(await replay(a, 'recordingShares.requestGrant', { recordingId: rec.id, projectId, meetingId: bad }, account, 'point', [newId()]), bad).toMatchObject({ ok: false, error: { code: 'VALIDATION' } });
    }
    expect(await replay(a, 'recordingShares.requestGrant', { recordingId: rec.id, projectId, meetingId: other }, account, 'point', [newId()])).toMatchObject({ ok: true });
  }, 60_000);

  it('MC32-M-1 (rejeu) : référence d’une autorisation retirée puis réactivée → refusée au point ; référence en vigueur → acceptée', async () => {
    const { a, db, owner, recording } = await ready();
    await authorize(a, true, false);
    now = new Date(Date.now() + 1000);
    const { rec } = await recording();
    const stale = await prepared(a, rec.id);
    now = new Date(Date.now() + 2000);
    await authorize(a, false, false);
    now = new Date(Date.now() + 3000);
    await authorize(a, true, false);
    // À l'origine, la référence périmée est refusée aussi (la portée « à venir » a une nouvelle date d'effet).
    expect(await cause(a.call('recordingShares.publish', stale))).toBe('FORBIDDEN scope');
    const account = { id: owner!.id, name: owner!.name };
    const late = await replay(a, 'recordingShares.publish', stale, account, 'point', [newId()]);
    expect(late).toMatchObject({ ok: false, error: { code: 'FORBIDDEN', details: { cause: 'scope' } } });
    const current = (await a.call('recordingShares.authorization'))!;
    // Réactivée : nouvelle date d'effet (l'enregistrement, plus ancien, n'est plus couvert par « à venir » à l'origine).
    expect(Date.parse(current.future.since!)).toBeGreaterThan(Date.parse(rec.createdAt));
    expect((await a.call('recordingShares.preview', { recordingId: rec.id, kind: 'transcript' })).refusal).toBe('scope');
    const ref = db.get<{ id: string }>('SELECT id FROM recording_share_authorizations ORDER BY set_at DESC, id DESC LIMIT 1')!.id;
    const ok = await replay(a, 'recordingShares.publish', { ...stale, authorizationRef: ref }, account, 'point', [newId()]);
    expect(ok).toMatchObject({ ok: true });
    // Au rejeu, aucune table propre au poste écrite (aucune ligne `published`).
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_share_contents')!.n).toBe(0);
    // MC33-M-4 (a) : un réglage de l'autre portée (« anciens ») ne périme pas la référence de « à venir ».
    now = new Date(Date.now() + 4000);
    await authorize(a, true, true);
    expect(await replay(a, 'recordingShares.publish', { ...stale, authorizationRef: ref }, account, 'point', [newId()])).toMatchObject({ ok: true });
    // Portée retirée : refus `no_authorization`, même avec la référence en vigueur à l'époque.
    now = new Date(Date.now() + 5000);
    await authorize(a, false, false);
    expect(await replay(a, 'recordingShares.publish', { ...stale, authorizationRef: ref }, account, 'point', [newId()])).toMatchObject({ ok: false, error: { details: { cause: 'no_authorization' } } });
    // MC33-M-4 (b) : réglage d'un poste dont l'horloge est en retard sur le réglage en vigueur : refusé à l'origine et au
    // point ; admis au rejeu reçu du point (le point fait foi).
    // Horloge fixée d'après le réglage en vigueur, jamais d'après `Date.now()` (MC36-M-6).
    now = new Date(Date.parse((await a.call('recordingShares.authorization'))!.updatedAt) - 200);
    const behind = await authParams(a, true, false);
    expect(await cause(a.call('recordingShares.setAuthorization', behind))).toBe('CONFLICT');
    expect(await replay(a, 'recordingShares.setAuthorization', behind, account, 'point', [newId()])).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
    expect(await replay(a, 'recordingShares.setAuthorization', behind, account, 'received', [newId()])).toMatchObject({ ok: true });
  }, 60_000);

  it('MC33-M-1 : l’échéance de conservation d’un partage court depuis le partage (`dueAt − durationDays` = heure du partage), jamais depuis l’enregistrement', async () => {
    const { a, recording } = await ready();
    await authorize(a, true, true);
    const { rec } = await recording();
    // Partage deux jours après l'enregistrement, horloge fixée.
    now = new Date(Date.parse(rec.createdAt) + 2 * 86_400_000);
    const iso = (ms: number) => new Date(ms).toISOString();
    const days = 10;
    const fromRecording = { durationDays: days, justification: 'Suivi du comité', dueAt: iso(Date.parse(rec.createdAt) + days * 86_400_000), automatic: false };
    expect(await cause(a.call('recordingShares.publish', await prepared(a, rec.id, { retention: fromRecording })))).toBe('VALIDATION');
    const fromShare = { ...fromRecording, dueAt: iso(now.getTime() + days * 86_400_000) };
    const share = await a.call('recordingShares.publish', await prepared(a, rec.id, { retention: fromShare }));
    expect(Date.parse(share.retention!.dueAt!) - days * 86_400_000).toBe(Date.parse(share.createdAt));
    expect(Date.parse(share.retention!.dueAt!) - days * 86_400_000).not.toBe(Date.parse(rec.createdAt));
  }, 60_000);

  it('file seulement : appel direct refusé (`queue_only`) ; élément du compte choisi exécuté et retiré ; compte attendu = compte choisi si le titulaire du jeton est inconnu (MC32-K-2)', async () => {
    const { a, db, recording } = await ready();
    await authorize(a, true, true);
    const { rec } = await recording();
    const share = await a.call('recordingShares.publish', await prepared(a, rec.id));
    expect(await cause(a.call('recordingShares.flagConsentWithdrawn', { shareId: share.id }))).toBe('FORBIDDEN queue_only');
    const s = a.requireSession();
    // Élément d'un autre compte attendu : refusé.
    s.tx(() => enqueueShareCall(s, { method: 'recordingShares.flagConsentWithdrawn', shareId: share.id }, newId()));
    expect(await cause(a.call('recordingShares.flagConsentWithdrawn', { shareId: share.id }))).toBe('FORBIDDEN queue_only');
    db.run('DELETE FROM recording_share_outbox');
    // Titulaire inconnu : compte choisi écrit comme compte attendu ; l'écriture locale n'est jamais refusée.
    const id = s.tx(() => enqueueShareCall(s, { method: 'recordingShares.flagConsentWithdrawn', shareId: share.id }, null));
    expect(db.get('SELECT account_id, account_name FROM recording_share_outbox WHERE id = ?', id)).toEqual({ account_id: s.actor.id, account_name: s.actor.name });
    expect((await a.call('recordingShares.flagConsentWithdrawn', { shareId: share.id })).state).toBe('consent_withdrawn');
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_share_outbox')!.n).toBe(0);
    expect(() => enqueueShareCall(s, { method: 'recordingShares.retire', shareId: share.id }, null)).toThrow(/transaction/);
  }, 60_000);

  it('échéance de `retire` (§9.1 point 12) : à l’origine et au point sur l’horloge locale ; jamais au rejeu reçu du point', async () => {
    const { a, owner, recording } = await ready();
    const first = await authorize(a, true, false);
    // Date d'effet gardée tant que la portée reste active (l'autre portée change).
    now = new Date(Date.now() + 5000);
    expect((await authorize(a, true, true)).future.since).toBe(first.future.since);
    now = null;
    const { rec } = await recording();
    const due = new Date(Date.now() + 10 * 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z');
    const share = await a.call('recordingShares.publish', await prepared(a, rec.id, { retention: { durationDays: 10, justification: 'Suivi du comité', dueAt: due, automatic: false } }));
    const s = a.requireSession();
    s.tx(() => enqueueShareCall(s, { method: 'recordingShares.retire', shareId: share.id }, null));
    expect(await cause(a.call('recordingShares.retire', { shareId: share.id }))).toBe('CONFLICT deadline_not_reached');
    const account = { id: owner!.id, name: owner!.name };
    expect(await replay(a, 'recordingShares.retire', { shareId: share.id }, account, 'point')).toMatchObject({ ok: false, error: { details: { cause: 'deadline_not_reached' } } });
    // Au point, l'horloge du point fait foi, jamais l'heure de l'opération (`clockNow()`, pas `now()`).
    const later = new Date(Date.parse(due) + 86_400_000).toISOString();
    expect(await replay(a, 'recordingShares.retire', { shareId: share.id }, account, 'point', [], later)).toMatchObject({ ok: false, error: { details: { cause: 'deadline_not_reached' } } });
    // Reçu du point : le point fait foi, l'échéance n'est pas recontrôlée.
    expect(await replay(a, 'recordingShares.retire', { shareId: share.id }, account, 'received')).toMatchObject({ ok: true });
    expect((await a.call('recordingShares.list'))[0]!.state).toBe('retired');
    // Une autre copie, échéance atteinte à l'horloge du poste : exécutée depuis la file.
    const second = await a.call('recordingShares.publish', await prepared(a, rec.id, { retention: { durationDays: 10, justification: 'Suivi du comité', dueAt: due, automatic: false } }));
    s.tx(() => enqueueShareCall(s, { method: 'recordingShares.retire', shareId: second.id }, null));
    now = new Date(Date.parse(due) + 1000);
    expect((await a.call('recordingShares.retire', { shareId: second.id })).state).toBe('retired');
  }, 60_000);

  it('copies reçues : lues par le compte choisi seulement ; texte d’une copie détenue ; masquage des partages hors des projets lus (MC24)', async () => {
    const { a, db, projectId, recording } = await ready();
    await authorize(a, true, true);
    const { rec } = await recording();
    const share = await a.call('recordingShares.publish', await prepared(a, rec.id));
    const bytes = db.get<{ content: Uint8Array }>("SELECT content FROM recording_share_contents WHERE share_id = ? AND direction = 'published'", share.id)!.content;
    const max = await a.call('access.createAccount', { name: 'Max' });
    const role = await a.call('access.createRole', {
      name: 'Partages seulement',
      permissions: ['recordingShares.list', 'recordingShares.received', 'recordingShares.content', 'recordingShares.grants'].map((method) => ({ grant: { kind: 'capability' as const, method }, scope: { kind: 'workspace' as const } })),
    });
    await a.call('access.assign', { accountId: max.id, roleId: role.id, scope: { kind: 'workspace' } });
    // Copie reçue par Max (écrite par K dans `contentTable`, direction `received`).
    db.run("INSERT INTO recording_share_contents (share_id, direction, account_id, project_id, kind, sha256, size, content, state, received_at, notice) VALUES (?, 'received', ?, ?, 'transcript', ?, ?, ?, 'held', ?, NULL)", share.id, max.id, projectId, share.contentSha256, share.sizeBytes, bytes, new Date().toISOString());
    expect(await a.call('recordingShares.received')).toEqual([]);
    // La copie de Max n'est jamais rendue à un autre compte, même lecteur du projet.
    expect(await cause(a.call('recordingShares.content', { shareId: share.id }))).toBe('NOT_FOUND');
    const owner = (await a.call('access.status')).currentAccount!;
    await a.call('access.selectAccount', { accountId: max.id });
    // Max ne lit pas le projet : une seule définition du lecteur (MC34-M-8) : partage masqué, date de la copie masquée,
    // texte refusé.
    expect(await a.call('recordingShares.received')).toEqual([expect.objectContaining({ shareId: share.id, state: 'held', meetingDate: null, sharedByAccountId: owner.id })]);
    expect(await cause(a.call('recordingShares.content', { shareId: share.id }))).toBe('FORBIDDEN');
    expect(await a.call('recordingShares.list')).toEqual([expect.objectContaining({ id: share.id, masked: true, projectId: null, recordingId: null, contentSha256: null, meetingDate: null, retention: null })]);
    // Max lit désormais le projet : date, titre et texte rendus.
    await a.call('access.selectAccount', { accountId: owner.id });
    const reader = await a.call('access.createRole', { name: 'Lecture du projet', permissions: [{ grant: { kind: 'capability', method: 'projects.get' }, scope: { kind: 'project', projectId } }] });
    await a.call('access.assign', { accountId: max.id, roleId: reader.id, scope: { kind: 'project', projectId } });
    await a.call('access.selectAccount', { accountId: max.id });
    expect(await a.call('recordingShares.received')).toEqual([expect.objectContaining({ shareId: share.id, meetingDate: DATE })]);
    expect(await a.call('recordingShares.content', { shareId: share.id })).toMatchObject({ text: TEXT, meetingTitle: TITLE, meetingDate: DATE });
    db.run("UPDATE recording_share_contents SET state = 'pending', content = NULL WHERE direction = 'received'");
    expect(await cause(a.call('recordingShares.content', { shareId: share.id }))).toBe('CONFLICT not_active');
  }, 60_000);
});

describe('recordingShares.* : suites MC34 (garde-fous du §9.5, point qui fait foi, retrait hors rejeu, marge)', () => {
  async function ready() {
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    const ctx = await space(a);
    await authorize(a, true, true);
    // Max : lecture et écriture sur l'espace (ni responsable, ni auteur).
    const max = await a.call('access.createAccount', { name: 'Max' });
    const role = await a.call('access.createRole', { name: 'Écriture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }, { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } }] });
    await a.call('access.assign', { accountId: max.id, roleId: role.id, scope: { kind: 'workspace' } });
    const account = { id: ctx.owner!.id, name: ctx.owner!.name };
    const asMax = { id: max.id, name: 'Max' };
    return { a, db: a.requireSession().db, max, account, asMax, ...ctx };
  }

  it('MC34-M-2 : `stop` et `purge` par un écrivain non auteur, `flagConsentWithdrawn` rejoué par un autre compte, `grants` d’un non-responsable, demande d’un autre enregistrement', async () => {
    const { a, db, max, account, asMax, projectId, meetingId, recording } = await ready();
    const { rec } = await recording();
    const share = await a.call('recordingShares.publish', await prepared(a, rec.id));
    const g = await a.call('recordingShares.requestGrant', { recordingId: rec.id, projectId, meetingId });
    await a.call('recordingShares.decideGrant', { grantId: g.id, accepted: true });
    await a.call('access.selectAccount', { accountId: max.id });
    expect(await cause(a.call('recordingShares.stop', { shareId: share.id }))).toBe('FORBIDDEN not_author');
    expect(await cause(a.call('recordingShares.purge', { shareId: share.id }))).toBe('FORBIDDEN not_author');
    expect(await a.call('recordingShares.grants')).toEqual([]);
    await a.call('access.selectAccount', { accountId: account.id });
    expect(await replay(a, 'recordingShares.stop', { shareId: share.id }, asMax, 'point')).toMatchObject({ ok: false, error: { details: { cause: 'not_author' } } });
    expect(await replay(a, 'recordingShares.flagConsentWithdrawn', { shareId: share.id }, asMax, 'point')).toMatchObject({ ok: false, error: { details: { cause: 'not_author' } } });
    expect((await a.call('recordingShares.grants')).map((x) => x.id)).toEqual([g.id]);
    // Portée `grant` avec la demande acceptée d'un **autre** enregistrement : refusée à l'origine et au point.
    await authorize(a, false, false);
    const { rec: other } = await recording();
    const pv = await a.call('recordingShares.preview', { recordingId: other.id, kind: 'transcript' });
    expect(pv.refusal).toBe('scope');
    const params = { recordingId: other.id, projectId, kind: 'transcript' as const, version: pv.version!, sizeBytes: pv.sizeBytes!, contentSha256: pv.contentSha256!, coveringScope: 'grant' as const, authorizationRef: g.id, authorAccountId: account.id, retention };
    expect(await cause(a.call('recordingShares.publish', params))).toBe('FORBIDDEN scope');
    expect(await replay(a, 'recordingShares.publish', params, account, 'point', [newId()])).toMatchObject({ ok: false, error: { details: { cause: 'scope' } } });
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_shares')!.n).toBe(1);
  }, 60_000);

  it('MC34-M-9 et M-2 : `retire` direct refusé `queue_only` avant comme après l’échéance', async () => {
    const { a, recording } = await ready();
    const { rec } = await recording();
    const due = new Date(Date.now() + 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z');
    const share = await a.call('recordingShares.publish', await prepared(a, rec.id, { retention: { durationDays: 1, justification: 'Suivi', dueAt: due, automatic: false } }));
    expect(await cause(a.call('recordingShares.retire', { shareId: share.id }))).toBe('FORBIDDEN queue_only');
    now = new Date(Date.parse(due) + 1000);
    expect(await cause(a.call('recordingShares.retire', { shareId: share.id }))).toBe('FORBIDDEN queue_only');
  }, 60_000);

  it('MC34-M-7 : réglage identique rejoué : ligne écrite (pas de « Rejeu divergent »), dates d’effet gardées', async () => {
    const { a, db, account } = await ready();
    const before = (await a.call('recordingShares.authorization'))!;
    const n = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_share_authorizations')!.n;
    now = new Date(Date.now() + 1000);
    expect(await replay(a, 'recordingShares.setAuthorization', await authParams(a, true, true), account, 'point', [newId()])).toMatchObject({ ok: true });
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_share_authorizations')!.n).toBe(n + 1);
    const after = (await a.call('recordingShares.authorization'))!;
    expect([after.future.since, after.past.since]).toEqual([before.future.since, before.past.since]);
  }, 60_000);

  it('MC34-M-6 : marge de l’échéance de 10 minutes avant et 5 minutes après l’heure du partage', async () => {
    const { a, recording } = await ready();
    const { rec } = await recording();
    expect([SHARE_DUE_MARGIN_BEFORE_MS, SHARE_DUE_MARGIN_AFTER_MS]).toEqual([600_000, 300_000]);
    now = new Date(Date.now() + 3_600_000);
    const at = now.getTime();
    const due = (shift: number) => ({ durationDays: 1, justification: 'Suivi', dueAt: new Date(at + shift + 86_400_000).toISOString(), automatic: false });
    expect(await cause(a.call('recordingShares.publish', await prepared(a, rec.id, { retention: due(-11 * 60_000) })))).toBe('VALIDATION');
    expect(await cause(a.call('recordingShares.publish', await prepared(a, rec.id, { retention: due(6 * 60_000) })))).toBe('VALIDATION');
    expect(await cause(a.call('recordingShares.publish', await prepared(a, rec.id, { retention: due(-9 * 60_000) })))).toBe('OK');
    expect(await cause(a.call('recordingShares.publish', await prepared(a, rec.id, { retention: due(4 * 60_000) })))).toBe('OK');
  }, 60_000);

  it('MC34-M-3 : au rejeu reçu du point, aucun contrôle de l’état local (portée, réunion, état de départ, demande décidée) ; sans source dite, contrôles gardés ; refus reçu = divergence signalée', async () => {
    const { a, db, account, asMax, projectId, meetingId, recording } = await ready();
    const { rec } = await recording();
    const stale = await prepared(a, rec.id);
    // Réglage local divergent : plus aucune portée.
    now = new Date(Date.now() + 1000);
    await authorize(a, false, false);
    expect(await replay(a, 'recordingShares.publish', stale, account, 'point', [newId()])).toMatchObject({ ok: false, error: { details: { cause: 'no_authorization' } } });
    expect(await replay(a, 'recordingShares.publish', stale, account, null, [newId()])).toMatchObject({ ok: false, error: { details: { cause: 'no_authorization' } } });
    const received = await replay(a, 'recordingShares.publish', stale, account, 'received', [newId()]);
    expect(received).toMatchObject({ ok: true });
    const shareId = db.get<{ id: string }>('SELECT id FROM recording_shares')!.id;
    // Réunion qui n'en est pas une ici : appliquée telle que le point l'a acceptée.
    const action = await a.call('items.create', { projectId, typeKey: 'action', title: 'Action' });
    expect(await replay(a, 'recordingShares.requestGrant', { recordingId: rec.id, projectId, meetingId: action.id }, account, 'received', [newId()])).toMatchObject({ ok: true });
    // Transition vers l'avant non recontrôlée : purge reçue d'un partage déjà arrêté ici.
    await a.call('recordingShares.stop', { shareId });
    expect(await replay(a, 'recordingShares.stopAsManager', { shareId }, account, 'point')).toMatchObject({ ok: false, error: { details: { cause: 'not_active' } } });
    // Contrôle d'identité gardé au rejeu reçu ; son refus est une divergence signalée.
    const div = await replay(a, 'recordingShares.purge', { shareId }, asMax, 'received');
    expect(div).toMatchObject({ ok: false, error: { code: 'FORBIDDEN', details: { cause: 'not_author', divergence: true } } });
    expect((div as { error: { message: string } }).error.message).toMatch(/^Divergence/);
  }, 60_000);

  it('MC35-M-1, MC36-M-1, MC36-M-4 : au rejeu reçu, partages vers l’avant seulement (même état ignoré sans écart, latéral appliqué avec écart, recul et autre état final ignorés et signalés) ; décision du point appliquée sur une demande décidée ici', async () => {
    const { a, db, account, projectId, meetingId, recording } = await ready();
    const { rec } = await recording();
    const publish = async () => a.call('recordingShares.publish', await prepared(a, rec.id));
    const state = (id: string) => db.get<{ state: string }>('SELECT state FROM recording_shares WHERE id = ?', id)!.state;
    const gaps = () => db.all<{ entity_id: string; action: string }>("SELECT entity_id, action FROM events WHERE entity_kind = 'recording_share_gap' ORDER BY seq");
    const got = (r: unknown) => r as { ok: boolean; error?: { details?: Record<string, unknown> } };
    // Croisés : purge locale ici, puis l'arrêt fait ailleurs (antérieur au point) est reçu → reste `purged`, écart signalé.
    const crossed = await publish();
    await a.call('recordingShares.purgeAsManager', { shareId: crossed.id });
    expect(await replay(a, 'recordingShares.stopAsManager', { shareId: crossed.id }, account, 'received')).toMatchObject({ ok: false, error: { code: 'CONFLICT', details: { backward: true, divergence: true } } });
    expect(state(crossed.id)).toBe('purged');
    // Même état reçu (deux responsables qui purgent) : ignoré, **sans** écart (MC36-M-4).
    expect(await replay(a, 'recordingShares.purgeAsManager', { shareId: crossed.id }, account, 'received')).toMatchObject({ ok: true });
    expect(state(crossed.id)).toBe('purged');
    // Autre état final : `retired` + purge reçue → reste `retired`, écart signalé ; `stopped` + retrait reçu → `retired`.
    const retiredHere = await publish();
    db.run("UPDATE recording_shares SET state = 'retired' WHERE id = ?", retiredHere.id);
    expect(got(await replay(a, 'recordingShares.purgeAsManager', { shareId: retiredHere.id }, account, 'received')).error?.details).toMatchObject({ backward: true, divergence: true });
    expect(state(retiredHere.id)).toBe('retired');
    const toRetire = await publish();
    await a.call('recordingShares.stop', { shareId: toRetire.id });
    expect(await replay(a, 'recordingShares.retire', { shareId: toRetire.id }, account, 'received')).toMatchObject({ ok: true });
    expect(state(toRetire.id)).toBe('retired');
    // Latéral (arrêté ici, accord retiré au point) : l'état du point s'applique, écart consigné (historique propre au poste).
    const lateral = await publish();
    await a.call('recordingShares.stop', { shareId: lateral.id });
    expect(gaps()).toEqual([]);
    expect(await replay(a, 'recordingShares.flagConsentWithdrawn', { shareId: lateral.id }, account, 'received')).toMatchObject({ ok: true });
    expect(state(lateral.id)).toBe('consent_withdrawn');
    expect(gaps()).toEqual([{ entity_id: lateral.id, action: 'gap' }]);
    // Vers l'avant (arrêté → purgé) : appliqué, sans écart.
    expect(await replay(a, 'recordingShares.purgeAsManager', { shareId: lateral.id }, account, 'received')).toMatchObject({ ok: true });
    expect(state(lateral.id)).toBe('purged');
    expect(gaps()).toHaveLength(1);
    // Demande décidée ici (acceptée), refusée au point : la décision du point s'applique, écart consigné (MC36-M-1).
    const g = await a.call('recordingShares.requestGrant', { recordingId: rec.id, projectId, meetingId });
    await a.call('recordingShares.decideGrant', { grantId: g.id, accepted: true });
    expect(await replay(a, 'recordingShares.decideGrant', { grantId: g.id, accepted: false }, account, 'received')).toMatchObject({ ok: true });
    expect(db.get<{ state: string }>('SELECT state FROM recording_share_grants WHERE id = ?', g.id)!.state).toBe('refused');
    expect(gaps().map((x) => x.entity_id)).toEqual([lateral.id, g.id]);
    // Même décision reçue : rien de nouveau à consigner.
    expect(await replay(a, 'recordingShares.decideGrant', { grantId: g.id, accepted: false }, account, 'received')).toMatchObject({ ok: true });
    expect(gaps()).toHaveLength(2);
    // Au point, une demande déjà décidée reste refusée (le point n'accepte qu'une décision).
    expect(await replay(a, 'recordingShares.decideGrant', { grantId: g.id, accepted: true }, account, 'point')).toMatchObject({ ok: false, error: { details: { cause: 'not_active' } } });
  }, 60_000);

  it('MC36-M-3, MC38-M-3 : gardes des dates d’effet isolées (marge basse seule, marge haute seule, ordre seul)', async () => {
    const { a } = await ready();
    // Réglage en vigueur : « à venir » et « anciens » actives ; on retire tout pour pouvoir activer de nouveau.
    now = new Date(Date.now() + 60_000);
    await authorize(a, false, false);
    const setAt = Date.parse((await a.call('recordingShares.authorization'))!.updatedAt);
    // Marge seule : réglage 30 minutes après le précédent ; date d'effet 11 minutes avant l'heure du réglage (donc après
    // le réglage en vigueur : l'ordre est respecté).
    now = new Date(setAt + 30 * 60_000);
    const margin = new Date(now.getTime() - 11 * 60_000).toISOString();
    expect(await cause(a.call('recordingShares.setAuthorization', { future: true, past: false, futureSince: margin, pastSince: null }))).toBe('VALIDATION');
    // Ordre seul : réglage 1 minute après le précédent ; date d'effet 2 minutes avant l'heure du réglage (dans la marge),
    // mais antérieure au réglage en vigueur.
    now = new Date(setAt + 60_000);
    const order = new Date(now.getTime() - 2 * 60_000).toISOString();
    expect(await cause(a.call('recordingShares.setAuthorization', { future: true, past: false, futureSince: order, pastSince: null }))).toBe('VALIDATION');
    // Marge haute seule (MC38-M-3) : date d'effet 6 minutes après l'heure du réglage (ordre respecté).
    const ahead = new Date(now.getTime() + 6 * 60_000).toISOString();
    expect(await cause(a.call('recordingShares.setAuthorization', { future: true, past: false, futureSince: ahead, pastSince: null }))).toBe('VALIDATION');
    // Témoin : dans la marge et après le réglage en vigueur → accepté.
    const fine = new Date(setAt + 30_000).toISOString();
    expect(await cause(a.call('recordingShares.setAuthorization', { future: true, past: false, futureSince: fine, pastSince: null }))).toBe('OK');
  }, 60_000);

  it('MC35-M-2 : dates d’effet portées par l’opération, vérifiées à l’origine et au point, reprises telles quelles au rejeu reçu (réglage local refusé au point : la portée ne s’élargit pas)', async () => {
    const { a, account } = await ready();
    // Ready : « à venir » et « anciens » actives. Origine : dates exigées et cohérentes.
    now = new Date(Date.now() + 60_000);
    // Forme ancienne et dates partielles : refusées par le schéma (M-16 (a)).
    expect(await cause((a.call as (m: string, p: unknown) => Promise<unknown>)('recordingShares.setAuthorization', { future: false, past: true }))).toBe('VALIDATION');
    expect(await cause((a.call as (m: string, p: unknown) => Promise<unknown>)('recordingShares.setAuthorization', { future: false, past: true, futureSince: null }))).toBe('VALIDATION');
    const current = (await a.call('recordingShares.authorization'))!;
    const at = now.toISOString();
    expect(await cause(a.call('recordingShares.setAuthorization', { future: false, past: true, futureSince: at, pastSince: current.past.since }))).toBe('VALIDATION');
    expect(await cause(a.call('recordingShares.setAuthorization', { future: true, past: false, futureSince: at, pastSince: null }))).toBe('VALIDATION');
    await authorize(a, false, false);
    now = new Date(now.getTime() + 60_000);
    const far = new Date(now.getTime() - 3_600_000).toISOString();
    expect(await cause(a.call('recordingShares.setAuthorization', { future: true, past: false, futureSince: far, pastSince: null }))).toBe('VALIDATION');
    // Poste B : « à venir » activée hors ligne en t1 (ligne locale, que le point refusera).
    const t1 = now.toISOString();
    await authorize(a, true, false);
    expect((await a.call('recordingShares.authorization'))!.future.since).toBe(t1);
    // Le réglage de Camille, accepté au point en t2 (« à venir » activée depuis t2, calculé sur l'état du point), est reçu.
    now = new Date(now.getTime() + 60_000);
    const t2 = now.toISOString();
    const fromPoint = { future: true, past: false, futureSince: t2, pastSince: null };
    // Au point, avec l'état local de B, il serait incohérent (le point vérifie) ; reçu, il est repris tel quel.
    expect(await replay(a, 'recordingShares.setAuthorization', fromPoint, account, 'point', [newId()])).toMatchObject({ ok: false, error: { code: 'VALIDATION' } });
    expect(await replay(a, 'recordingShares.setAuthorization', fromPoint, account, 'received', [newId()], t2)).toMatchObject({ ok: true });
    const after = (await a.call('recordingShares.authorization'))!;
    expect(after.future.since).toBe(t2);
    expect(after.future.since).not.toBe(t1);
  }, 60_000);

  it('MC42-M-1 : une publication dont l’issue est définitive (ici : aucune opération locale, `unknown`) n’est plus relue', async () => {
    const { a, recording } = await ready();
    const { rec } = await recording();
    await a.call('recordingShares.publish', await prepared(a, rec.id));
    await a.call('recordingShares.publish', await prepared(a, rec.id));
    // Retrait sur appel seulement (MC43-M-1) : aucun balayage aux changements ; le premier `list` lit chaque publication…
    await settled();
    await a.call('recordingShares.list');
    expect(sweepReadsOf(a.requireSession())).toBe(2);
    // … le suivant n'en relit aucune.
    await a.call('recordingShares.list');
    expect(sweepReadsOf(a.requireSession())).toBe(0);
    await a.call('recordingShares.publish', await prepared(a, rec.id));
    await a.call('recordingShares.list');
    expect(sweepReadsOf(a.requireSession())).toBe(1);
    await a.call('recordingShares.list');
    expect(sweepReadsOf(a.requireSession())).toBe(0);
    expect(a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM recording_share_contents WHERE direction = 'published'")!.n).toBe(3);
  }, 60_000);

  it('MC43-M-3 : mémoire des issues : `interrupted`, `local`, `pending` et lecture en échec relus ; `applied` et `unknown` non relus ; `refused` retiré ; la boucle est rendue entre les lectures', async () => {
    const { a, db, projectId, recording } = await ready();
    const { rec } = await recording();
    const s = a.requireSession();
    const t = new Date().toISOString();
    const states: Record<string, string> = { s_int: 'interrupted', s_loc: 'local', s_pen: 'pending', s_err: 'throw', s_app: 'applied', s_unk: 'unknown', s_ref: 'refused' };
    for (const id of Object.keys(states)) {
      db.run("INSERT INTO recording_shares (id, project_id, kind, author_account_id, sha256, size, state, state_at, state_by_account_id, retention_auto, recording_id, version, covering_scope, authorization_ref, created_at) VALUES (?, ?, 'transcript', 'acc', ?, 1, 'active', ?, 'acc', 0, ?, 1, 'future', 'a', ?)", id, projectId, 'a'.repeat(64), t, rec.id, t);
      db.run("INSERT INTO recording_share_contents (share_id, direction, account_id, project_id, kind, sha256, size, content, state) VALUES (?, 'published', 'acc', ?, 'transcript', ?, 1, x'00', 'held')", id, projectId, 'a'.repeat(64));
    }
    const reads: string[] = [];
    // Lecture groupée simulée (`sync.operationStates`) : un identifiant « en échec » est absent de la réponse.
    let batches = 0;
    const grouped = (track: boolean) =>
      (async (m: string, p: { createdIds: string[] }) => {
        expect(m).toBe('sync.operationStates');
        batches++;
        if (track) reads.push(...p.createdIds);
        const byCreatedId: Record<string, { id: string; state: string; refusal: null }> = Object.create(null);
        for (const id of p.createdIds) if (states[id] !== 'throw') byCreatedId[id] = { id, state: states[id] ?? 'unknown', refusal: null };
        return { byCreatedId };
      }) as never;
    const fake = grouped(true);
    expect(await sweepRefusedPublished(s, fake)).toBe(1);
    expect(reads.sort()).toEqual(Object.keys(states).sort());
    // Un seul appel groupé pour toutes ces publications (MC45-M-1).
    expect(batches).toBe(1);
    expect(db.get('SELECT 1 AS x FROM recording_share_contents WHERE share_id = ?', 's_ref')).toBeUndefined();
    reads.length = 0;
    await sweepRefusedPublished(s, fake);
    expect(reads.sort()).toEqual(['s_err', 's_int', 's_loc', 's_pen']);
    // Lots : au-delà de `SWEEP_BATCH` identifiants, un second appel groupé, et la main est rendue entre les deux.
    // Préparation en une transaction : ~2 000 insertions en validation automatique coûtaient ~2 000 synchronisations
    // disque (synchronous FULL), 164 s sous Windows 10 (recette de nuit du 2026-10-13) pour 3 s sous Linux.
    db.exec('BEGIN');
    for (let i = 0; i < SWEEP_BATCH + 5; i++) {
      db.run("INSERT INTO recording_shares (id, project_id, kind, author_account_id, sha256, size, state, state_at, state_by_account_id, retention_auto, recording_id, version, covering_scope, authorization_ref, created_at) VALUES (?, ?, 'transcript', 'acc', ?, 1, 'active', ?, 'acc', 0, ?, 1, 'future', 'a', ?)", `p${i}`, projectId, 'a'.repeat(64), t, rec.id, t);
      db.run("INSERT INTO recording_share_contents (share_id, direction, account_id, project_id, kind, sha256, size, content, state) VALUES (?, 'published', 'acc', ?, 'transcript', ?, 1, x'00', 'held')", `p${i}`, projectId, 'a'.repeat(64));
      states[`p${i}`] = 'pending';
    }
    db.exec('COMMIT');
    let ticked = false;
    setImmediate(() => (ticked = true));
    batches = 0;
    const sweeping = sweepRefusedPublished(s, grouped(false));
    expect(ticked).toBe(false);
    await sweeping;
    expect(ticked).toBe(true);
    expect(batches).toBe(2);
    // Un seul balayage à la fois par session (MC44-M-1) : deux appels simultanés partagent le même.
    for (const id of Object.keys(states)) if (states[id] === 'pending') states[id] = 'interrupted';
    reads.length = 0;
    const counting = grouped(true);
    const [one, two] = [sweepRefusedPublished(s, counting), sweepRefusedPublished(s, counting)];
    expect(one).toBe(two);
    await Promise.all([one, two]);
    expect(reads.length).toBe(new Set(reads).size);
    // Un partage d'un enregistrement d'un autre poste (absent d'ici) n'est jamais lu.
    db.run("INSERT INTO recording_shares (id, project_id, kind, author_account_id, sha256, size, state, state_at, state_by_account_id, retention_auto, recording_id, version, covering_scope, authorization_ref, created_at) VALUES ('ailleurs', ?, 'transcript', 'acc', ?, 1, 'active', ?, 'acc', 0, 'autre-poste', 1, 'future', 'a', ?)", projectId, 'a'.repeat(64), t, t);
    reads.length = 0;
    await sweepRefusedPublished(s, counting);
    expect(reads).not.toContain('ailleurs');
    // Seuil porté à celui des autres essais lourds (trois balayages sur SWEEP_BATCH+5 partages) : marge pour la charge
    // du verify complet ; la préparation groupée ci-dessus retire l'essentiel du coût disque.
  }, 120_000);

  it('MC44-M-2 : espace fermé pendant le balayage de `list` : refus propre (`WORKSPACE_NOT_OPEN`), jamais une erreur interne', async () => {
    const { a, db, projectId, recording } = await ready();
    const { rec } = await recording();
    const t = new Date().toISOString();
    // Préparation en une transaction (même raison que MC43-M-3 : 184 s sous Windows 10 en validation automatique).
    db.exec('BEGIN');
    for (let i = 0; i < SWEEP_BATCH * 2; i++) {
      db.run("INSERT INTO recording_shares (id, project_id, kind, author_account_id, sha256, size, state, state_at, state_by_account_id, retention_auto, recording_id, version, covering_scope, authorization_ref, created_at) VALUES (?, ?, 'transcript', 'acc', ?, 1, 'active', ?, 'acc', 0, ?, 1, 'future', 'a', ?)", `c${i}`, projectId, 'a'.repeat(64), t, rec.id, t);
    }
    db.exec('COMMIT');
    // Le service est déjà créé (balayage de création fini) : seul le balayage de `list` tourne.
    await a.call('recordingShares.authorization');
    await settled();
    // Identifiants renouvelés : ces partages ne sont pas encore connus de la mémoire de la session, `list` les relit.
    db.run("UPDATE recording_shares SET id = id || '-n' WHERE id LIKE 'c%'");
    const listing = a.call('recordingShares.list');
    await new Promise<void>((r) => setImmediate(r));
    await a.call('workspace.close');
    await expect(listing).rejects.toMatchObject({ code: 'WORKSPACE_NOT_OPEN' });
  }, 120_000);

  it('MC46-M-1 : arrêts simultanés : le balayage est attendu avant de lire le partage (purge puis arrêt : l’arrêt est refusé, `purged` gardé ; deux arrêts : le second est refusé)', async () => {
    const { a, db, recording } = await ready();
    const { rec } = await recording();
    const one = await a.call('recordingShares.publish', await prepared(a, rec.id));
    const two = await a.call('recordingShares.publish', await prepared(a, rec.id));
    const both = await Promise.allSettled([a.call('recordingShares.purgeAsManager', { shareId: one.id }), a.call('recordingShares.stopAsManager', { shareId: one.id })]);
    expect(both.map((x) => x.status)).toEqual(['fulfilled', 'rejected']);
    expect((both[1] as PromiseRejectedResult).reason).toMatchObject({ code: 'CONFLICT', details: { cause: 'not_active' } });
    expect(db.get<{ state: string }>('SELECT state FROM recording_shares WHERE id = ?', one.id)!.state).toBe('purged');
    const stops = await Promise.allSettled([a.call('recordingShares.stopAsManager', { shareId: two.id }), a.call('recordingShares.stopAsManager', { shareId: two.id })]);
    expect(stops.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(db.all<{ action: string }>("SELECT action FROM events WHERE entity_kind = 'recording_share' AND entity_id = ? ORDER BY seq", two.id).map((e) => e.action)).toEqual(['published', 'stopped']);
  }, 60_000);

  it('MC46-M-2, M-5 : plus de `SWEEP_BATCH` publications non réglées, refus dans le dernier lot : après réouverture, l’arrêt en premier appel est refusé ; le rejeu reçu n’est jamais bloqué', async () => {
    const { a, db, projectId, account, recording } = await ready();
    const { rec } = await recording();
    const t = new Date().toISOString();
    const n = SWEEP_BATCH + 3;
    db.exec('BEGIN');
    for (let i = 0; i < n; i++) {
      const id = `b${String(i).padStart(5, '0')}`;
      db.run("INSERT INTO recording_shares (id, project_id, kind, author_account_id, sha256, size, state, state_at, state_by_account_id, retention_auto, recording_id, version, covering_scope, authorization_ref, created_at) VALUES (?, ?, 'transcript', 'acc', ?, 1, 'active', ?, 'acc', 0, ?, 1, 'future', 'a', ?)", id, projectId, 'a'.repeat(64), t, rec.id, t);
      db.run("INSERT INTO sync_ops (id, method, params, created_ids, account_id, account_name, at, state, updated_at) VALUES (?, 'recordingShares.publish', '{}', ?, 'acc', 'Acc', ?, ?, ?)", `op-${id}`, JSON.stringify([id]), t, i === n - 1 ? 'refused' : 'pending', t);
    }
    db.exec('COMMIT');
    const last = `b${String(n - 1).padStart(5, '0')}`;
    const dir = a.requireSession().info.directory;
    await a.call('workspace.close');
    await a.call('workspace.open', { directory: dir });
    expect(await cause(a.call('recordingShares.stopAsManager', { shareId: last }))).toBe('CONFLICT not_active');
    // Un partage `pending` (issue non décidée) reste arrêtable.
    expect((await a.call('recordingShares.stopAsManager', { shareId: 'b00000' })).state).toBe('stopped');
    // Rejeu reçu du point : jamais bloqué par le refus local (MC46-M-5).
    expect(await replay(a, 'recordingShares.stopAsManager', { shareId: last }, account, 'received')).toMatchObject({ ok: true });
  }, 120_000);

  it('MC46-M-3, M-4 : lecture groupée en échec (exception) : rien n’est décidé ni retiré ; pendant ce temps, l’arrêt du partage est refusé par prudence', async () => {
    const { a, db, recording } = await ready();
    const { rec } = await recording();
    const share = await a.call('recordingShares.publish', await prepared(a, rec.id));
    await a.call('recordingShares.list');
    const s = a.requireSession();
    db.run('UPDATE recording_shares SET id = ? WHERE id = ?', `${share.id.slice(0, 30)}-x`, share.id);
    db.run('UPDATE recording_share_contents SET share_id = ? WHERE share_id = ?', `${share.id.slice(0, 30)}-x`, share.id);
    const id = `${share.id.slice(0, 30)}-x`;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const failing = (async () => {
      await gate;
      throw new Error('lecture impossible');
    }) as never;
    const sweeping = sweepRefusedPublished(s, failing);
    const stopping = a.call('recordingShares.stopAsManager', { shareId: id });
    await new Promise<void>((r) => setImmediate(r));
    release();
    expect(await sweeping).toBe(0);
    expect(isUnreadHere(s, id)).toBe(true);
    await expect(stopping).rejects.toMatchObject({ code: 'CONFLICT', details: { cause: 'not_active' } });
    expect(db.get<{ n: number }>("SELECT COUNT(*) AS n FROM recording_share_contents WHERE share_id = ? AND direction = 'published'", id)!.n).toBe(1);
    // Lecture réussie ensuite : plus d'issue illisible, l'arrêt passe.
    expect((await a.call('recordingShares.stopAsManager', { shareId: id })).state).toBe('stopped');
    expect(isUnreadHere(s, id)).toBe(false);
  }, 60_000);

  it('MC47-M-1 : espace fermé pendant le balayage d’un arrêt : refus propre (`WORKSPACE_NOT_OPEN`), jamais une erreur interne', async () => {
    const { a, db, projectId, recording } = await ready();
    const { rec } = await recording();
    const t = new Date().toISOString();
    db.exec('BEGIN');
    for (let i = 0; i < SWEEP_BATCH * 2 + 1; i++) {
      db.run("INSERT INTO recording_shares (id, project_id, kind, author_account_id, sha256, size, state, state_at, state_by_account_id, retention_auto, recording_id, version, covering_scope, authorization_ref, created_at) VALUES (?, ?, 'transcript', 'acc', ?, 1, 'active', ?, 'acc', 0, ?, 1, 'future', 'a', ?)", `z${i}`, projectId, 'a'.repeat(64), t, rec.id, t);
    }
    db.exec('COMMIT');
    // Nouvelle session : mémoire vide, le balayage de l'arrêt lit plusieurs lots en rendant la main entre eux.
    const dir = a.requireSession().info.directory;
    await a.call('workspace.close');
    await a.call('workspace.open', { directory: dir });
    const stopping = a.call('recordingShares.stopAsManager', { shareId: 'z0' });
    await new Promise<void>((r) => setImmediate(r));
    await a.call('workspace.close');
    await expect(stopping).rejects.toMatchObject({ code: 'WORKSPACE_NOT_OPEN' });
  }, 120_000);

  it('MC46-M-8 : un identifiant de plus de 64 caractères est écarté de la lecture groupée (il ne bloque pas son lot)', async () => {
    const { a, db, projectId, recording } = await ready();
    const { rec } = await recording();
    const t = new Date().toISOString();
    for (const id of ['x'.repeat(65), 'court-refuse']) {
      db.run("INSERT INTO recording_shares (id, project_id, kind, author_account_id, sha256, size, state, state_at, state_by_account_id, retention_auto, recording_id, version, covering_scope, authorization_ref, created_at) VALUES (?, ?, 'transcript', 'acc', ?, 1, 'active', ?, 'acc', 0, ?, 1, 'future', 'a', ?)", id, projectId, 'a'.repeat(64), t, rec.id, t);
      db.run("INSERT INTO recording_share_contents (share_id, direction, account_id, project_id, kind, sha256, size, content, state) VALUES (?, 'published', 'acc', ?, 'transcript', ?, 1, x'00', 'held')", id, projectId, 'a'.repeat(64));
    }
    // Lecture simulée comme celle de K : tout le lot est refusé si un identifiant dépasse 64 caractères.
    const likeK = (async (_m: string, p: { createdIds: string[] }) => {
      if (p.createdIds.some((x) => x.length > 64)) throw new Error('VALIDATION');
      const byCreatedId: Record<string, { id: string; state: string; refusal: null }> = Object.create(null);
      for (const x of p.createdIds) byCreatedId[x] = { id: x, state: x === 'court-refuse' ? 'refused' : 'unknown', refusal: null };
      return { byCreatedId };
    }) as never;
    expect(await sweepRefusedPublished(a.requireSession(), likeK)).toBe(1);
    expect(db.get('SELECT 1 AS x FROM recording_share_contents WHERE share_id = ?', 'court-refuse')).toBeUndefined();
  }, 60_000);

  it('MC34-M-4 : partage arrêté ou purgé par une opération reçue : ligne `published` retirée hors rejeu (après la réception, et à l’ouverture)', async () => {
    const { a, db, account, recording } = await ready();
    const { rec } = await recording();
    const first = await a.call('recordingShares.publish', await prepared(a, rec.id));
    const second = await a.call('recordingShares.publish', await prepared(a, rec.id));
    const published = () => db.all<{ share_id: string }>("SELECT share_id FROM recording_share_contents WHERE direction = 'published' ORDER BY share_id").map((r) => r.share_id).sort();
    expect(published()).toEqual([first.id, second.id].sort());
    // Purge reçue (faite sur un autre poste) : le rejeu n'écrit aucune table propre au poste…
    expect(await replay(a, 'recordingShares.purgeAsManager', { shareId: first.id }, account, 'received')).toMatchObject({ ok: true });
    // … puis la ligne est retirée hors de l'opération.
    await settled();
    expect(published()).toEqual([second.id]);
    // À l'ouverture : un partage devenu non actif sans retrait (état écrit à la main) perd sa ligne `published`.
    db.run("UPDATE recording_shares SET state = 'stopped' WHERE id = ?", second.id);
    expect(published()).toEqual([second.id]);
    const dir = a.requireSession().info.directory;
    await a.call('workspace.close');
    await a.call('workspace.open', { directory: dir });
    expect(a.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM recording_share_contents WHERE direction = 'published'")!.n).toBe(0);
  }, 60_000);
});

describe('recordingShares.* : bout à bout avec un vrai point (capture, réplication, origine en retard)', () => {
  it('partage accepté au point, copie reçue par la lectrice choisie sur B seulement (texte absent des tables répliquées, de l’historique et des opérations), aucune copie chez un non-lecteur, rien après la purge ; origine en retard refusée au point', async () => {
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    const { projectId, owner, meetingId, recording } = await space(a);
    await authorize(a, true, false);
    // Lou : administratrice (elle règlera l'autorisation depuis son poste).
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const role = await a.call('access.createRole', { name: 'Administration', permissions: (['read', 'write', 'admin'] as const).map((nature) => ({ grant: { kind: 'nature' as const, nature }, scope: { kind: 'workspace' as const } })) });
    await a.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });
    // Max : ne lit qu'un autre projet (Bêta) ; son poste ne doit recevoir aucune copie.
    const beta = (await a.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' })).id;
    const max = await a.call('access.createAccount', { name: 'Max' });
    const betaReader = await a.call('access.createRole', { name: 'Lecture Bêta', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: beta } }] });
    await a.call('access.assign', { accountId: max.id, roleId: betaReader.id, scope: { kind: 'project', projectId: beta } });
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    await openPointWorkspace(p, join(root, 'point'), archive);
    const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, join(root, 'point')) });
    server.keepAliveTimeout = 120_000;
    servers.push(server);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: owner!.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    const b = app('Poste-de-Lou');
    await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'B') });
    // Après la jonction : Lou choisie sur son poste (cas réel, MC38-M-4) ; Max sur le poste C.
    await b.call('access.selectAccount', { accountId: lou.id });
    const c = app('Poste-de-Max');
    await c.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: max.id, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'C') });
    await c.call('access.selectAccount', { accountId: max.id });

    // 1. Partage capté sur A, accepté au point, reçu par B : métadonnées seulement.
    now = new Date(Date.now() + 1000);
    const { rec } = await recording();
    const first = await a.call('recordingShares.publish', await prepared(a, rec.id));
    const ops = a.requireSession().db.all<{ method: string; params: string; state: string }>("SELECT method, params, state FROM sync_ops WHERE method LIKE 'recordingShares.%'");
    expect(ops.map((o) => o.method)).toEqual(['recordingShares.publish']);
    await a.call('sync.syncNow');
    await b.call('sync.syncNow');
    await c.call('sync.syncNow');
    expect(a.requireSession().db.get<{ state: string }>("SELECT state FROM sync_ops WHERE method = 'recordingShares.publish'")!.state).toBe('applied');
    // Assertion de la revue MC37-K (variante V2) : aucun texte ni titre dans une table répliquée, `events.data` ou les
    // paramètres captés ; seule ligne qui porte le texte sur B : la copie reçue, détenue, de la lectrice choisie.
    const replicated = new Set(BACKEND_MODULES.flatMap((m) => m.replication?.replicatedTables ?? []));
    for (const [who, x] of [['point', p], ['poste B', b], ['poste C', c]] as const) {
      // Poste C joint réduit (Max ne lit que Bêta) : pas de ligne de partage, le projet est hors portée ; l'opération
      // reçue n'est pas applicable ici (tirage non filtré, reste de L1) et reste consignée en échec sans bloquer la file.
      expect(x.requireSession().db.get<{ id: string; state: string }>('SELECT id, state FROM recording_shares'), who).toEqual(x === c ? undefined : { id: first.id, state: 'active' });
      // Texte : cherché sans aucune exclusion (MC40-M-1).
      expect(tablesWith(x, TEXT), `${who} texte`).toEqual(x === b ? ['recording_share_contents'] : []);
      // Titre : hors de l'objet réunion du noyau (`items`, `events` : limite écrite, MC32-M-7, R-48).
      const titled = tablesWith(x, TITLE).filter((t) => t !== 'items' && t !== 'events');
      expect(titled, `${who} titre`).toEqual(x === b ? ['recording_share_contents'] : []);
      expect([...tablesWith(x, TEXT), ...titled].filter((t) => replicated.has(t)), `${who} (répliquées)`).toEqual([]);
      expect(JSON.stringify(x.requireSession().db.all('SELECT data FROM events')), who).not.toContain(TEXT);
      expect(JSON.stringify(x.requireSession().db.all("SELECT data FROM events WHERE entity_kind LIKE 'recording_share%'")), who).not.toContain(TITLE);
      expect(JSON.stringify(x.requireSession().db.all('SELECT params FROM sync_ops')), who).not.toContain(TEXT);
    }
    const copies = (x: BackendApp) => x.requireSession().db.all<{ direction: string; account_id: string; state: string; content: Uint8Array | null }>('SELECT direction, account_id, state, content FROM recording_share_contents');
    expect(copies(b).filter((r) => r.content && Buffer.from(r.content).toString('utf8').includes(TEXT)).map((r) => [r.direction, r.account_id, r.state])).toEqual([['received', lou.id, 'held']]);
    expect((await b.call('access.myPermissions', {})).capabilities.find((x) => x.method === 'projects.get')?.decision).not.toBe('denied');
    expect((await b.call('recordingShares.content', { shareId: first.id })).text).toBe(TEXT);
    // Poste d'un compte qui ne lit pas le projet : aucune copie reçue.
    expect(copies(c).filter((r) => r.direction === 'received')).toEqual([]);
    expect(JSON.stringify(ops)).not.toContain(TEXT);
    expect(JSON.stringify(ops)).not.toContain(TITLE);

    // 2. Origine en retard : A prépare avec l'autorisation A1 ; Lou retire puis réactive « à venir » sur B (A2, A3).
    now = new Date(Date.now() + 2000);
    const { rec: second } = await recording();
    const stale = await prepared(a, second.id);
    await b.call('access.selectAccount', { accountId: lou.id }).catch(() => undefined);
    now = new Date(Date.now() + 3000);
    await authorize(b, false, false);
    now = new Date(Date.now() + 4000);
    await authorize(b, true, false);
    await b.call('sync.syncNow');
    // A, pas encore à jour : le partage passe à l'origine (A1 y est encore en vigueur), puis le point le refuse.
    const late = await a.call('recordingShares.publish', stale);
    await a.call('sync.syncNow');
    const refused = a.requireSession().db.get<{ state: string; error: string | null }>('SELECT state, error FROM sync_ops WHERE method = ? ORDER BY local_seq DESC LIMIT 1', 'recordingShares.publish')!;
    expect(refused.state).toBe('refused');
    expect(refused.error ?? '').toMatch(/retirée ou remplacée/);
    expect(p.requireSession().db.all<{ id: string }>('SELECT id FROM recording_shares').map((r) => r.id)).toEqual([first.id]);
    expect(p.requireSession().db.get('SELECT 1 AS x FROM recording_shares WHERE id = ?', late.id)).toBeUndefined();
    expect(projectId).toBeTruthy();

    // 3. MC35-M-1, opérations croisées : Lou purge sur B (pas encore envoyée) ; Camille arrête sur A, envoyé d'abord.
    const stateOn = (x: BackendApp, id: string) => x.requireSession().db.get<{ state: string }>('SELECT state FROM recording_shares WHERE id = ?', id)!.state;
    await b.call('sync.syncNow');
    expect(stateOn(b, first.id)).toBe('active');
    await b.call('recordingShares.purgeAsManager', { shareId: first.id });
    await a.call('recordingShares.stop', { shareId: first.id });
    await a.call('sync.syncNow');
    await b.call('sync.syncNow');
    await a.call('sync.syncNow');
    for (const [who, x] of [['point', p], ['A', a], ['B', b]] as const) expect(stateOn(x, first.id), who).toBe('purged');
    // Après la purge : plus aucun texte sur B (copie supprimée partout), au point ni sur C (MC41-M-2) ; sur A, seulement
    // dans la transcription d'origine : la ligne `published` du partage `late`, refusé au point à l'étape 2, est retirée
    // hors rejeu (MC36-M-2, MC41-M-1).
    await b.call('sync.syncNow');
    await c.call('sync.syncNow');
    await settled();
    for (const [who, x] of [['point', p], ['B', b], ['C', c]] as const) {
      expect(tablesWith(x, TEXT), `${who} après la purge (texte)`).toEqual([]);
      expect(tablesWith(x, TITLE).filter((t) => t !== 'items' && t !== 'events'), `${who} après la purge (titre, MC40-M-2)`).toEqual([]);
    }
    // Retrait sur appel (MC43-M-1) : la lecture des partages par l'écran le fait ; le partage refusé y est montré comme tel,
    // jamais « actif », sans action (MC44-M-4 (b)).
    const listedOnA = await a.call('recordingShares.list');
    expect(tablesWith(a, TEXT), 'A après la purge (texte)').toEqual(['recording_transcripts']);
    expect(listedOnA.find((x) => x.id === late.id)).toMatchObject({ state: 'refused_at_point', actions: { stop: false, stopAsManager: false, purge: false, purgeAsManager: false } });
    expect(listedOnA.filter((x) => x.state === 'refused_at_point').map((x) => x.id)).toEqual([late.id]);
    expect(copies(b).filter((r) => r.content && Buffer.from(r.content).toString('utf8').includes(TEXT))).toEqual([]);

    // 4. MC35-M-2, réglage local refusé au point : la portée reçue ne s'élargit pas sur B.
    const since = async (x: BackendApp) => (await x.call('recordingShares.authorization'))!.future;
    now = new Date(Date.now() + 10_000);
    await authorize(a, false, false);
    await a.call('sync.syncNow');
    await b.call('sync.syncNow');
    expect((await since(b)).active).toBe(false);
    now = new Date(Date.now() + 11_000);
    await authorize(b, true, false); // hors ligne, sur B (t1)
    now = new Date(Date.now() + 12_000);
    await authorize(a, true, false); // sur A (t2), envoyé d'abord
    await a.call('sync.syncNow');
    await b.call('sync.syncNow');
    const onPoint = (await since(p)).since;
    expect((await since(b)).since).toBe(onPoint);
    expect((await since(a)).since).toBe(onPoint);
    expect(b.requireSession().db.get<{ state: string }>("SELECT state FROM sync_ops WHERE method = 'recordingShares.setAuthorization' ORDER BY local_seq DESC LIMIT 1")!.state).toBe('refused');

    // 5. MC36-M-1 (E2), décisions croisées sur une demande : Lou accepte sur B (pas encore envoyé) ; Camille refuse sur A,
    // envoyé d'abord. Le point refuse la décision de B ; la décision du point, reçue, s'applique sur B (écart consigné).
    const grant = await a.call('recordingShares.requestGrant', { recordingId: rec.id, projectId, meetingId });
    await a.call('sync.syncNow');
    await b.call('sync.syncNow');
    now = new Date(Date.now() + 20_000);
    await b.call('recordingShares.decideGrant', { grantId: grant.id, accepted: true });
    await a.call('recordingShares.decideGrant', { grantId: grant.id, accepted: false });
    await a.call('sync.syncNow');
    await b.call('sync.syncNow');
    const grantOn = (x: BackendApp) => x.requireSession().db.get<{ state: string }>('SELECT state FROM recording_share_grants WHERE id = ?', grant.id)!.state;
    for (const [who, x] of [['point', p], ['A', a], ['B', b]] as const) expect(grantOn(x), who).toBe('refused');
    expect(b.requireSession().db.get<{ state: string }>("SELECT state FROM sync_ops WHERE method = 'recordingShares.decideGrant' ORDER BY local_seq DESC LIMIT 1")!.state).toBe('refused');
    expect(b.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'recording_share_gap' AND entity_id = ?", grant.id)!.n).toBe(1);
    expect(p.requireSession().db.get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE entity_kind = 'recording_share_gap'")!.n).toBe(0);

    // 6. MC36-M-2 (E3) : Camille retire tout sur A (t1), envoyé ; Lou, hors ligne sur B, règle plus tard (t2 > t1) en gardant
    // « à venir » et en activant « anciens » : refusé au point. Sa ligne, plus récente, n'est plus « en vigueur » sur B.
    await b.call('sync.syncNow');
    now = new Date(Date.now() + 30_000);
    await authorize(a, false, false);
    await a.call('sync.syncNow');
    now = new Date(Date.now() + 31_000);
    expect((await since(b)).active).toBe(true);
    await authorize(b, true, true);
    const local = b.requireSession().db.get<{ id: string }>('SELECT id FROM recording_share_authorizations ORDER BY set_at DESC, id DESC LIMIT 1')!.id;
    await b.call('sync.syncNow');
    expect((await b.call('sync.operationState', { createdId: local })).state).toBe('refused');
    // La ligne de B reste dans la table (la plus récente), mais l'autorisation en vigueur est celle du point.
    expect(b.requireSession().db.get<{ id: string }>('SELECT id FROM recording_share_authorizations ORDER BY set_at DESC, id DESC LIMIT 1')!.id).toBe(local);
    const onB = (await b.call('recordingShares.authorization'))!;
    const atPoint = (await p.call('recordingShares.authorization'))!;
    expect([onB.future, onB.past, onB.updatedAt]).toEqual([atPoint.future, atPoint.past, atPoint.updatedAt]);
    expect([onB.future.active, onB.past.active]).toEqual([false, false]);
    // Un nouveau réglage de B, calculé sur la ligne en vigueur, est accepté au point.
    now = new Date(Date.now() + 32_000);
    await authorize(b, true, false);
    await b.call('sync.syncNow');
    expect(b.requireSession().db.get<{ state: string }>("SELECT state FROM sync_ops WHERE method = 'recordingShares.setAuthorization' ORDER BY local_seq DESC LIMIT 1")!.state).toBe('applied');
    expect((await since(p)).active).toBe(true);

    // 7. MC42-M-2, côté origine : Lou retire tout sur B, envoyé ; Camille, hors ligne sur A, règle plus tard en gardant
    // « à venir » et en activant « anciens » : refusé au point. Sur A, l'aperçu n'est plus autorisé et un partage fait
    // avec la référence refusée est refusé à l'origine.
    await a.call('sync.syncNow');
    now = new Date(Date.now() + 40_000);
    const { rec: third } = await recording();
    now = new Date(Date.now() + 41_000);
    await authorize(b, false, false);
    await b.call('sync.syncNow');
    now = new Date(Date.now() + 42_000);
    await authorize(a, true, true);
    const refusedRef = a.requireSession().db.get<{ id: string }>('SELECT id FROM recording_share_authorizations ORDER BY set_at DESC, id DESC LIMIT 1')!.id;
    const beforeRefusal = await a.call('recordingShares.preview', { recordingId: third.id, kind: 'transcript' });
    expect(beforeRefusal.allowed).toBe(true);
    await a.call('sync.syncNow');
    expect((await a.call('sync.operationState', { createdId: refusedRef })).state).toBe('refused');
    const afterRefusal = await a.call('recordingShares.preview', { recordingId: third.id, kind: 'transcript' });
    expect(afterRefusal.allowed).toBe(false);
    const withRefused = { ...(await (async () => ({
      recordingId: third.id, projectId, kind: 'transcript' as const, version: afterRefusal.version!, sizeBytes: afterRefusal.sizeBytes!, contentSha256: afterRefusal.contentSha256!,
      coveringScope: beforeRefusal.coveringScope!, authorizationRef: refusedRef, authorAccountId: owner!.id, retention,
    }))()) };
    expect(await cause(a.call('recordingShares.publish', withRefused))).toMatch(/^FORBIDDEN/);

    // 8. MC45-M-4 : un partage connu refusé au point refuse aussi l'arrêt et la purge (comme l'affichage), sur A.
    for (const m of ['recordingShares.stop', 'recordingShares.stopAsManager', 'recordingShares.purge', 'recordingShares.purgeAsManager'] as const) {
      expect(await cause(a.call(m, { shareId: late.id })), m).toBe('CONFLICT not_active');
    }
    expect(a.requireSession().db.get<{ state: string }>('SELECT state FROM recording_shares WHERE id = ?', late.id)!.state).toBe('active');
    // MC45-M-3 : après une réouverture, le partage refusé est toujours reconnu (ici l'arrêt est le premier appel, puis
    // `list` le montre refusé).
    const dirA = a.requireSession().info.directory;
    await a.call('workspace.close');
    await a.call('workspace.open', { directory: dirA });
    // Premier appel de la session : l'arrêt attend le balayage et reste refusé.
    expect(await cause(a.call('recordingShares.stopAsManager', { shareId: late.id }))).toBe('CONFLICT not_active');
    expect((await a.call('recordingShares.list')).find((x) => x.id === late.id)?.state).toBe('refused_at_point');
  }, 120_000);
});

describe('recordingShares.* : conservation automatique (R-31, ADK9-7 — réglage du responsable, file `retire`, application explicite)', () => {
  async function ready() {
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    const ctx = await space(a);
    await authorize(a, true, true);
    const account = { id: ctx.owner!.id, name: ctx.owner!.name };
    const db = a.requireSession().db;
    /** Titulaire du jeton confirmé (`sync_state`), comme le ferait K après un aller-retour au point. */
    const holder = () =>
      db.run(`INSERT INTO sync_state (key, value) VALUES ('token_account', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, JSON.stringify({ id: account.id, name: account.name }));
    const outbox = () => db.all<{ id: string; method: string; params: string; account_id: string }>('SELECT * FROM recording_share_outbox ORDER BY created_at, id');
    return { a, db, account, holder, outbox, ...ctx };
  }

  it('réglage du responsable : lu, idempotent, rejoué ; « automatic » refusé tant qu’il est inactif ou retiré', async () => {
    const { a, db, account, recording } = await ready();
    expect(await a.call('recordingShares.autoRetention')).toBeNull();
    const { rec } = await recording();
    const due = new Date(Date.now() + 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z');
    const retentionAuto = { durationDays: 1, justification: 'Suivi du comité', dueAt: due, automatic: true };
    // Jamais activée (aucune ligne) : refus à la publication, rien n’est écrit.
    expect(await cause(a.call('recordingShares.publish', await prepared(a, rec.id, { retention: retentionAuto })))).toBe('VALIDATION');
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_shares')!.n).toBe(0);
    // Activation : le réglage est lu, une seconde écriture identique n’ajoute pas de ligne ; rejouable tel quel.
    const set = await a.call('recordingShares.setAutoRetention', { enabled: true });
    expect(set).toMatchObject({ enabled: true, setByAccountId: account.id });
    const n = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_share_auto_retention')!.n;
    await a.call('recordingShares.setAutoRetention', { enabled: true });
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_share_auto_retention')!.n).toBe(n);
    // Le rejeu représente un nouveau réglage : une date strictement postérieure est requise.
    now = new Date(Date.parse(set.setAt) + 1);
    const replayed = await replay(a, 'recordingShares.setAutoRetention', { enabled: true }, account, 'point', [newId()]);
    expect(replayed, JSON.stringify(replayed)).toMatchObject({ ok: true });
    expect(db.get<{ n: number }>('SELECT COUNT(*) AS n FROM recording_share_auto_retention')!.n).toBe(n + 1);
    // Partage « automatique » admis : la règle portée est écrite (retention_auto = 1) et rendue.
    const share = await a.call('recordingShares.publish', await prepared(a, rec.id, { retention: retentionAuto }));
    expect(share.retention).toMatchObject({ automatic: true, dueAt: due, durationDays: 1 });
    expect(db.get<{ retention_auto: number }>('SELECT retention_auto FROM recording_shares WHERE id = ?', share.id)!.retention_auto).toBe(1);
    // Réglage retiré : date distincte, sans dépendre de la vitesse des appels du test.
    now = new Date(now!.getTime() + 1);
    await a.call('recordingShares.setAutoRetention', { enabled: false });
    expect((await a.call('recordingShares.autoRetention'))?.enabled).toBe(false);
    const { rec: second } = await recording();
    expect(await cause(a.call('recordingShares.publish', await prepared(a, second.id, { retention: retentionAuto })))).toBe('VALIDATION');
    expect((await a.call('recordingShares.list'))[0]!.retention?.automatic).toBe(true);
  }, 60_000);

  it('balayage : partage « automatique » échu → `retire` en file, exécuté sous le titulaire ; un seul élément ; non automatique ou non échu : rien', async () => {
    const { a, account, holder, outbox, recording } = await ready();
    await a.call('recordingShares.setAutoRetention', { enabled: true });
    const { rec } = await recording();
    const due = new Date(Date.now() + 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z');
    const auto1 = await a.call('recordingShares.publish', await prepared(a, rec.id, { retention: { durationDays: 1, justification: 'Suivi', dueAt: due, automatic: true } }));
    const { rec: rec3 } = await recording();
    const manual = await a.call('recordingShares.publish', await prepared(a, rec3.id, { retention: { durationDays: 1, justification: 'Suivi', dueAt: due, automatic: false } }));
    // Titulaire du jeton inconnu : le balayage ne dépose rien (l’élément resterait sans exécutant).
    now = new Date(Date.parse(due) + 1000);
    expect(sweepRetentionDue(a.requireSession())).toBe(0);
    expect(outbox()).toEqual([]);
    // Titulaire confirmé : le partage « automatique » échu est mis en file, une seule fois, sous le titulaire.
    holder();
    expect(sweepRetentionDue(a.requireSession())).toBe(1);
    expect(sweepRetentionDue(a.requireSession())).toBe(0);
    const els = outbox();
    expect(els.length).toBe(1);
    expect(els[0]).toMatchObject({ method: 'recordingShares.retire', account_id: account.id });
    expect(JSON.parse(els[0]!.params)).toEqual({ shareId: auto1.id });
    // L’élément s’exécute comme appel de premier niveau : le partage se retire, l’élément est consommé.
    expect((await a.call('recordingShares.retire', { shareId: auto1.id })).state).toBe('retired');
    expect(outbox()).toEqual([]);
    const shown = await a.call('recordingShares.list');
    expect(shown.find((x) => x.id === auto1.id)?.state).toBe('retired');
    expect(shown.find((x) => x.id === manual.id)?.state).toBe('active');
  }, 60_000);

  it('application explicite : `retireNow` dépose `retire` (un seul élément) ; pas échu → `deadline_not_reached` ; inactif → `not_active` ; inconnu → NOT_FOUND', async () => {
    const { a, outbox, recording } = await ready();
    const { rec } = await recording();
    const due = new Date(Date.now() + 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z');
    const share = await a.call('recordingShares.publish', await prepared(a, rec.id, { retention: { durationDays: 1, justification: 'Suivi', dueAt: due, automatic: false } }));
    expect(await cause(a.call('recordingShares.retireNow', { shareId: share.id }))).toBe('CONFLICT deadline_not_reached');
    now = new Date(Date.parse(due) + 1000);
    expect(await a.call('recordingShares.retireNow', { shareId: share.id })).toBeNull();
    expect(await a.call('recordingShares.retireNow', { shareId: share.id })).toBeNull();
    expect(outbox().length).toBe(1);
    expect((await a.call('recordingShares.retire', { shareId: share.id })).state).toBe('retired');
    expect(await cause(a.call('recordingShares.retireNow', { shareId: share.id }))).toBe('CONFLICT not_active');
    expect(await cause(a.call('recordingShares.retireNow', { shareId: newId() }))).toBe('NOT_FOUND');
  }, 60_000);

  it('le partage « automatique » existant se retire même si le réglage est retiré entre-temps (règle portée, (c))', async () => {
    const { a, holder, outbox, recording } = await ready();
    await a.call('recordingShares.setAutoRetention', { enabled: true });
    const { rec } = await recording();
    const due = new Date(Date.now() + 86_400_000).toISOString().replace(/\.\d+Z$/, 'Z');
    const share = await a.call('recordingShares.publish', await prepared(a, rec.id, { retention: { durationDays: 1, justification: 'Suivi', dueAt: due, automatic: true } }));
    await a.call('recordingShares.setAutoRetention', { enabled: false });
    holder();
    now = new Date(Date.parse(due) + 1000);
    expect(sweepRetentionDue(a.requireSession())).toBe(1);
    expect(outbox().length).toBe(1);
    expect((await a.call('recordingShares.retire', { shareId: share.id })).state).toBe('retired');
  }, 60_000);
});

describe('recordingShares.publishProposals : publication des propositions extraites (EC-54)', () => {
  /** Espace équipe + transcription + assistant ; extraction en brouillons. */
  async function ready() {
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    const ctx = await space(a);
    let c = await a.call('providers.create', { providerId: 'openai', baseUrl: assistant.base.openai, model: 'modele-simule-a' });
    c = await a.call('providers.setKey', { id: c.id, key: KEY });
    await a.call('providers.test', { id: c.id });
    c = await a.call('providers.get', { id: c.id });
    const assistantCfg = await a.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
    const extracted = async () => {
      const { t } = await ctx.recording();
      const input = { transcriptId: t.id, configId: assistantCfg.id, targetTypeKey: 'action' };
      const ex = await a.call('recordings.previewExtraction', input);
      const r = await a.call('recordings.extractActions', { ...input, fingerprint: ex.assistant.fingerprint });
      const detail = await a.call('recordings.transcript', { id: t.id });
      return { t, r, detail };
    };
    const paramsOf = (extractionId: string, drafts: { proposalId: string; targetTypeKey: string; title: string; fields: FieldValues }[]) => ({
      extractionId,
      projectId: ctx.projectId,
      proposals: drafts.map((d) => ({ proposalId: d.proposalId, targetTypeKey: d.targetTypeKey, payload: { title: d.title, fields: d.fields } })),
    });
    return { a, db: a.requireSession().db, extracted, paramsOf, ...ctx };
  }

  it('brouillons présentés, publication en une opération, déjà publiée, brouillons modifiés, refus partiel nommé', async () => {
    const { a, db, projectId, extracted, paramsOf } = await ready();
    const { t, r } = await extracted();
    // Extraction en équipe : propositions présentées, **pas** créées (EC-54).
    expect(r.run.outcome).toBe('drafted');
    expect(r.proposals).toEqual([]);
    expect(r.drafts.map((d) => d.title)).toEqual(['Envoyer le compte rendu aux participants', 'Préparer le budget révisé']);
    expect(await a.call('proposals.list', { projectId })).toEqual([]);
    // La citation du texte est rangée sur le poste, clé du futur identifiant de proposition.
    const first = r.drafts[0]!;
    expect(db.get<{ excerpt: string }>('SELECT excerpt FROM recording_excerpts WHERE proposal_id = ?', first.proposalId)!.excerpt).toContain('TEXTE-PRIVE');
    const extraction = (await a.call('recordings.transcript', { id: t.id })).extractions.find((x) => x.state === 'to_publish')!;
    expect(extraction.drafts.map((d) => [d.title, d.targetTypeKey])).toEqual([
      ['Envoyer le compte rendu aux participants', 'action'],
      ['Préparer le budget révisé', 'action'],
    ]);

    // Brouillons modifiés ou incomplets : refus, rien n'est écrit.
    const wrong = paramsOf(extraction.id, extraction.drafts);
    wrong.proposals[0]!.proposalId = newId();
    expect(await cause(a.call('recordingShares.publishProposals', wrong))).toBe('CONFLICT drafts_mismatch');
    const subset = paramsOf(extraction.id, extraction.drafts.slice(0, 1));
    expect(await cause(a.call('recordingShares.publishProposals', subset))).toBe('CONFLICT drafts_mismatch');
    // Refus partiel (conception (v)) : le type de la 2e proposition n'existe pas — toute la publication est refusée,
    // l'erreur nomme la proposition ; l'extraction reste à publier.
    const badType = paramsOf(extraction.id, extraction.drafts);
    badType.proposals[1]!.targetTypeKey = 'type_inexistant';
    await expect(a.call('recordingShares.publishProposals', badType)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Proposition 2 sur 2/) });
    expect(await a.call('proposals.list', { projectId })).toEqual([]);
    expect((await a.call('recordings.transcript', { id: t.id })).extractions.find((x) => x.id === extraction.id)!.state).toBe('to_publish');

    // Publication nominale : les deux propositions en une opération, identifiants des brouillons imposés.
    const published = await a.call('recordingShares.publishProposals', paramsOf(extraction.id, extraction.drafts));
    expect(published.proposals.map((x) => x.id)).toEqual(extraction.drafts.map((d) => d.proposalId));
    expect(published.proposals.map((x) => [x.sourceKind, x.sourceId, x.status])).toEqual([
      ['ai', null, 'pending'],
      ['ai', null, 'pending'],
    ]);
    for (const p of published.proposals) expect(p.sourceExcerpt).toMatch(/enregistrement non partagé/);
    expect((await a.call('recordings.transcript', { id: t.id })).extractions.find((x) => x.id === extraction.id)!.state).toBe('published');
    // Ni citation ni texte de transcription dans la ligne répliquée.
    expect(JSON.stringify(published.proposals)).not.toContain('TEXTE-PRIVE');
    // Déjà publiée : refus, aucune proposition en double.
    expect(await cause(a.call('recordingShares.publishProposals', paramsOf(extraction.id, extraction.drafts)))).toBe('CONFLICT already_published');
    expect(await a.call('proposals.list', { projectId })).toHaveLength(2);
    // Extraction et brouillons : propres au poste (jamais répliqués).
    expect(db.get<{ state: string }>('SELECT state FROM recording_extractions WHERE id = ?', extraction.id)!.state).toBe('published');
  }, 60_000);

  it('compte sans le droit de proposer sur le type : publication refusée, erreur nommée', async () => {
    const { a, projectId, extracted, paramsOf } = await ready();
    const { t, r } = await extracted();
    expect(r.run.outcome).toBe('drafted');
    const extraction = (await a.call('recordings.transcript', { id: t.id })).extractions.find((x) => x.state === 'to_publish')!;
    // Lou : lecture de l'espace + la capacité `publishProposals`, SANS `proposals.create` — l'appel est admis, la
    // décision « droit de proposer » des écritures de service (D3-3) refuse la première proposition.
    const owner = (await a.call('access.status', undefined)).currentAccount!;
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const role = await a.call('access.createRole', {
      name: 'Sans proposition',
      permissions: [
        { grant: { kind: 'nature' as const, nature: 'read' as const }, scope: { kind: 'workspace' as const } },
        { grant: { kind: 'capability' as const, method: 'recordingShares.publishProposals' }, scope: { kind: 'workspace' as const } },
      ],
    });
    await a.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });
    await a.call('access.selectAccount', { accountId: lou.id });
    const res = await a.call('recordingShares.publishProposals', paramsOf(extraction.id, extraction.drafts)).then(() => 'OK', (e: { code?: string; message?: string }) => `${e.code} ${e.message}`);
    expect(res).toMatch(/FORBIDDEN.*Proposition 1 sur 2|Proposition 1 sur 2.*FORBIDDEN|FORBIDDEN/);
    expect(await a.call('proposals.list', { projectId })).toEqual([]);
    await a.call('access.selectAccount', { accountId: owner.id });
    // Le propriétaire peut publier ensuite (l'extraction est restée à publier).
    const published = await a.call('recordingShares.publishProposals', paramsOf(extraction.id, extraction.drafts));
    expect(published.proposals).toHaveLength(2);
  }, 60_000);
});

describe('recordingShares.* : sorte audio (CH-P2 — enveloppe v2, borne propre, copie en fichier)', () => {
  /** Paramètres d'un `publish` audio tirés de l'aperçu (même parcours que l'écran). */
  async function preparedAudio(a: BackendApp, recordingId: string, extra: Record<string, unknown> = {}) {
    const pv = await a.call('recordingShares.preview', { recordingId, kind: 'audio' });
    expect(pv.allowed, `aperçu audio : ${pv.refusal}`).toBe(true);
    expect(pv.kind).toBe('audio');
    expect(pv.version).toBe(1);
    expect(pv.maxBytes).toBe(RECORDING_SHARE_AUDIO_ENVELOPE_MAX_BYTES);
    return {
      recordingId,
      projectId: pv.projectId,
      kind: 'audio' as const,
      version: pv.version!,
      sizeBytes: pv.sizeBytes!,
      contentSha256: pv.contentSha256!,
      coveringScope: pv.coveringScope!,
      authorizationRef: pv.authorizationRef!,
      authorAccountId: a.requireSession().actor.id,
      retention,
      ...extra,
    };
  }
  const audioRow = (a: BackendApp, id: string) =>
    a.requireSession().db.get<{ file_path: string; file_name: string; mime_type: string; size: number; sha256: string }>(
      'SELECT file_path, file_name, mime_type, size, sha256 FROM recordings WHERE id = ?',
      id,
    )!;

  it('origine : aperçu, enveloppe v2 déposée (octets du fichier), aucun octet audio dans les opérations ni l’historique ; refus fichier manquant, altéré, supprimé, hors espace ou trop grand', async () => {
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    const { meetingId, recording } = await space(a);
    await authorize(a, true, false);
    const { rec } = await recording();
    const row = audioRow(a, rec.id);
    const source = readFileSync(join(a.requireSession().info.directory, row.file_path));

    // Aperçu audio : taille et empreinte de l'enveloppe v2, borne propre.
    const pv = await a.call('recordingShares.preview', { recordingId: rec.id, kind: 'audio' });
    expect(pv.sizeBytes).toBeGreaterThan(source.length);
    expect(pv.contentSha256).toMatch(/^[0-9a-f]{64}$/);

    // Publication : ligne `published` avec l'enveloppe v2 (en-tête JSON + octets bruts du fichier).
    const share = await a.call('recordingShares.publish', await preparedAudio(a, rec.id));
    expect(share.kind).toBe('audio');
    expect(share.version).toBe(1);
    const content = a.requireSession().db.get<{ content: Uint8Array; kind: string }>("SELECT content, kind FROM recording_share_contents WHERE share_id = ? AND direction = 'published'", share.id)!;
    expect(content.kind).toBe('audio');
    const e = decodeRecordingShareEnvelope(content.content);
    expect(e.kind).toBe('audio');
    if (e.kind !== 'audio') throw new Error('enveloppe attendue : audio');
    expect(Buffer.compare(Buffer.from(e.audio), source)).toBe(0);
    expect(e.mime).toBe(row.mime_type);
    expect(e.fileName).toBe(row.file_name);
    expect(e.meetingTitle).toBe(TITLE);

    // Aucun octet audio, nom de fichier ni titre dans les opérations captées ni l'historique répliqué.
    const ops = a.requireSession().db.all<{ params: string }>("SELECT params FROM sync_ops WHERE method LIKE 'recordingShares.%'");
    for (const o of ops) {
      expect(o.params).not.toContain(row.file_name);
      expect(o.params).not.toContain('RIFF');
    }
    expect(JSON.stringify(a.requireSession().db.all("SELECT data FROM events WHERE entity_kind LIKE 'recording_share%'"))).not.toContain(row.file_name);

    // Empreinte préparée périmée : refus de préparer à nouveau.
    const params = await preparedAudio(a, rec.id);
    expect(await cause(a.call('recordingShares.publish', { ...params, contentSha256: 'f'.repeat(64) }))).toMatch(/^CONFLICT/);

    // Fichier altéré ou manquant : rien n'est partagé (intégrité revérifiée à la lecture).
    const abs = join(a.requireSession().info.directory, row.file_path);
    writeFileSync(abs, Buffer.concat([Buffer.from(source.subarray(0, 4)), Buffer.alloc(source.length - 4, 9)]));
    expect(await cause(a.call('recordingShares.publish', params))).toBe('CONFLICT');
    writeFileSync(abs, source);
    rmSync(abs);
    expect(await cause(a.call('recordingShares.publish', params))).toBe('CONFLICT');
    writeFileSync(abs, source);

    // Audio supprimé par la conservation : refus à l'aperçu comme à la publication.
    a.requireSession().db.run('UPDATE recordings SET audio_deleted_at = ? WHERE id = ?', now?.toISOString() ?? new Date().toISOString(), rec.id);
    expect(await cause(a.call('recordingShares.preview', { recordingId: rec.id, kind: 'audio' }))).toBe('CONFLICT');
    a.requireSession().db.run('UPDATE recordings SET audio_deleted_at = NULL WHERE id = ?', rec.id);

    // Chemin hors des fichiers de l'espace : refus (défense en profondeur).
    a.requireSession().db.run('UPDATE recordings SET file_path = ? WHERE id = ?', join('..', '..', 'dehors.wav'), rec.id);
    expect(await cause(a.call('recordingShares.publish', params))).toBe('CONFLICT');
    a.requireSession().db.run('UPDATE recordings SET file_path = ? WHERE id = ?', row.file_path, rec.id);

    // Borne propre : au-delà de RECORDING_SHARE_AUDIO_MAX_BYTES (déclaré), refus `too_large` avant lecture.
    a.requireSession().db.run('UPDATE recordings SET size = ? WHERE id = ?', RECORDING_SHARE_AUDIO_MAX_BYTES + 1, rec.id);
    expect(await cause(a.call('recordingShares.publish', params))).toBe('VALIDATION too_large');
    a.requireSession().db.run('UPDATE recordings SET size = ? WHERE id = ?', row.size, rec.id);

    // La sorte `audio` respecte les mêmes gardes que la transcription : accord retiré.
    a.requireSession().db.run('UPDATE recording_consents SET decision = ? WHERE meeting_id = ?', 'withdrawn', meetingId);
    expect((await a.call('recordingShares.preview', { recordingId: rec.id, kind: 'audio' })).refusal).toBe('consent_withdrawn');
  }, 60_000);

  it('deux postes : copie audio reçue, métadonnées lues, fichier matérialisé sous share-copies (octets et empreinte identiques, chemin dans l’espace) ; sorte inconnue tolérée', async () => {
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    const { projectId, owner, recording } = await space(a);
    await authorize(a, true, false);
    const lou = await a.call('access.createAccount', { name: 'Lou' });
    const role = await a.call('access.createRole', { name: 'Administration', permissions: (['read', 'write', 'admin'] as const).map((nature) => ({ grant: { kind: 'nature' as const, nature }, scope: { kind: 'workspace' as const } })) });
    await a.call('access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });
    const archive = join(root, 'etat-initial.zip');
    await a.call('backup.create', { destination: archive });
    const p = app('Point');
    await openPointWorkspace(p, join(root, 'point'), archive);
    const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, join(root, 'point')) });
    server.keepAliveTimeout = 120_000;
    servers.push(server);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await a.call('sync.configure', { url, profile: 'poste' });
    await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: owner!.id, bootstrapToken: BOOT })).token });
    await a.call('sync.register');
    const b = app('Poste-de-Lou');
    await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'B') });
    await b.call('access.selectAccount', { accountId: lou.id });

    // Partage audio sur A : copie `held` reçue sur B avec métadonnées, jamais les octets dans une opération.
    const { rec } = await recording();
    const row = audioRow(a, rec.id);
    const source = readFileSync(join(a.requireSession().info.directory, row.file_path));
    const share = await a.call('recordingShares.publish', await preparedAudio(a, rec.id));
    await a.call('sync.syncNow');
    await b.call('sync.syncNow');
    expect(a.requireSession().db.get<{ state: string }>("SELECT state FROM sync_ops WHERE method = 'recordingShares.publish'")!.state).toBe('applied');
    const copy = b.requireSession().db.get<{ kind: string; state: string; sha256: string; size: number; content: Uint8Array }>(
      "SELECT kind, state, sha256, size, content FROM recording_share_contents WHERE share_id = ? AND direction = 'received'",
      share.id,
    )!;
    expect(copy.kind).toBe('audio');
    expect(copy.state).toBe('held');
    // Intégrité : empreinte du couple (contenu adressé), revérifiée à la réception.
    expect(createHash('sha256').update(copy.content).digest('hex')).toBe(copy.sha256);
    expect(copy.size).toBe(copy.content.length);
    expect(b.requireSession().db.get<{ kind: string }>('SELECT kind FROM recording_shares WHERE id = ?', share.id)!.kind).toBe('audio');
    for (const o of b.requireSession().db.all<{ params: string }>('SELECT params FROM sync_ops')) {
      expect(o.params).not.toContain(row.file_name);
    }

    // `received` distingue la sorte ; `content` rend les métadonnées seulement (texte null).
    const received = await b.call('recordingShares.received');
    expect(received.find((x) => x.shareId === share.id)).toMatchObject({ kind: 'audio', state: 'held', meetingDate: DATE });
    const meta = await b.call('recordingShares.content', { shareId: share.id });
    expect(meta).toMatchObject({ kind: 'audio', text: null, mime: row.mime_type, fileName: row.file_name, audioBytes: source.length, meetingTitle: TITLE, meetingDate: DATE });

    // `copyFile` : octets identiques écrits sous share-copies, chemin rendu dans l'espace (pour shell.openPath).
    const dirB = b.requireSession().info.directory;
    const f = await b.call('recordingShares.copyFile', { shareId: share.id });
    expect(f.absolutePath.startsWith(join(dirB, 'files', 'recordings', 'share-copies') + sep)).toBe(true);
    expect(f.absolutePath.endsWith(`-${row.file_name}`)).toBe(true);
    expect(Buffer.compare(readFileSync(f.absolutePath), source)).toBe(0);
    // `copyFile` sur un partage `transcript` : refus propre ; `content` d'une copie audio : jamais de texte.
    const { rec: second } = await recording();
    const share2 = await a.call('recordingShares.publish', await prepared(a, second.id));
    await a.call('sync.syncNow');
    await b.call('sync.syncNow');
    expect(await cause(b.call('recordingShares.copyFile', { shareId: share2.id }))).toBe('VALIDATION');
    expect((await b.call('recordingShares.content', { shareId: share2.id })).text).toBe(TEXT);

    // Sorte inconnue (poste ancien face à une sorte future) : la copie est listée, la lecture refuse proprement, rien ne plante.
    const fakeId = newId();
    b.requireSession().db.run(
      "INSERT INTO recording_shares (id, project_id, kind, author_account_id, sha256, size, state, state_at, state_by_account_id, recording_id, version, covering_scope, authorization_ref, created_at) VALUES (?, ?, 'video', ?, ?, ?, 'active', ?, ?, ?, 1, 'future', ?, ?)",
      fakeId,
      projectId,
      owner!.id,
      'a'.repeat(64),
      10,
      new Date().toISOString(),
      owner!.id,
      rec.id,
      'ref-inconnue',
      new Date().toISOString(),
    );
    b.requireSession().db.run(
      "INSERT INTO recording_share_contents (share_id, direction, account_id, project_id, kind, sha256, size, content, state, received_at, notice) VALUES (?, 'received', ?, ?, 'video', ?, ?, ?, 'held', ?, NULL)",
      fakeId,
      lou.id,
      projectId,
      'a'.repeat(64),
      3,
      new Uint8Array([1, 2, 3]),
      new Date().toISOString(),
    );
    const listed = await b.call('recordingShares.received');
    expect(listed.find((x) => x.shareId === fakeId)).toMatchObject({ kind: 'video', state: 'held' });
    expect(await cause(b.call('recordingShares.content', { shareId: fakeId }))).toBe('VALIDATION');
    expect(await cause(b.call('recordingShares.copyFile', { shareId: fakeId }))).toBe('VALIDATION');
    // Le partage audio reste lisible : arrêt par l'auteur, copie gardée et signalée.
    await a.call('recordingShares.stop', { shareId: share.id });
    await a.call('sync.syncNow');
    await b.call('sync.syncNow');
    await settled();
    expect((await b.call('recordingShares.received')).find((x) => x.shareId === share.id)?.state).not.toBe('held');
    expect(await cause(b.call('recordingShares.copyFile', { shareId: share.id }))).toBe('CONFLICT not_active');
  }, 120_000);
});
