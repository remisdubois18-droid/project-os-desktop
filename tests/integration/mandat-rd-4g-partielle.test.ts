/**
 * Mandat D-288, tranche rd-4g (RD-4g) — transcription du poste annulée ou coupée : les passages déjà reçus sont gardés
 * comme une transcription **partielle** signalée (jusqu'à quelle minute), relisible et corrigible ; rien n'est gardé sans
 * passage reçu ; relancer refait la transcription complète, qui remplace la partielle sans doublon. Par l'API réelle, avec
 * le faux moteur à passages `tests/helpers/mandat-rd-4g-stt-stub.cjs` (aucun vrai moteur ici).
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { authorizationSinces, decodeRecordingShareEnvelope } from '../../src/core/contracts/api/recordingShares';
import { LOCAL_STT_SAMPLE_RATE } from '../../src/core/providers/localStt';
import { encodeWavPcm16Mono } from '../../src/core/recordings/wav';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';

let root: string;
let app: BackendApp;
let wsDir: string;
let projectId: string;
let meetingId: string;
let audioPath: string;
let engineDir: string;
const STUB = resolve('tests/helpers/mandat-rd-4g-stt-stub.cjs');
const STUB_KEYS = ['POS_STUB_RD4G_PASSAGES', 'POS_STUB_RD4G_STEP_MIN', 'POS_STUB_RD4G_DELAY_MS', 'POS_STUB_RD4G_STOP_AFTER', 'POS_STUB_RD4G_STOP', 'POS_STUB_RD4G_EMPTY', 'POS_STUB_RD4G_REPEAT'];
const saved: Record<string, string | undefined> = {};
function setEnv(k: string, v: string | undefined) {
  if (!(k in saved)) saved[k] = process.env[k];
  if (v === undefined) delete process.env[k];
  else process.env[k] = v;
}
function stub(p: { passages?: number; delayMs?: number; stopAfter?: number; stop?: 'hang' | 'crash' | 'fail'; empty?: boolean; repeat?: boolean }) {
  for (const k of STUB_KEYS) setEnv(k, undefined);
  if (p.passages !== undefined) setEnv('POS_STUB_RD4G_PASSAGES', String(p.passages));
  if (p.delayMs !== undefined) setEnv('POS_STUB_RD4G_DELAY_MS', String(p.delayMs));
  if (p.stopAfter !== undefined) setEnv('POS_STUB_RD4G_STOP_AFTER', String(p.stopAfter));
  if (p.stop) setEnv('POS_STUB_RD4G_STOP', p.stop);
  if (p.empty) setEnv('POS_STUB_RD4G_EMPTY', '1');
  if (p.repeat) setEnv('POS_STUB_RD4G_REPEAT', '1');
}
function fakeEngine() {
  mkdirSync(join(engineDir, 'models', 'whisper-small'), { recursive: true });
  mkdirSync(join(engineDir, 'vad'), { recursive: true });
  for (const f of ['small-encoder.int8.onnx', 'small-decoder.int8.onnx', 'small-tokens.txt']) writeFileSync(join(engineDir, 'models', 'whisper-small', f), 'modèle factice');
  writeFileSync(join(engineDir, 'vad', 'silero_vad.onnx'), 'vad factice');
}
const options = () => ({ settingsDir: join(root, 'settings'), appName: 'Project OS', appVersion: '0.0.0-test', platform: process.platform, desktop: false, defaultWorkspacesDir: join(root, 'ws'), defaultUserName: 'Claire', secrets: new MemorySecretStore(), codeRequirement: 'off' as const });

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-rd4g-'));
  engineDir = join(root, 'engine');
  app = new BackendApp(options());
  wsDir = join(root, 'ws', 'espace');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité de pilotage', date: '2026-10-01' })).meeting.id;
  audioPath = join(root, 'comite.wav');
  writeFileSync(audioPath, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  fakeEngine();
  setEnv('POS_STT_ENGINE_DIR', engineDir);
  setEnv('POS_STT_WORKER', STUB);
  stub({});
});
afterEach(() => {
  app.dispose();
  rmSync(root, { recursive: true, force: true });
  for (const k of Object.keys(saved)) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
    delete saved[k];
  }
});

const NOTICE = { purpose: 'CR du comité', controller: 'Direction', recipients: 'Membres', contact: 'p@x.invalid', other: '' };
const wav = () => encodeWavPcm16Mono(new Float32Array(LOCAL_STT_SAMPLE_RATE), LOCAL_STT_SAMPLE_RATE);
const workdir = () => join(wsDir, 'files', 'recordings', '.local-stt');
const workFiles = () => (existsSync(workdir()) ? readdirSync(workdir()) : []);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MIN = 60_000;

async function setup() {
  await app.call('recordings.setNotice', { notice: NOTICE });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audioPath });
  const c = await app.call('providers.create', { providerId: 'transcription-local' });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  const fresh = await app.call('providers.get', { id: c.id });
  const engine = await app.call('providers.enable', { id: c.id, rev: fresh.rev, consent: true });
  return { rec, engine };
}
async function start(rec: { id: string }, engine: { id: string }) {
  const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id });
  return app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: preview.fingerprint, consent: true, decodedWav: wav() });
}
/** Attend que le moteur ait rendu au moins `n` passages sur `of` (avancement 5 + 95·n/of). */
async function waitPassages(recId: string, n: number, of: number) {
  const floor = 5 + (95 * n) / of - 0.01;
  for (let i = 0; i < 200; i++) {
    const p = await app.call('recordings.transcriptionProgress', { recordingId: recId });
    if (p && (n === 0 ? p.phase === 'detecting' || p.phase === 'transcribing' : p.phase === 'transcribing') && p.percent >= floor) return;
    await sleep(25);
  }
  throw new Error('les passages attendus ne sont pas arrivés');
}
const settle = <T>(p: Promise<T>) =>
  p.then(
    (v) => ({ ok: true as const, v }),
    (e: { code: string; message: string; details?: Record<string, unknown> }) => ({ ok: false as const, e }),
  );
const transcripts = async (recId: string) => (await app.call('recordings.list', { meetingId })).find((x) => x.id === recId)!.transcripts;
const events = async () => app.call('history.list', { projectId, limit: 100 });

describe('RD-4g — annulation après des passages reçus', () => {
  it('garde une transcription partielle signalée (jusqu’à 12 min), relisible, sans fichier de travail laissé', async () => {
    const { rec, engine } = await setup();
    stub({ passages: 10, stopAfter: 4, stop: 'hang' });
    const run = settle(start(rec, engine));
    await waitPassages(rec.id, 4, 10);
    expect(await app.call('recordings.cancelTranscription', { recordingId: rec.id })).toEqual({ cancelled: true });
    const r = await run;
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.e.code).toBe('CANCELLED');
    expect(r.e.details).toMatchObject({ kind: 'cancelled', partialVersion: 1, partialUntilMs: 12 * MIN });
    expect(r.e.message).toMatch(/partielle/);
    expect(r.e.message).toMatch(/jusqu’à 12 min/);
    expect(r.e.message).not.toMatch(/rien n’a été conservé/);
    const list = await transcripts(rec.id);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ version: 1, partialUntilMs: 12 * MIN, replacedBy: null });
    const detail = await app.call('recordings.transcript', { id: list[0]!.id });
    expect(detail.id).toBe(r.e.details!.partialTranscriptId);
    expect(detail.segments).toHaveLength(4);
    expect(detail.text).toContain('Passage 4 :');
    expect(detail.text).not.toContain('Passage 5 :');
    expect(detail.segments.map((s) => s.endMs)).toEqual([3, 6, 9, 12].map((m) => m * MIN));
    expect(workFiles()).toEqual([]);
    const ev = await events();
    const partial = ev.find((e) => e.entityKind === 'recording_transcript' && e.action === 'partial');
    expect(JSON.stringify(partial)).toMatch(/partielle/);
    expect(JSON.stringify(partial)).toMatch(/jusqu’à 12 min/);
    const cancelled = ev.find((e) => e.entityKind === 'recording_transcript' && e.action === 'cancelled');
    expect(JSON.stringify(cancelled)).not.toMatch(/rien n’a été enregistré/);
  }, 30000);

  it('aucun passage reçu : rien n’est gardé (comme avant)', async () => {
    const { rec, engine } = await setup();
    stub({ passages: 10, stopAfter: 0, stop: 'hang' });
    const run = settle(start(rec, engine));
    await waitPassages(rec.id, 0, 10);
    await sleep(150);
    await app.call('recordings.cancelTranscription', { recordingId: rec.id });
    const r = await run;
    expect(r.ok ? null : r.e.code).toBe('CANCELLED');
    if (!r.ok) {
      expect(r.e.details?.partialTranscriptId).toBeUndefined();
      expect(r.e.message).toMatch(/rien n’a été conservé/);
    }
    expect(await transcripts(rec.id)).toEqual([]);
    expect(workFiles()).toEqual([]);
  }, 30000);
});

describe('RD-4g — panne du moteur après des passages reçus', () => {
  it('arrêt brutal du moteur : partielle gardée, genre « crashed » rendu', async () => {
    const { rec, engine } = await setup();
    stub({ passages: 10, stopAfter: 4, stop: 'crash' });
    const r = await settle(start(rec, engine));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.e).toMatchObject({ code: 'CONFLICT', details: { kind: 'crashed', partialVersion: 1, partialUntilMs: 12 * MIN } });
    expect(r.e.message).toMatch(/jusqu’à 12 min/);
    expect(await transcripts(rec.id)).toMatchObject([{ version: 1, partialUntilMs: 12 * MIN }]);
    expect(workFiles()).toEqual([]);
    const ev = await events();
    expect(ev.some((e) => e.entityKind === 'recording_transcript' && e.action === 'failed')).toBe(true);
    expect(ev.some((e) => e.entityKind === 'recording_transcript' && e.action === 'partial')).toBe(true);
  }, 30000);

  it('échec rendu par le moteur : partielle gardée, genre du moteur rendu', async () => {
    const { rec, engine } = await setup();
    stub({ passages: 10, stopAfter: 2, stop: 'fail' });
    const r = await settle(start(rec, engine));
    expect(r.ok ? null : r.e).toMatchObject({ code: 'CONFLICT', details: { kind: 'inference_failed', partialUntilMs: 6 * MIN } });
    expect(await transcripts(rec.id)).toMatchObject([{ version: 1, partialUntilMs: 6 * MIN }]);
  }, 30000);

  it('passages sans texte : rien n’est gardé', async () => {
    const { rec, engine } = await setup();
    stub({ passages: 10, stopAfter: 3, stop: 'crash', empty: true });
    const r = await settle(start(rec, engine));
    expect(r.ok ? null : r.e).toMatchObject({ code: 'CONFLICT', details: { kind: 'crashed' } });
    if (!r.ok) expect(r.e.details?.partialTranscriptId).toBeUndefined();
    expect(await transcripts(rec.id)).toEqual([]);
    expect(workFiles()).toEqual([]);
  }, 30000);

  it('passage rendu deux fois par le moteur : gardé une seule fois', async () => {
    const { rec, engine } = await setup();
    stub({ passages: 10, stopAfter: 3, stop: 'crash', repeat: true });
    await settle(start(rec, engine));
    const [p] = await transcripts(rec.id);
    const d = await app.call('recordings.transcript', { id: p!.id });
    expect(d.segments.map((s) => s.startMs)).toEqual([0, 3, 6].map((m) => m * MIN));
  }, 30000);

  it('accord d’enregistrement retiré pendant la transcription : la partielle n’est pas gardée', async () => {
    const { rec, engine } = await setup();
    stub({ passages: 10, stopAfter: 3, stop: 'hang' });
    const run = settle(start(rec, engine));
    await waitPassages(rec.id, 3, 10);
    await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    await app.call('recordings.cancelTranscription', { recordingId: rec.id });
    const r = await run;
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.e.details?.partialTranscriptId).toBeUndefined();
    expect(await transcripts(rec.id)).toEqual([]);
    expect(workFiles()).toEqual([]);
  }, 30000);
});

describe('RD-4g — relance complète, correction, droits', () => {
  it('relancer refait la transcription complète, qui remplace la partielle sans doublon', async () => {
    const { rec, engine } = await setup();
    stub({ passages: 10, stopAfter: 4, stop: 'crash' });
    await settle(start(rec, engine));
    stub({ passages: 10 });
    const full = await start(rec, engine);
    expect(full.version).toBe(2);
    expect(full.partialUntilMs ?? null).toBeNull();
    expect(full.segments).toHaveLength(10);
    expect(full.text.split('Passage 1 :').length - 1).toBe(1);
    const list = await transcripts(rec.id);
    expect(list.map((t) => [t.version, t.partialUntilMs ?? null, t.replacedBy ?? null])).toEqual([
      [1, 12 * MIN, 2],
      [2, null, null],
    ]);
  }, 30000);

  it('une complète déjà là n’est jamais devancée : relance annulée après elle, rien de gardé', async () => {
    const { rec, engine } = await setup();
    stub({ passages: 10 });
    await start(rec, engine);
    stub({ passages: 10, stopAfter: 3, stop: 'crash' });
    const r = await settle(start(rec, engine));
    expect(r.ok ? null : r.e.code).toBe('CONFLICT');
    if (!r.ok) expect(r.e.details?.partialTranscriptId).toBeUndefined();
    expect((await transcripts(rec.id)).map((t) => [t.version, t.partialUntilMs ?? null])).toEqual([[1, null]]);
    expect(workFiles()).toEqual([]);
  }, 30000);

  it('une partielle remplacée ne se corrige plus ; une complète supprimée (conservation) ne la remplace pas', async () => {
    const { rec, engine } = await setup();
    stub({ passages: 10, stopAfter: 2, stop: 'crash' });
    await settle(start(rec, engine));
    stub({ passages: 10 });
    await start(rec, engine);
    const [p] = await transcripts(rec.id);
    const d = await app.call('recordings.transcript', { id: p!.id });
    await expect(app.call('recordings.correctTranscript', { transcriptId: p!.id, segments: d.segments.map((s, index) => ({ index, text: s.text })) })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/remplacée par la transcription complète n° 2/) });
    expect(await transcripts(rec.id)).toHaveLength(2);
    app.requireSession().db.run("UPDATE recording_transcripts SET deleted_at = '2026-12-10T00:00:00Z' WHERE recording_id = ? AND version = 2", rec.id);
    expect((await transcripts(rec.id))[0]).toMatchObject({ version: 1, partialUntilMs: 6 * MIN, replacedBy: null });
  }, 30000);

  it('une partielle se corrige à la main : la nouvelle version reste signalée partielle', async () => {
    const { rec, engine } = await setup();
    stub({ passages: 10, stopAfter: 2, stop: 'crash' });
    await settle(start(rec, engine));
    const [p] = await transcripts(rec.id);
    const d = await app.call('recordings.transcript', { id: p!.id });
    const corrected = await app.call('recordings.correctTranscript', { transcriptId: p!.id, segments: d.segments.map((s, index) => ({ index, text: index === 0 ? 'Passage 1 : Claire ouvre la séance.' : s.text })) });
    expect(corrected).toMatchObject({ version: 2, correctedFrom: 1, partialUntilMs: 6 * MIN });
    // Relance 2 : une correction à la main ne « remplace » pas la partielle d'origine (elle n'est pas rendue par le moteur).
    expect((await transcripts(rec.id))[0]).toMatchObject({ version: 1, replacedBy: null });
  }, 30000);

  it('espace d’équipe simulé : un compte en lecture seule voit la partielle signalée mais ne peut ni la corriger ni annuler la transcription d’un autre', async () => {
    const { rec, engine } = await setup();
    stub({ passages: 10, stopAfter: 2, stop: 'crash' });
    await settle(start(rec, engine));
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const reader = await app.call('access.createAccount', { name: 'Marie Martin' });
    const READS: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } };
    const role = await app.call('access.createRole', { name: 'Lecture seule', permissions: [READS] });
    await app.call('access.assign', { accountId: reader.id, roleId: role.id, scope: { kind: 'project', projectId } });
    await app.call('access.selectAccount', { accountId: reader.id });
    const [p] = await transcripts(rec.id);
    expect(p).toMatchObject({ partialUntilMs: 6 * MIN });
    const d = await app.call('recordings.transcript', { id: p!.id });
    await expect(app.call('recordings.correctTranscript', { transcriptId: p!.id, segments: d.segments.map((s, index) => ({ index, text: s.text })) })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    // Relance 2 : une transcription lancée par Claire ne s'annule pas depuis le compte de Marie Martin ; seule Claire l'arrête.
    await app.call('access.selectAccount', { accountId: owner.id });
    stub({ passages: 10, stopAfter: 3, stop: 'hang' });
    const run = settle(start(rec, engine));
    await waitPassages(rec.id, 3, 10);
    await app.call('access.selectAccount', { accountId: reader.id });
    await expect(app.call('recordings.cancelTranscription', { recordingId: rec.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(await app.call('recordings.cancelTranscription', { recordingId: rec.id })).toEqual({ cancelled: true });
    const r = await run;
    expect(r.ok ? null : r.e.details).toMatchObject({ partialVersion: 2, partialUntilMs: 9 * MIN });
    expect((await transcripts(rec.id)).map((t) => [t.version, t.replacedBy ?? null])).toEqual([
      [1, 2],
      [2, null],
    ]);
  }, 30000);
});

describe('RD-4g relance 2 — deux annulations successives', () => {
  it('la seconde va moins loin : rien de nouveau n’est gardé, la première reste seule et le message le dit', async () => {
    const { rec, engine } = await setup();
    stub({ passages: 10, stopAfter: 4, stop: 'crash' });
    await settle(start(rec, engine));
    stub({ passages: 10, stopAfter: 2, stop: 'hang' });
    const run = settle(start(rec, engine));
    await waitPassages(rec.id, 2, 10);
    await app.call('recordings.cancelTranscription', { recordingId: rec.id });
    const r = await run;
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.e.code).toBe('CANCELLED');
      expect(r.e.details?.partialTranscriptId).toBeUndefined();
      expect(r.e.message).toBe('Transcription annulée : la transcription partielle n° 1, qui va plus loin (jusqu’à 12 min), reste gardée ; les passages reçus cette fois ne le sont pas.');
    }
    expect((await transcripts(rec.id)).map((t) => [t.version, t.partialUntilMs ?? null, t.replacedBy ?? null])).toEqual([[1, 12 * MIN, null]]);
    expect(workFiles()).toEqual([]);
  }, 30000);

  it('la seconde va au moins aussi loin : elle remplace la première (repliée), le compte rendu la lit', async () => {
    const { rec, engine } = await setup();
    stub({ passages: 10, stopAfter: 2, stop: 'crash' });
    await settle(start(rec, engine));
    stub({ passages: 10, stopAfter: 4, stop: 'hang' });
    const run = settle(start(rec, engine));
    await waitPassages(rec.id, 4, 10);
    await app.call('recordings.cancelTranscription', { recordingId: rec.id });
    expect((await run).ok).toBe(false);
    const list = await transcripts(rec.id);
    expect(list.map((t) => [t.version, t.partialUntilMs ?? null, t.replacedBy ?? null, t.replacedByPartial ?? false])).toEqual([
      [1, 6 * MIN, 2, true],
      [2, 12 * MIN, null, false],
    ]);
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription' });
    const draft = JSON.stringify((await app.call('meetings.generateMinutes', { meetingId })).sections);
    expect(draft).toContain('Transcription partielle (jusqu’à 12 min)');
    expect(draft).toContain('Passage 4 :');
  }, 30000);

  it('la seconde va exactement aussi loin : elle remplace la première', async () => {
    const { rec, engine } = await setup();
    stub({ passages: 10, stopAfter: 3, stop: 'crash' });
    await settle(start(rec, engine));
    stub({ passages: 10, stopAfter: 3, stop: 'crash' });
    expect((await settle(start(rec, engine))).ok).toBe(false);
    expect((await transcripts(rec.id)).map((t) => [t.version, t.partialUntilMs ?? null, t.replacedBy ?? null])).toEqual([
      [1, 9 * MIN, 2],
      [2, 9 * MIN, null],
    ]);
  }, 30000);

  it('une partielle plus longue supprimée (conservation) : la suivante, plus courte, est gardée sans la « remplacer »', async () => {
    const { rec, engine } = await setup();
    stub({ passages: 10, stopAfter: 4, stop: 'crash' });
    await settle(start(rec, engine));
    app.requireSession().db.run("UPDATE recording_transcripts SET deleted_at = '2026-12-10T00:00:00Z' WHERE recording_id = ? AND version = 1", rec.id);
    stub({ passages: 10, stopAfter: 2, stop: 'crash' });
    await settle(start(rec, engine));
    expect((await transcripts(rec.id)).map((t) => [t.version, t.partialUntilMs ?? null, t.replacedBy ?? null])).toEqual([
      [1, 12 * MIN, null],
      [2, 6 * MIN, null],
    ]);
  }, 30000);
});

describe('RD-4g relance 1 — le compte rendu et le partage disent la partielle', () => {
  const draftText = async () => JSON.stringify((await app.call('meetings.generateMinutes', { meetingId })).sections);
  it('compte rendu préparé depuis une partielle seule : il le dit, à la fin du texte reçu ; plus rien après la relance complète', async () => {
    const { rec, engine } = await setup();
    await app.call('meetings.addAgendaPoint', { meetingId, title: 'Budget' });
    stub({ passages: 10, stopAfter: 2, stop: 'crash' });
    await settle(start(rec, engine));
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription' });
    const partial = await draftText();
    expect(partial).toContain('Passage 2 : Claire présente le point 2.');
    expect(partial).toContain('Transcription partielle (jusqu’à 6 min) : la suite de la réunion n’a pas été transcrite.');
    expect(partial.indexOf('Transcription partielle')).toBeGreaterThan(partial.indexOf('Passage 2 :'));
    stub({ passages: 10 });
    await start(rec, engine);
    const full = await draftText();
    expect(full).toContain('Passage 10 :');
    expect(full).not.toContain('Transcription partielle');
  }, 30000);

  it('compte rendu « résumé par une IA » d’une partielle : il le dit dans ses notes, jamais dans le texte transmis à l’IA', async () => {
    const { rec, engine } = await setup();
    stub({ passages: 10, stopAfter: 2, stop: 'crash' });
    await settle(start(rec, engine));
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'ia' });
    const draft = await draftText();
    expect(draft).toContain('Transcription partielle (jusqu’à 6 min) : la suite de la réunion n’a pas été transcrite.');
    // Ce que l'IA recevrait (assistant simulé, aperçu exact de la demande) : la transcription retenue, telle quelle.
    const KEY = 'sk-rd4g-SIMULEE-0001';
    const server = await startSimulatedAssistantServer({ key: KEY });
    try {
      let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai, model: 'modele-simule-a' });
      c = await app.call('providers.setKey', { id: c.id, key: KEY });
      expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
      c = await app.call('providers.get', { id: c.id });
      const ia = await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true, assistants: ['meeting-summary'] });
      const preview = await app.call('providers.askPreview', { configId: ia.id, assistant: 'meeting-summary', task: 'meeting.summary', projectId, meetingId });
      expect(preview.request.body).toContain('Passage 2 :');
      expect(preview.request.body).not.toContain('Transcription partielle');
    } finally {
      server.close();
    }
  }, 30000);

  it('partage d’une partielle (espace d’équipe simulé) : l’aperçu le dit, la copie partagée aussi', async () => {
    await app.call('access.enableTeam', { confirm: true });
    const { rec, engine } = await setup();
    stub({ passages: 10, stopAfter: 4, stop: 'crash' });
    await settle(start(rec, engine));
    const current = await app.call('recordingShares.authorization');
    await app.call('recordingShares.setAuthorization', { future: true, past: true, ...authorizationSinces(current, { future: true, past: true }, new Date().toISOString()) });
    const pv = await app.call('recordingShares.preview', { recordingId: rec.id, kind: 'transcript' });
    expect(pv.allowed, String(pv.refusal)).toBe(true);
    expect(pv.version).toBe(1);
    expect(pv.limits.join(' ')).toContain('Transcription partielle (jusqu’à 12 min)');
    const share = await app.call('recordingShares.publish', {
      recordingId: rec.id,
      projectId: pv.projectId,
      kind: 'transcript',
      version: pv.version!,
      sizeBytes: pv.sizeBytes!,
      contentSha256: pv.contentSha256!,
      coveringScope: pv.coveringScope!,
      authorizationRef: pv.authorizationRef!,
      authorAccountId: app.requireSession().actor.id,
      retention: { durationDays: null, justification: '', dueAt: null, automatic: false },
    });
    const content = app.requireSession().db.get<{ content: Uint8Array }>("SELECT content FROM recording_share_contents WHERE share_id = ? AND direction = 'published'", share.id)!;
    const env = decodeRecordingShareEnvelope(content.content) as { text: string };
    expect(env.text.startsWith('Transcription partielle (jusqu’à 12 min) : la suite de la réunion n’a pas été transcrite.')).toBe(true);
    expect(env.text).toContain('Passage 4 :');
  }, 30000);
});
