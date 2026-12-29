/**
 * D-1073 « Qui a parlé », par l'API réelle avec un moteur factice : voix séparées, noms donnés, son de travail effacé, refus
 * et arrêts. Le vrai moteur est essayé à part (décision D-1073).
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { LOCAL_STT_SAMPLE_RATE } from '../../src/core/providers/localStt';
import { encodeWavPcm16Mono } from '../../src/core/recordings/wav';
import { sonsDuMoteur } from '../helpers/magasin';

const WORKER = `
const job = JSON.parse(process.env.POS_STT_JOB);
const out = (x) => process.stdout.write(JSON.stringify(x) + '\\n');
if (job.mode === 'selftest') out({ ok: true, result: { engine: {}, files: {} } });
else if (job.mode === 'voices') {
  out({ progress: { phase: 'voices', done: 0, of: 0 } });
  const answer = () => { out({ ok: true, result: { turns: process.env.POS_STUB_NO_VOICE ? [] : [{ startMs: 0, endMs: 1000, voice: 4 }, { startMs: 1000, endMs: 3000, voice: job.voices === 2 ? 0 : 4 }, { bad: true }], seconds: 3 } }); };
  setTimeout(answer, Number(process.env.POS_STUB_DELAY_MS || 0));
} else out({ ok: true, result: { text: 'bonjour à tous merci', segments: [{ startMs: 0, endMs: 900, text: 'bonjour à tous', speaker: null }, { startMs: 1100, endMs: 2000, text: 'merci', speaker: null }], language: 'fr', seconds: 3 } });
`;
const NOTICE = { purpose: 'CR du comité', controller: 'Direction', recipients: 'Membres', contact: 'p@x.invalid', other: '' };
const wav = () => encodeWavPcm16Mono(new Float32Array(3 * LOCAL_STT_SAMPLE_RATE), LOCAL_STT_SAMPLE_RATE);

let root: string;
let app: BackendApp;
let meetingId: string;
let projectId: string;
let recordingId: string;
let transcriptId: string;
const saved = { ...process.env };

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-voix-'));
  const engine = join(root, 'engine');
  for (const d of ['models/whisper-small', 'vad']) mkdirSync(join(engine, d), { recursive: true });
  for (const f of ['models/whisper-small/small-encoder.int8.onnx', 'models/whisper-small/small-decoder.int8.onnx', 'models/whisper-small/small-tokens.txt', 'vad/silero_vad.onnx']) writeFileSync(join(engine, f), 'factice');
  writeFileSync(join(root, 'worker.cjs'), WORKER);
  process.env.POS_STT_ENGINE_DIR = engine;
  process.env.POS_STT_WORKER = join(root, 'worker.cjs');
  app = new BackendApp({ settingsDir: join(root, 'settings'), appName: 'Project OS', appVersion: '0.0.0-test', platform: process.platform, desktop: false, defaultWorkspacesDir: join(root, 'ws'), defaultUserName: 'Testeur', secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(root, 'ws', 'espace'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-10-01' })).meeting.id;
  await app.call('recordings.setNotice', { notice: NOTICE });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  writeFileSync(join(root, 'source.wav'), Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  recordingId = (await app.call('recordings.importAudio', { meetingId, sourcePath: join(root, 'source.wav') })).id;
  const c = await app.call('providers.create', { providerId: 'transcription-local' });
  await app.call('providers.test', { id: c.id });
  await app.call('providers.enable', { id: c.id, rev: (await app.call('providers.get', { id: c.id })).rev, consent: true });
  const preview = await app.call('recordings.previewSend', { recordingId, configId: c.id });
  transcriptId = (await app.call('recordings.transcribe', { recordingId, configId: c.id, fingerprint: preview.fingerprint, consent: true, decodedWav: wav() })).id;
});
afterEach(() => {
  app.dispose();
  rmSync(root, { recursive: true, force: true });
  process.env = { ...saved };
});

const separate = (extra: { voices?: number } = {}) => app.call('recordings.separateVoices', { transcriptId, decodedWav: wav(), ...extra });

describe('D-1073 : voix séparées sur ce poste', () => {
  it('nouvelle version avec « Voix 1 » et « Voix 2 », mêmes mots, original gardé, puis noms donnés', async () => {
    const v = await separate({ voices: 2 });
    expect(v).toMatchObject({ version: 2, text: 'bonjour à tous merci', correctedFrom: null });
    expect(v.segments.map((s) => s.speaker)).toEqual(['Voix 1', 'Voix 2']);
    expect((await app.call('recordings.transcript', { id: transcriptId })).segments.every((s) => s.speaker === null)).toBe(true);
    const named = await app.call('recordings.correctTranscript', { transcriptId: v.id, segments: [{ index: 0, text: 'bonjour à tous', speaker: 'Alice Martin' }, { index: 1, text: 'merci' }] });
    expect(named.segments.map((s) => s.speaker)).toEqual(['Alice Martin', 'Voix 2']);
    expect(named).toMatchObject({ version: 3, correctedFrom: null });
    const fixed = await app.call('recordings.correctTranscript', { transcriptId: named.id, segments: [{ index: 0, text: 'bonjour' }, { index: 1, text: 'merci', speaker: null }] });
    expect(fixed.segments.map((s) => s.speaker)).toEqual(['Alice Martin', null]);
    expect(fixed.correctedFrom).toBe(3);
    // Le son de travail ne reste pas, et le suivi est libéré.
    expect(sonsDuMoteur(app)).toEqual([]);
    expect(await app.call('recordings.transcriptionProgress', { recordingId })).toBeNull();
  });

  it('les noms passent dans le compte rendu préparé depuis la transcription', async () => {
    const v = await separate({ voices: 2 });
    await app.call('recordings.correctTranscript', { transcriptId: v.id, segments: [{ index: 0, text: 'bonjour à tous', speaker: 'Alice Martin' }, { index: 1, text: 'merci' }] });
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription', recordingId, asDefault: false });
    const detail = await app.call('meetings.generateMinutes', { meetingId });
    expect(JSON.stringify(detail)).toContain('Alice Martin');
  });

  it('refus : accord retiré, son de travail mal formé, texte sans instants, aucune voix trouvée', async () => {
    await expect(app.call('recordings.separateVoices', { transcriptId, decodedWav: new Uint8Array(100) })).rejects.toMatchObject({ code: 'VALIDATION' });
    process.env.POS_STUB_NO_VOICE = '1';
    await expect(separate()).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/Aucune voix/) });
    await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: false });
    await expect(separate()).rejects.toMatchObject({ message: expect.stringMatching(/accord d’enregistrement/) });
    expect((await app.call('recordings.meeting', { meetingId })).recordings[0]!.transcripts).toHaveLength(1);
  });

  it('accord retiré pendant le calcul : rien n’est gardé ; annulation : le moteur s’arrête', async () => {
    process.env.POS_STUB_DELAY_MS = '1500';
    const during = separate();
    during.catch(() => undefined);
    await expect.poll(() => app.call('recordings.transcriptionProgress', { recordingId })).toMatchObject({ phase: 'voices' });
    await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: false });
    await expect(during).rejects.toMatchObject({ message: expect.stringMatching(/pas gardées/) });
    await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    process.env.POS_STUB_DELAY_MS = '20000';
    const long = separate();
    long.catch(() => undefined);
    await expect.poll(() => app.call('recordings.transcriptionProgress', { recordingId })).toMatchObject({ phase: 'voices' });
    await app.call('recordings.cancelTranscription', { recordingId });
    await expect(long).rejects.toMatchObject({ code: 'CANCELLED' });
    expect(sonsDuMoteur(app)).toEqual([]);
    expect((await app.call('recordings.meeting', { meetingId })).recordings[0]!.transcripts).toHaveLength(1);
  });
});
