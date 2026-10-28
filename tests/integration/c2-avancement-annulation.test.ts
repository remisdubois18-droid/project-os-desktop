/**
 * C2 (UC-31) — avancement, annulation, échec et nettoyage du moteur de transcription du poste, par l'API réelle avec le
 * faux moteur à étapes (`POS_STUB_DELAY_MS` : lignes de phase puis quatre lignes d'avancement). Aucun vrai moteur ici.
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { LOCAL_STT_SAMPLE_RATE } from '../../src/core/providers/localStt';
import { encodeWavPcm16Mono } from '../../src/core/recordings/wav';

let root: string;
let app: BackendApp;
let wsDir: string;
let projectId: string;
let meetingId: string;
let audioPath: string;
let engineDir: string;
const STUB = resolve('tests/helpers/stt-worker-stub.cjs');
const saved: Record<string, string | undefined> = {};
function setEnv(k: string, v: string | undefined) {
  if (!(k in saved)) saved[k] = process.env[k];
  if (v === undefined) delete process.env[k];
  else process.env[k] = v;
}
function fakeEngine() {
  mkdirSync(join(engineDir, 'models', 'whisper-small'), { recursive: true });
  mkdirSync(join(engineDir, 'vad'), { recursive: true });
  for (const f of ['small-encoder.int8.onnx', 'small-decoder.int8.onnx', 'small-tokens.txt']) writeFileSync(join(engineDir, 'models', 'whisper-small', f), 'modèle factice');
  writeFileSync(join(engineDir, 'vad', 'silero_vad.onnx'), 'vad factice');
}
const options = () => ({ settingsDir: join(root, 'settings'), appName: 'Project OS', appVersion: '0.0.0-test', platform: process.platform, desktop: false, defaultWorkspacesDir: join(root, 'ws'), defaultUserName: 'Testeur', secrets: new MemorySecretStore() });

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-c2-run-'));
  engineDir = join(root, 'engine');
  app = new BackendApp(options());
  wsDir = join(root, 'ws', 'espace');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-10-01' })).meeting.id;
  audioPath = join(root, 'source.wav');
  writeFileSync(audioPath, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  fakeEngine();
  setEnv('POS_STT_ENGINE_DIR', engineDir);
  setEnv('POS_STT_WORKER', STUB);
  setEnv('POS_STUB_FAIL', undefined);
  setEnv('POS_STUB_CRASH', undefined);
  setEnv('POS_STUB_DELAY_MS', undefined);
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
const wav = (seconds = 1) => encodeWavPcm16Mono(new Float32Array(seconds * LOCAL_STT_SAMPLE_RATE), LOCAL_STT_SAMPLE_RATE);
const workdir = () => join(wsDir, 'files', 'recordings', '.local-stt');
const workFiles = () => (existsSync(workdir()) ? readdirSync(workdir()) : []);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
/** Attend que le suivi existe et que le moteur ait dépassé la préparation. */
async function waitRunning(recId: string) {
  for (let i = 0; i < 100; i++) {
    const p = await app.call('recordings.transcriptionProgress', { recordingId: recId });
    if (p && p.phase !== 'preparing') return p;
    await sleep(50);
  }
  throw new Error('la transcription ne démarre pas');
}

describe('C2 — avancement', () => {
  it('monte par phases, jamais en arrière, borné de 0 à 100 ; null avant et après', async () => {
    const { rec, engine } = await setup();
    expect(await app.call('recordings.transcriptionProgress', { recordingId: rec.id })).toBeNull();
    setEnv('POS_STUB_DELAY_MS', '2500');
    const run = start(rec, engine);
    const seen: { phase: string; percent: number }[] = [];
    let done = false;
    void run.finally(() => (done = true));
    while (!done) {
      const p = await app.call('recordings.transcriptionProgress', { recordingId: rec.id });
      if (p) seen.push({ phase: p.phase, percent: p.percent });
      await sleep(80);
    }
    await expect(run).resolves.toMatchObject({ text: 'transcription locale simulée' });
    expect(seen.length).toBeGreaterThan(5);
    for (let i = 1; i < seen.length; i++) expect(seen[i]!.percent).toBeGreaterThanOrEqual(seen[i - 1]!.percent);
    expect(seen.every((x) => x.percent >= 0 && x.percent <= 100 && Number.isFinite(x.percent))).toBe(true);
    const phases = new Set(seen.map((x) => x.phase));
    expect(phases.has('detecting')).toBe(true);
    expect(phases.has('transcribing')).toBe(true);
    expect(seen.some((x) => x.phase === 'transcribing' && x.percent > 5 && x.percent < 100)).toBe(true);
    expect(await app.call('recordings.transcriptionProgress', { recordingId: rec.id })).toBeNull();
    expect(workFiles()).toEqual([]);
  });
});

describe('C2 — annulation', () => {
  it('arrête le processus du moteur bien avant la fin du délai simulé, ne conserve rien, trace « annulée », puis une nouvelle transcription aboutit', async () => {
    const { rec, engine } = await setup();
    setEnv('POS_STUB_DELAY_MS', '30000');
    const t0 = Date.now();
    const run = start(rec, engine);
    const settled = run.then(
      () => 'ok',
      (e: { code: string; details?: { kind?: string } }) => `${e.code}/${e.details?.kind ?? ''}`,
    );
    await waitRunning(rec.id);
    expect(await app.call('recordings.cancelTranscription', { recordingId: rec.id })).toEqual({ cancelled: true });
    expect(await settled).toBe('CANCELLED/cancelled');
    expect(Date.now() - t0).toBeLessThan(12000);
    expect((await app.call('recordings.list', { meetingId })).find((x) => x.id === rec.id)!.transcripts).toEqual([]);
    expect(workFiles()).toEqual([]);
    const events = await app.call('history.list', { projectId, limit: 50 });
    const cancelled = events.find((e) => e.entityKind === 'recording_transcript' && e.action === 'cancelled');
    expect(cancelled).toBeDefined();
    expect(events.some((e) => e.entityKind === 'recording_transcript' && e.action === 'failed')).toBe(false);
    expect(await app.call('recordings.transcriptionProgress', { recordingId: rec.id })).toBeNull();
    // Le verrou « une seule à la fois » est libéré : une nouvelle transcription aboutit aussitôt.
    setEnv('POS_STUB_DELAY_MS', undefined);
    await expect(start(rec, engine)).resolves.toMatchObject({ text: 'transcription locale simulée' });
  }, 40000);

  it('sans transcription en cours, rien à annuler', async () => {
    const { rec } = await setup();
    expect(await app.call('recordings.cancelTranscription', { recordingId: rec.id })).toEqual({ cancelled: false });
  });
});

describe('C2 — échec et panne', () => {
  it('échec du moteur : genre rendu dans details.kind, rien de conservé, fichier de travail effacé', async () => {
    const { rec, engine } = await setup();
    setEnv('POS_STUB_FAIL', 'inference_failed|le moteur a échoué');
    await expect(start(rec, engine)).rejects.toMatchObject({ code: 'CONFLICT', details: { kind: 'inference_failed' } });
    expect((await app.call('recordings.list', { meetingId })).find((x) => x.id === rec.id)!.transcripts).toEqual([]);
    expect(workFiles()).toEqual([]);
    expect(await app.call('recordings.transcriptionProgress', { recordingId: rec.id })).toBeNull();
  });

  it('panne du moteur : genre « crashed », rien de conservé', async () => {
    const { rec, engine } = await setup();
    setEnv('POS_STUB_CRASH', '1');
    await expect(start(rec, engine)).rejects.toMatchObject({ code: 'CONFLICT', details: { kind: 'crashed' } });
    expect((await app.call('recordings.list', { meetingId })).find((x) => x.id === rec.id)!.transcripts).toEqual([]);
    expect(workFiles()).toEqual([]);
  });

  it('deux transcriptions à la fois : la seconde est refusée par une phrase claire, la première aboutit', async () => {
    const { rec, engine } = await setup();
    setEnv('POS_STUB_DELAY_MS', '1500');
    const first = start(rec, engine);
    await waitRunning(rec.id);
    await expect(start(rec, engine)).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/déjà en cours/) });
    await expect(first).resolves.toMatchObject({ text: 'transcription locale simulée' });
    expect(workFiles()).toEqual([]);
  });
});

describe('C2 — nettoyage à l’ouverture', () => {
  it('un fichier laissé dans le dossier de travail du moteur disparaît à la réouverture ; un enregistrement ordinaire voisin reste', async () => {
    const { rec } = await setup();
    mkdirSync(workdir(), { recursive: true });
    writeFileSync(join(workdir(), 'reste-d-un-arret-brutal.wav'), 'voix de la réunion');
    expect(workFiles()).toHaveLength(1);
    const neighbour = (await app.call('recordings.list', { meetingId })).find((x) => x.id === rec.id)!;
    expect(neighbour).toBeDefined();
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect(workFiles()).toEqual([]);
    expect((await app.call('recordings.list', { meetingId })).map((x) => x.id)).toContain(rec.id);
    expect((await app.call('recordings.audioData', { recordingId: rec.id })).size).toBeGreaterThan(0);
  });
});
