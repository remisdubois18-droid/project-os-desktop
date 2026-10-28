/**
 * C2 (UC-31) — mode de mesure de la transcription, par l'API réelle avec le faux moteur : désactivé par défaut ; activé,
 * chaque transcription (réussie, annulée, en échec, en panne) laisse **une** ligne ; cent lignes au plus ; effacer vide ;
 * aucune ligne ni résumé ne contient le texte, un nom de fichier, un titre, un chemin ni le message brut d'une erreur.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { LOCAL_STT_SAMPLE_RATE } from '../../src/core/providers/localStt';
import { summaryText } from '../../src/core/recordings/transcription-measure';
import { encodeWavPcm16Mono } from '../../src/core/recordings/wav';

let root: string;
let app: BackendApp;
let projectId: string;
let meetingId: string;
let engineDir: string;
const STUB = resolve('tests/helpers/stt-worker-stub.cjs');
const saved: Record<string, string | undefined> = {};
function setEnv(k: string, v: string | undefined) {
  if (!(k in saved)) saved[k] = process.env[k];
  if (v === undefined) delete process.env[k];
  else process.env[k] = v;
}

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-c2-mesure-'));
  engineDir = join(root, 'engine');
  app = new BackendApp({ settingsDir: join(root, 'settings'), appName: 'Project OS', appVersion: '0.0.0-test', platform: process.platform, desktop: false, defaultWorkspacesDir: join(root, 'ws'), defaultUserName: 'Testeur', secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(root, 'ws', 'espace'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité secret ZQ', date: '2026-10-01' })).meeting.id;
  mkdirSync(join(engineDir, 'models', 'whisper-small'), { recursive: true });
  mkdirSync(join(engineDir, 'vad'), { recursive: true });
  for (const f of ['small-encoder.int8.onnx', 'small-decoder.int8.onnx', 'small-tokens.txt']) writeFileSync(join(engineDir, 'models', 'whisper-small', f), 'modèle factice');
  writeFileSync(join(engineDir, 'vad', 'silero_vad.onnx'), 'vad factice');
  for (const [k, v] of [['POS_STT_ENGINE_DIR', engineDir], ['POS_STT_WORKER', STUB], ['POS_STUB_FAIL', undefined], ['POS_STUB_CRASH', undefined], ['POS_STUB_DELAY_MS', undefined]] as const) setEnv(k, v);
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

const wav = (seconds = 1) => encodeWavPcm16Mono(new Float32Array(seconds * LOCAL_STT_SAMPLE_RATE), LOCAL_STT_SAMPLE_RATE);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function setup() {
  await app.call('recordings.setNotice', { notice: { purpose: 'CR', controller: 'Direction', recipients: 'Membres', contact: 'p@x.invalid', other: '' } });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  const source = join(root, 'Mon enregistrement privé.wav');
  writeFileSync(source, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: source });
  const c = await app.call('providers.create', { providerId: 'transcription-local' });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  const fresh = await app.call('providers.get', { id: c.id });
  const engine = await app.call('providers.enable', { id: c.id, rev: fresh.rev, consent: true });
  return { rec, engine };
}
async function transcribe(rec: { id: string }, engine: { id: string }, extra: { decodeMs?: number } = {}) {
  const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id });
  return app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: preview.fingerprint, consent: true, decodedWav: wav(), ...extra });
}

describe('C2 — mode de mesure', () => {
  it('désactivé par défaut : rien n’est ajouté par une transcription', async () => {
    const { rec, engine } = await setup();
    expect(await app.call('recordings.measures')).toMatchObject({ enabled: false, rows: [], medianRatio: null });
    await transcribe(rec, engine);
    expect((await app.call('recordings.measures')).rows).toEqual([]);
  });

  it('activé : une transcription réussie, une annulée, une en échec et une en panne laissent chacune une ligne ; la trace d’activation est au Journal', async () => {
    const { rec, engine } = await setup();
    const on = await app.call('recordings.setMeasure', { enabled: true });
    expect(on.enabled).toBe(true);
    const events = await app.call('history.list', { limit: 50 });
    expect(events.some((e) => e.action === 'measure_set')).toBe(true);

    await transcribe(rec, engine, { decodeMs: 1234 });
    setEnv('POS_STUB_DELAY_MS', '20000');
    const slow = transcribe(rec, engine).then(() => 'ok', (e: { code: string }) => e.code);
    for (let i = 0; i < 100 && !(await app.call('recordings.transcriptionProgress', { recordingId: rec.id })); i++) await sleep(50);
    await app.call('recordings.cancelTranscription', { recordingId: rec.id });
    expect(await slow).toBe('CANCELLED');
    setEnv('POS_STUB_DELAY_MS', undefined);
    setEnv('POS_STUB_FAIL', 'inference_failed|le moteur a échoué');
    await expect(transcribe(rec, engine)).rejects.toMatchObject({ code: 'CONFLICT' });
    setEnv('POS_STUB_FAIL', undefined);
    setEnv('POS_STUB_CRASH', '1');
    await expect(transcribe(rec, engine)).rejects.toMatchObject({ code: 'CONFLICT' });

    const m = await app.call('recordings.measures');
    expect(m.rows).toHaveLength(4);
    const [ok, cancelled, failed, crashed] = m.rows;
    expect(ok).toMatchObject({ engine: 'poste', outcome: 'ok', errorKind: null, passages: 1, characters: 28, decodeSeconds: 1.2 });
    expect(ok!.audioSeconds).toBeGreaterThan(0.9);
    expect(ok!.ratio).not.toBeNull();
    expect(ok!.totalSeconds).not.toBeNull();
    expect(cancelled).toMatchObject({ outcome: 'annulée', errorKind: 'cancelled' });
    expect(failed).toMatchObject({ outcome: 'échec', errorKind: 'inference_failed' });
    expect(crashed).toMatchObject({ outcome: 'échec', errorKind: 'crashed' });
    expect(m.medianRatio).toBe(ok!.ratio);
    expect(m.station.cores).toBeGreaterThan(0);
  }, 60000);

  it('désactivé : plus rien n’est ajouté et les lignes existantes restent ; « effacer » vide', async () => {
    const { rec, engine } = await setup();
    await app.call('recordings.setMeasure', { enabled: true });
    await transcribe(rec, engine);
    await app.call('recordings.setMeasure', { enabled: false });
    await transcribe(rec, engine);
    const m = await app.call('recordings.measures');
    expect(m.enabled).toBe(false);
    expect(m.rows).toHaveLength(1);
    const cleared = await app.call('recordings.setMeasure', { clear: true });
    expect(cleared.rows).toEqual([]);
    expect(cleared.enabled).toBe(false);
    await expect(app.call('recordings.setMeasure', {})).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('la cent unième ligne chasse la première (anneau de cent lignes)', async () => {
    const { rec, engine } = await setup();
    await app.call('recordings.setMeasure', { enabled: true });
    setEnv('POS_STUB_FAIL', 'failed|raté');
    for (let i = 0; i < 101; i++) await expect(transcribe(rec, engine)).rejects.toBeDefined();
    const m = await app.call('recordings.measures');
    expect(m.rows).toHaveLength(100);
  }, 170000);

  it('aucune ligne, aucun résumé ne contient le texte, le nom du fichier, le titre, un chemin ni le message brut de l’erreur', async () => {
    const { rec, engine } = await setup();
    await app.call('recordings.setMeasure', { enabled: true });
    await transcribe(rec, engine);
    setEnv('POS_STUB_FAIL', 'failed|C:\\Users\\Alice\\Documents\\comite.wav illisible');
    const refused = await transcribe(rec, engine).then(() => null, (e: Error) => e);
    expect(refused?.message).not.toContain('Alice');
    const m = await app.call('recordings.measures');
    const all = JSON.stringify(m) + summaryText(m);
    for (const forbidden of ['transcription locale simulée', 'Mon enregistrement', 'privé', '.wav', 'Comité secret', 'comite', 'Alice', 'C:\\', 'Users', 'Documents', 'illisible', 'Testeur', root]) expect(all, forbidden).not.toContain(forbidden);
    expect(m.rows[1]).toMatchObject({ outcome: 'échec', errorKind: 'failed' });
    // Le chemin recopié par le moteur n'atteint ni l'erreur rendue, ni la trace de l'historique (le nom de l'utilisateur).
    const events = JSON.stringify(await app.call('history.list', { limit: 100 }));
    expect(events).not.toContain('Alice');
    expect(events).not.toContain('C:\\');
  });
});
