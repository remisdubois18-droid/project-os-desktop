/**
 * FIN-A (UC-42, critère A1) : un accord d'enregistrement retiré enfile `recordingShares.flagConsentWithdrawn` pour chaque
 * partage actif de l'auteur sur cette réunion (file de K, `recording_share_outbox`), dans la transaction du retrait
 * (MC37-KF-7 : `enqueueShareCall` n'avait pas d'appelant pour cette méthode). Un partage déjà arrêté ou d'une autre
 * réunion n'est pas enfilé.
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
  /** Réunion de plus du même projet, avec accord, et son enregistrement transcrit. */
  const otherMeeting = async () => {
    const id = (await a.call('meetings.schedule', { projectId, title: 'Autre réunion', date: DATE })).meeting.id;
    await a.call('recordings.recordConsent', { meetingId: id, decision: 'granted', participantsInformed: true });
    mkdirSync(join(root, 'sources'), { recursive: true });
    const audio = join(root, 'sources', `autre-${++n}.wav`);
    writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, n)]));
    const rec = await a.call('recordings.importAudio', { meetingId: id, sourcePath: audio });
    const pv = await a.call('recordings.previewSend', { recordingId: rec.id, configId: config.id });
    await a.call('recordings.transcribe', { recordingId: rec.id, configId: config.id, fingerprint: pv.fingerprint, consent: true });
    return { meetingId: id, rec };
  };
  return { projectId, owner, meetingId, recording, otherMeeting };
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

describe('FIN-A A1 : accord retiré, file de K', () => {
  async function ready() {
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    const ctx = await space(a);
    return { a, db: a.requireSession().db, ...ctx };
  }
  const queued = (db: { all: <T>(q: string) => T[] }) => db.all<{ method: string; params: string }>('SELECT method, params FROM recording_share_outbox ORDER BY created_at, id');

  it('retirer l’accord enfile un élément par partage actif de la réunion, aucun pour un partage arrêté', async () => {
    const { a, db, meetingId, recording } = await ready();
    await authorize(a, true, true);
    const { rec } = await recording();
    const active = await a.call('recordingShares.publish', await prepared(a, rec.id));
    const second = await a.call('recordingShares.publish', await prepared(a, rec.id));
    await a.call('recordingShares.stop', { shareId: second.id });
    db.run('DELETE FROM recording_share_outbox');
    await a.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    expect(queued(db)).toEqual([{ method: 'recordingShares.flagConsentWithdrawn', params: JSON.stringify({ shareId: active.id }) }]);
  }, 60_000);

  it('accord seulement refusé ou accordé : rien n’est enfilé', async () => {
    const { a, db, meetingId, recording } = await ready();
    await authorize(a, true, true);
    const { rec } = await recording();
    await a.call('recordingShares.publish', await prepared(a, rec.id));
    db.run('DELETE FROM recording_share_outbox');
    expect(queued(db)).toEqual([]);
    await a.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    expect(queued(db)).toHaveLength(1);
    await a.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    expect(queued(db)).toHaveLength(1);
  }, 60_000);
});

describe('FIN-A D-2 : purge enfilée (décision d’ORCH : une purge atteint aussi les copies des autres postes)', () => {
  const queued = (db: { all: <T>(q: string) => T[] }) => db.all<{ method: string; params: string }>('SELECT method, params FROM recording_share_outbox ORDER BY created_at, id');

  it('purger un partage de l’auteur enfile `recordingShares.purge` (un seul élément) ; partage non purgé : rien', async () => {
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    const { recording } = await space(a);
    const db = a.requireSession().db;
    await authorize(a, true, true);
    const { rec } = await recording();
    const share = await a.call('recordingShares.publish', await prepared(a, rec.id));
    expect(queued(db)).toEqual([]);
    await a.call('recordingShares.purge', { shareId: share.id });
    expect(queued(db)).toEqual([{ method: 'recordingShares.purge', params: JSON.stringify({ shareId: share.id }) }]);
  }, 60_000);
});

/** Deux postes (A : Camille, titulaire ; B : Lou, lectrice) sur un vrai point. */
async function twoStations() {
  env = testEnv();
  root = env.root;
  const a = app('Camille');
  const ctx = await space(a);
  await authorize(a, true, false);
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const role = await a.call('access.createRole', { name: 'Lecture', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } }] });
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
  await a.call('sync.setToken', { token: (await a.call('sync.issueAccountToken', { accountId: ctx.owner!.id, bootstrapToken: BOOT })).token });
  await a.call('sync.register');
  const b = app('Poste-de-Lou');
  await b.call('sync.join', { url, profile: 'poste', token: (await a.call('sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT })).token, directory: join(root, 'espaces', 'B') });
  await b.call('access.selectAccount', { accountId: lou.id });
  now = new Date(Date.now() + 1000);
  const { rec } = await ctx.recording();
  const share = await a.call('recordingShares.publish', await prepared(a, rec.id));
  await a.call('sync.syncNow');
  await b.call('sync.syncNow');
  return { a, b, p, share, ...ctx };
}

describe('FIN-A A2 / D-2 : à deux postes avec le vrai point', () => {
  const stateOf = (x: BackendApp, id: string) => x.requireSession().db.get<{ state: string }>('SELECT state FROM recording_shares WHERE id = ?', id)?.state;
  const outbox = (x: BackendApp) => x.requireSession().db.all<{ method: string }>('SELECT method FROM recording_share_outbox').map((r) => r.method);

  it('A2 : A publie, B lit la copie ; A retire l’accord, l’exécuteur de K marque le partage sur les trois sites, B ne lit plus', async () => {
    const { a, b, p, share, meetingId } = await twoStations();
    expect((await b.call('recordingShares.content', { shareId: share.id })).text).toBe(TEXT);
    await a.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    expect(outbox(a)).toEqual(['recordingShares.flagConsentWithdrawn']);
    await a.call('sync.syncNow'); // l'exécuteur joue l'élément
    expect(outbox(a)).toEqual([]);
    await a.call('sync.syncNow');
    await b.call('sync.syncNow');
    for (const [who, x] of [['A', a], ['point', p], ['B', b]] as const) expect(stateOf(x, share.id), who).toBe('consent_withdrawn');
    expect(await cause(b.call('recordingShares.content', { shareId: share.id }))).toMatch(/^CONFLICT/);
    // Un deuxième retrait ne double rien.
    expect(await cause(a.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true }))).not.toBe('OK');
    expect(outbox(a)).toEqual([]);
  }, 120_000);

  it('D-2 : A purge, l’élément est rejoué sans refus (file vidée), la copie reçue disparaît de B et de ses tables', async () => {
    const { a, b, p, share } = await twoStations();
    expect((await b.call('recordingShares.content', { shareId: share.id })).text).toBe(TEXT);
    await a.call('recordingShares.purge', { shareId: share.id });
    expect(outbox(a)).toEqual(['recordingShares.purge']);
    await a.call('sync.syncNow');
    await b.call('sync.syncNow');
    await a.call('sync.syncNow');
    expect(outbox(a)).toEqual([]); // exécuté une fois, retiré, jamais gardé en refus
    expect(a.requireSession().db.all('SELECT * FROM sync_outbox_attempts')).toEqual([]);
    for (const [who, x] of [['A', a], ['point', p], ['B', b]] as const) expect(stateOf(x, share.id), who).toBe('purged');
    expect(tablesWith(b, TEXT)).toEqual([]);
    expect(await cause(b.call('recordingShares.content', { shareId: share.id }))).toMatch(/^NOT_FOUND/);
  }, 120_000);
});

describe('AUD-7 constat 1 : un élément de file devenu sans objet n’est jamais gardé en refus', () => {
  const outboxRows = (x: BackendApp) => x.requireSession().db.all<{ method: string }>('SELECT method FROM recording_share_outbox').map((r) => r.method);
  const attempts = (x: BackendApp) => x.requireSession().db.all<{ method: string; refusal: string | null }>('SELECT method, refusal FROM sync_outbox_attempts');
  const stateOf = (x: BackendApp, id: string) => x.requireSession().db.get<{ state: string }>('SELECT state FROM recording_shares WHERE id = ?', id)?.state;

  it.each([
    ['stop', 'stopped'],
    ['purge', 'purged'],
  ] as const)('retrait d’accord puis « %s » avant le cycle : l’élément est retiré sans refus, l’état du geste est gardé', async (gesture, final) => {
    const { a, share, meetingId } = await twoStations();
    await a.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    expect(outboxRows(a)).toContain('recordingShares.flagConsentWithdrawn');
    await a.call(`recordingShares.${gesture}`, { shareId: share.id });
    await a.call('sync.syncNow');
    await a.call('sync.syncNow');
    expect(outboxRows(a).filter((m) => m === 'recordingShares.flagConsentWithdrawn')).toEqual([]);
    expect(attempts(a).filter((t) => t.method === 'recordingShares.flagConsentWithdrawn')).toEqual([]);
    expect(stateOf(a, share.id)).toBe(final);
  }, 120_000);

  it('« accord retiré » reçu d’un autre poste avant le cycle : l’élément enfilé est retiré sans refus', async () => {
    const { a, share, meetingId } = await twoStations();
    await a.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    // Le même état arrive par le point (opération reçue d’un autre poste de l’auteur) avant que le cycle ne joue l’élément.
    a.requireSession().db.run("UPDATE recording_shares SET state = 'consent_withdrawn' WHERE id = ?", share.id);
    await a.call('sync.syncNow');
    await a.call('sync.syncNow');
    expect(outboxRows(a)).toEqual([]);
    expect(attempts(a)).toEqual([]);
  }, 120_000);
});

describe('AUD-7 constat 6 : l’élément `recordingShares.purge` n’est jamais présenté comme anomalie', () => {
  const kept = async (x: BackendApp) => (await x.call('sync.journal')).contents?.outbox ?? [];

  it('sans point : purge enfilée, aucun cycle, rien présenté ; le point inscrit plus tard la joue sans refus', async () => {
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    const { recording } = await space(a);
    await authorize(a, true, true);
    const { rec } = await recording();
    const share = await a.call('recordingShares.publish', await prepared(a, rec.id));
    await a.call('recordingShares.purge', { shareId: share.id });
    expect(a.requireSession().db.all('SELECT method FROM recording_share_outbox')).toHaveLength(1);
    expect(await kept(a)).toEqual([]);
  }, 60_000);

  it('purge puis cycle : élément joué, rien présenté ; deuxième cycle : toujours rien', async () => {
    const { a, share } = await twoStations();
    await a.call('recordingShares.purge', { shareId: share.id });
    await a.call('sync.syncNow');
    await a.call('sync.syncNow');
    expect(await kept(a)).toEqual([]);
    expect(a.requireSession().db.all('SELECT method FROM recording_share_outbox')).toEqual([]);
  }, 120_000);

  it('ligne du partage disparue avant le cycle (copie hors portée retirée) : l’élément est retiré, jamais refusé à chaque cycle', async () => {
    const { a, share } = await twoStations();
    await a.call('recordingShares.purge', { shareId: share.id });
    a.requireSession().db.run('DELETE FROM recording_shares WHERE id = ?', share.id);
    await a.call('sync.syncNow');
    await a.call('sync.syncNow');
    expect(await kept(a)).toEqual([]);
    expect(a.requireSession().db.all('SELECT method FROM recording_share_outbox')).toEqual([]);
  }, 120_000);
});

describe('AUD-7 constat 5 : l’enfilage de l’accord retiré, chaque garde prouvée', () => {
  const queuedShares = (db: { all: <T>(q: string) => T[] }) => db.all<{ params: string }>("SELECT params FROM recording_share_outbox WHERE method = 'recordingShares.flagConsentWithdrawn' ORDER BY created_at, id").map((r) => (JSON.parse(r.params) as { shareId: string }).shareId);
  async function ready() {
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    const ctx = await space(a);
    await authorize(a, true, true);
    return { a, db: a.requireSession().db, ...ctx };
  }

  it('filtre de la réunion : le retrait d’accord de la réunion 1 n’enfile pas le partage de la réunion 2', async () => {
    const { a, db, meetingId, recording, otherMeeting } = await ready();
    const one = await a.call('recordingShares.publish', await prepared(a, (await recording()).rec.id));
    const other = await otherMeeting();
    const two = await a.call('recordingShares.publish', await prepared(a, other.rec.id));
    db.run('DELETE FROM recording_share_outbox');
    await a.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    expect(queuedShares(db)).toEqual([one.id]);
    expect(queuedShares(db)).not.toContain(two.id);
  }, 90_000);

  it('filtre de l’auteur : le partage publié par un autre compte n’est pas enfilé par ce poste', async () => {
    const { a, db, meetingId, recording } = await ready();
    const { rec } = await recording();
    const mine = await a.call('recordingShares.publish', await prepared(a, rec.id));
    const theirs = await a.call('recordingShares.publish', await prepared(a, rec.id));
    db.run("UPDATE recording_shares SET author_account_id = 'un-autre-compte' WHERE id = ?", theirs.id);
    db.run('DELETE FROM recording_share_outbox');
    await a.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    expect(queuedShares(db)).toEqual([mine.id]);
  }, 90_000);

  it('garde de doublon : accord retiré, rendu, retiré de nouveau avant le cycle : un seul élément par partage', async () => {
    const { a, db, meetingId, recording } = await ready();
    const share = await a.call('recordingShares.publish', await prepared(a, (await recording()).rec.id));
    db.run('DELETE FROM recording_share_outbox');
    await a.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    await a.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    await a.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    expect(queuedShares(db)).toEqual([share.id]);
  }, 90_000);
});

describe('AUD-7 : « refusé » après un accord en vigueur retire l’accord comme « retiré »', () => {
  it('un partage actif est marqué à enfiler quand l’accord en vigueur est refusé', async () => {
    env = testEnv();
    root = env.root;
    const a = app('Camille');
    const { meetingId, recording } = await space(a);
    await authorize(a, true, true);
    const share = await a.call('recordingShares.publish', await prepared(a, (await recording()).rec.id));
    const db = a.requireSession().db;
    db.run('DELETE FROM recording_share_outbox');
    await a.call('recordings.recordConsent', { meetingId, decision: 'refused', participantsInformed: true });
    expect(db.all<{ params: string }>("SELECT params FROM recording_share_outbox WHERE method = 'recordingShares.flagConsentWithdrawn'").map((r) => r.params)).toEqual([JSON.stringify({ shareId: share.id })]);
  }, 60_000);
});
