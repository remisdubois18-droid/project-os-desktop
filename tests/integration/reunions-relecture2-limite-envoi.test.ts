/**
 * G-reunions-5 (UC-31) : la limite de 100 Mo protège l'envoi à un service en ligne ; le moteur du poste, qui n'envoie rien, transcrit un
 * son plus gros. G-reunions-15 : aucun code interne dans les refus lus à l'écran.
 * Moteur du poste : processus de travail factice (`tests/helpers/stt-worker-stub.cjs`).
 */
import { mkdirSync, mkdtempSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { LOCAL_STT_SAMPLE_RATE } from '../../src/core/providers/localStt';
import { TRANSCRIPTION_MAX_UPLOAD_BYTES } from '../../src/core/providers/transcription';
import { encodeWavPcm16Mono } from '../../src/core/recordings/wav';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

const KEY = 'sk-transcription-SIMULEE-QXZW-0345';
const NOTICE = { purpose: 'Rédiger le compte rendu', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };

let server: SimulatedAssistantServer;
let root: string;
let app: BackendApp;
let meetingId: string;
let audio: string;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY });
});
afterAll(() => server.close());

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-relecture2-limite-'));
  const engine = join(root, 'engine');
  mkdirSync(join(engine, 'models', 'whisper-small'), { recursive: true });
  mkdirSync(join(engine, 'vad'), { recursive: true });
  for (const f of ['small-encoder.int8.onnx', 'small-decoder.int8.onnx', 'small-tokens.txt']) writeFileSync(join(engine, 'models', 'whisper-small', f), 'factice');
  writeFileSync(join(engine, 'vad', 'silero_vad.onnx'), 'factice');
  vi.stubEnv('POS_STT_ENGINE_DIR', engine);
  vi.stubEnv('POS_STT_WORKER', resolve('tests/helpers/stt-worker-stub.cjs'));
  app = new BackendApp({
    settingsDir: join(root, 'settings'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(root, 'ws'),
    defaultUserName: 'Testeur',
    secrets: new MemorySecretStore(),
  });
  await app.call('workspace.create', { directory: join(root, 'ws', 'espace'), name: 'WS' });
  const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-10-01' })).meeting.id;
  audio = join(root, 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
});
afterEach(() => {
  app.dispose();
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

async function bigRecording() {
  truncateSync(audio, TRANSCRIPTION_MAX_UPLOAD_BYTES + 1);
  await app.call('recordings.setNotice', { notice: NOTICE });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  return app.call('recordings.importAudio', { meetingId, sourcePath: audio });
}
async function enabled(id: string) {
  expect((await app.call('providers.test', { id })).ok).toBe(true);
  const c = await app.call('providers.get', { id });
  return app.call('providers.enable', { id, rev: c.rev, consent: true });
}

describe('G-reunions-5 — un son de plus de 100 Mo', () => {
  it('moteur du poste : aperçu puis transcription, jusqu’au texte', async () => {
    const rec = await bigRecording();
    const engine = await enabled((await app.call('providers.create', { providerId: 'transcription-local' })).id);
    const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id, language: 'fr' });
    expect(preview.config.embedded).toBe(true);
    expect(preview.maxUploadBytes).toBeGreaterThan(rec.size);
    const decodedWav = encodeWavPcm16Mono(new Float32Array(LOCAL_STT_SAMPLE_RATE), LOCAL_STT_SAMPLE_RATE);
    const t = await app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, language: 'fr', fingerprint: preview.fingerprint, consent: true, decodedWav });
    expect(t.text).toContain('transcription locale simulée');
  }, 60_000);

  it('service en ligne : refusé dès l’aperçu, avec ce qu’il reste à faire ; rien n’est envoyé', async () => {
    const rec = await bigRecording();
    let c = await app.call('providers.create', { providerId: 'transcription-external', baseUrl: server.base.openai, model: 'modele-simule-a' });
    c = await app.call('providers.setKey', { id: c.id, key: KEY });
    const service = await enabled(c.id);
    const before = server.uploads.length;
    await expect(app.call('recordings.previewSend', { recordingId: rec.id, configId: service.id })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Cet enregistrement est trop gros pour ce service en ligne (100 Mo au plus) : rien n’est envoyé. Transcrivez-le sur ce poste, ou découpez-le.',
    });
    expect(server.uploads.length).toBe(before);
  }, 60_000);
});

describe('G-reunions-15 — refus sans accord, sans code interne', () => {
  it('démarrer, importer un son, importer une transcription', async () => {
    const vtt = join(root, 'texte.vtt');
    writeFileSync(vtt, 'WEBVTT\n\n00:00.000 --> 00:02.000\nBonjour.\n');
    const messages: string[] = [];
    for (const attempt of [
      () => app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' }),
      () => app.call('recordings.importAudio', { meetingId, sourcePath: audio }),
      () => app.call('recordings.importTranscript', { meetingId, sourcePath: vtt, platform: 'Autre', authorizedBy: 'Hôte de la séance' }),
    ])
      messages.push(
        await attempt().then(
          () => '',
          (e: Error) => e.message,
        ),
      );
    expect(messages).toEqual([
      'Aucun accord d’enregistrement en vigueur pour la réunion « Comité » : rien n’est enregistré sans accord.',
      'Aucun accord d’enregistrement en vigueur pour la réunion « Comité » : rien n’est enregistré sans accord.',
      'Aucun accord d’enregistrement en vigueur pour la réunion « Comité » : rien n’est importé sans accord.',
    ]);
  });
});

describe('service qui rend le texte sans les heures (D-1255)', () => {
  it('refus expliqué, rien n’est gardé ; l’aperçu suivant le dit et le texte arrive', async () => {
    await app.call('recordings.setNotice', { notice: NOTICE });
    await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    let c = await app.call('providers.create', { providerId: 'transcription-external', baseUrl: server.base.openai, model: 'modele-simule-a' });
    c = await app.call('providers.setKey', { id: c.id, key: KEY });
    const service = await enabled(c.id);
    server.set({ textOnly: true });
    const first = await app.call('recordings.previewSend', { recordingId: rec.id, configId: service.id });
    expect(first.timed).toBe(true);
    await expect(app.call('recordings.transcribe', { recordingId: rec.id, configId: service.id, fingerprint: first.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/sans les heures/), details: { kind: 'untimed_only' } });
    // L'ancien accord ne sert pas au nouvel envoi : l'aperçu a changé.
    await expect(app.call('recordings.transcribe', { recordingId: rec.id, configId: service.id, fingerprint: first.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    const again = await app.call('recordings.previewSend', { recordingId: rec.id, configId: service.id });
    expect(again.timed).toBe(false);
    const t = await app.call('recordings.transcribe', { recordingId: rec.id, configId: service.id, fingerprint: again.fingerprint, consent: true });
    expect(t.segments).toHaveLength(1);
    expect(t.text).toContain('Alice enverra');
    expect(await app.call('providers.get', { id: service.id })).toMatchObject({ enabled: true, options: { untimedModel: 'modele-simule-a' } });
    // Une autre adresse rend peut-être les heures : elles lui sont redemandées.
    const known = await app.call('providers.get', { id: service.id });
    const moved = await app.call('providers.update', { id: known.id, rev: known.rev, baseUrl: `${server.base.openai}/autre`, options: known.options });
    expect(moved.options.untimedModel).toBeUndefined();
    server.set({ textOnly: false });
  });
});
