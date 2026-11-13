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
