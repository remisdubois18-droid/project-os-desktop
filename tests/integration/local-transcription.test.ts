/**
 * Chantier T (R-34) — moteur de transcription local embarqué (`transcription-local`, protocole `local-sherpa`), par
 * l'API réelle avec un **processus de travail factice** (`tests/helpers/stt-worker-stub.cjs`, fichiers de modèle
 * factices) : l'intégration vérifie le flux — auto-test sans réseau, activation bloquée sans moteur, accord d'envoi à
 * usage unique identique à l'envoi externe, WAV décodé borné et confiné, transcription persistée, aucun réseau —
 * pendant que la vérification du moteur réel (sherpa-onnx + Whisper small int8) est consignée au registre/suivi.
 * Preuve de l'état « testé (tests automatisés du dépôt) » du descripteur (`src/core/providers/catalog.ts`).
 */
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { LOCAL_STT_DESTINATION, LOCAL_STT_MODEL_ID, LOCAL_STT_SAMPLE_RATE } from '../../src/core/providers/localStt';
import { encodeWavPcm16Mono } from '../../src/core/recordings/wav';

let root: string;
let app: BackendApp;
let wsDir: string;
let projectId: string;
let meetingId: string;
let audioPath: string;
let engineDir: string;
const STUB = resolve('tests/helpers/stt-worker-stub.cjs');
const savedEnv: Record<string, string | undefined> = {};

function setEnv(k: string, v: string | undefined) {
  if (!(k in savedEnv)) savedEnv[k] = process.env[k];
  if (v === undefined) delete process.env[k];
  else process.env[k] = v;
}

/** Dossier moteur factice complet (fichiers attendus présents, contenu factice : le stub ne les lit pas). */
function fakeEngine() {
  mkdirSync(join(engineDir, 'models', 'whisper-small'), { recursive: true });
  mkdirSync(join(engineDir, 'vad'), { recursive: true });
  for (const f of ['small-encoder.int8.onnx', 'small-decoder.int8.onnx', 'small-tokens.txt']) writeFileSync(join(engineDir, 'models', 'whisper-small', f), 'modèle factice de test');
  writeFileSync(join(engineDir, 'vad', 'silero_vad.onnx'), 'vad factice');
}

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-stt-'));
  engineDir = join(root, 'engine');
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
  for (const k of Object.keys(savedEnv)) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
    delete savedEnv[k];
  }
});

const NOTICE = { purpose: 'CR du comité', controller: 'Direction', recipients: 'Membres', contact: 'p@x.invalid', other: '' };
async function granted() {
  await app.call('recordings.setNotice', { notice: NOTICE });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
}
async function imported() {
  await granted();
  return app.call('recordings.importAudio', { meetingId, sourcePath: audioPath });
}
/** Création + auto-test (stub) + activation de la connexion au moteur embarqué. */
async function localEngine() {
  const c = await app.call('providers.create', { providerId: 'transcription-local' });
  const t = await app.call('providers.test', { id: c.id });
  expect(t.ok, t.error ?? '').toBe(true);
  const fresh = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: fresh.rev, consent: true });
}
const wav = (seconds = 1) => encodeWavPcm16Mono(new Float32Array(seconds * LOCAL_STT_SAMPLE_RATE), LOCAL_STT_SAMPLE_RATE);

describe('moteur de transcription local embarqué (R-34)', () => {
  it('catalogue : descripteur « testé (tests automatisés du dépôt) », activable, sans adresse ni clé', async () => {
    const cat = await app.call('providers.catalog');
    const e = cat.providers.find((p) => p.id === 'transcription-local');
    expect(e).toMatchObject({ capability: 'transcription', transcriptionProtocol: 'local-sherpa', statusLabel: 'testé (tests automatisés du dépôt)', activatable: true, runsLocally: true, auth: 'none' });
    expect(e!.compatibility).toMatch(/aucune donnée ne quitte le poste/);
  });

  it('auto-test refusé sans fichiers moteur ; activation bloquée (rien ne s’active sur un moteur incomplet)', async () => {
    rmSync(engineDir, { recursive: true, force: true }); // moteur absent
    const c = await app.call('providers.create', { providerId: 'transcription-local' });
    expect(c.baseUrl).toBeNull();
    expect(c.model).toBe(LOCAL_STT_MODEL_ID);
    expect(c.embedded).toBe(true);
    expect(c.activationBlockers.join(' ')).toMatch(/Moteur de transcription incomplet/);
    const t = await app.call('providers.test', { id: c.id });
    expect(t.ok).toBe(false);
    expect(t.steps[0]).toMatchObject({ label: 'Moteur de transcription', ok: false });
    await expect(app.call('providers.enable', { id: c.id, rev: c.rev, consent: true })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/ne peut pas être activée/) });
  });

  it('auto-test réussi : aucun appel réseau, inférence de contrôle par le processus de travail', async () => {
    const c = await app.call('providers.create', { providerId: 'transcription-local' });
    const t = await app.call('providers.test', { id: c.id });
    expect(t.ok).toBe(true);
    expect(t.steps.map((s) => s.label)).toEqual(['Moteur de transcription', 'Modèle de transcription', 'Requête de test']);
    expect(t.steps[2]!.detail).toMatch(/aucun envoi/i);
    expect(t.models).toEqual([LOCAL_STT_MODEL_ID]);
  });

  it('transcription de bout en bout : accord à usage unique, WAV décodé borné, résultat persisté, destination « ce poste »', async () => {
    const rec = await imported();
    const engine = await localEngine();
    const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id, language: 'fr' });
    expect(preview.config).toMatchObject({ embedded: true, sendsOutside: false, destination: LOCAL_STT_DESTINATION, model: LOCAL_STT_MODEL_ID });
    expect(preview.dataSent.join(' ')).toMatch(/aucune donnée ne quitte le poste/);
    // Lecture de l'audio pour le décodage (écran) : empreinte vérifiée contre le fichier source.
    const audio = await app.call('recordings.audioData', { recordingId: rec.id });
    expect(audio.sha256).toBe(createHash('sha256').update(readFileSync(audioPath)).digest('hex'));
    expect(audio.data.length).toBe(statSync(audioPath).size);
    const t = await app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, language: 'fr', fingerprint: preview.fingerprint, consent: true, decodedWav: wav() });
    expect(t.model).toBe(LOCAL_STT_MODEL_ID);
    expect(t.destination).toBe(LOCAL_STT_DESTINATION);
    expect(t.language).toBe('fr');
    expect(t.text).toContain('transcription locale simulée');
    expect(t.segments[0]).toMatchObject({ startMs: 0, speaker: null });
    // Fichier de travail du moteur effacé après la transcription.
    const workdir = join(wsDir, 'files', 'recordings', '.local-stt');
    expect(existsSync(workdir) ? readdirSync(workdir) : []).toEqual([]);
  });

  it('sans accord d’enregistrement, ou sans consentement explicite, ou sans WAV décodé : refus, rien n’est transcrit', async () => {
    await app.call('recordings.setNotice', { notice: NOTICE });
    await app.call('recordings.recordConsent', { meetingId, decision: 'refused', participantsInformed: true });
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audioPath }).catch((e: unknown) => e);
    expect(rec).toMatchObject({ code: 'VALIDATION' }); // import refusé sans accord en vigueur
    await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    const ok = await app.call('recordings.importAudio', { meetingId, sourcePath: audioPath });
    const engine = await localEngine();
    const preview = await app.call('recordings.previewSend', { recordingId: ok.id, configId: engine.id });
    await expect(app.call('recordings.transcribe', { recordingId: ok.id, configId: engine.id, fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/audio décodé est exigé/i),
    });
    await expect(app.call('recordings.transcribe', { recordingId: ok.id, configId: engine.id, fingerprint: preview.fingerprint, consent: true, decodedWav: new Uint8Array(128) })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/pas un fichier WAV/),
    });
    // WAV décodé remis à un moteur externe : refusé (le paramètre est réservé au moteur embarqué).
    await expect(app.call('providers.transcribe', { recordingId: ok.id, configId: engine.id, consentToken: 'jeton-invente-0123456789abcdef', localWavPath: join(root, 'nul.wav') })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('jeton à usage unique : appel direct sans accord refusé ; le jeton capté à l’appel ne se rejoue pas', async () => {
    const rec = await imported();
    const engine = await localEngine();
    await expect(app.call('providers.transcribe', { recordingId: rec.id, configId: engine.id, consentToken: 'jeton-invente-0123456789abcdef' })).rejects.toMatchObject({ code: 'VALIDATION' });
    let token = '';
    const orig = app.call.bind(app) as unknown as (m: string, p?: unknown) => Promise<unknown>;
    (app as unknown as { call: typeof orig }).call = async (m, p) => {
      if (m === 'providers.transcribe' && p && typeof p === 'object' && 'consentToken' in p) token = (p as { consentToken: string }).consentToken;
      return orig(m, p);
    };
    const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id });
    await app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: preview.fingerprint, consent: true, decodedWav: wav() });
    expect(token).not.toBe('');
    await expect(orig('providers.transcribe', { recordingId: rec.id, configId: engine.id, consentToken: token })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('panne du processus de travail : échec tracé, rien de persisté, fichier de travail effacé', async () => {
    const rec = await imported();
    const engine = await localEngine();
    const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id });
    setEnv('POS_STUB_FAIL', 'inference_failed|Moteur factice en panne.');
    await expect(app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: preview.fingerprint, consent: true, decodedWav: wav() })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: expect.stringMatching(/Transcription locale échouée/),
    });
    const summary = (await app.call('recordings.list', { meetingId })).find((x) => x.id === rec.id);
    expect(summary!.transcripts).toEqual([]);
    const workdir = join(wsDir, 'files', 'recordings', '.local-stt');
    expect(existsSync(workdir) ? readdirSync(workdir) : []).toEqual([]);
    // L'échec est tracé dans le journal (cause en donnée).
    const failed = (await app.call('history.list', { projectId, limit: 30 })).find((e) => e.entityKind === 'recording_transcript' && e.action === 'failed');
    expect(failed).toBeDefined();
    expect(JSON.stringify(failed!.data)).toMatch(/échouée/);
  });

  it('connexion non activée : la transcription refuse avant toute lecture de l’audio', async () => {
    const rec = await imported();
    const c = await app.call('providers.create', { providerId: 'transcription-local' });
    await app.call('providers.test', { id: c.id });
    // Jamais activée → `providers.transcribe` refuse quel que soit le jeton.
    await expect(app.call('providers.transcribe', { recordingId: rec.id, configId: c.id, consentToken: 'x'.repeat(64), localWavPath: join(root, 'x.wav') })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/n’est pas activée/),
    });
  });

  it('une seule transcription locale à la fois : la seconde est refusée lisiblement, la première aboutit', async () => {
    const rec = await imported();
    const engine = await localEngine();
    setEnv('POS_STUB_DELAY_MS', '1500'); // processus de travail lent : la seconde demande tombe pendant la première
    const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id });
    const first = app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: preview.fingerprint, consent: true, decodedWav: wav() });
    // Laisser la première atteindre le processus de travail avant de demander la seconde.
    await new Promise((r) => setTimeout(r, 400));
    const preview2 = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id });
    await expect(app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: preview2.fingerprint, consent: true, decodedWav: wav() })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: expect.stringMatching(/déjà en cours/),
    });
    await expect(first).resolves.toMatchObject({ text: 'transcription locale simulée' });
    const workdir = join(wsDir, 'files', 'recordings', '.local-stt');
    expect(existsSync(workdir) ? readdirSync(workdir) : []).toEqual([]);
  });

  it('délai maximal de la connexion : le processus de travail est arrêté, l’échec est tracé, rien n’est persisté', async () => {
    const rec = await imported();
    const c = await app.call('providers.create', { providerId: 'transcription-local', options: { timeoutSeconds: 1 } });
    const t = await app.call('providers.test', { id: c.id });
    expect(t.ok, t.error ?? '').toBe(true);
    const fresh = await app.call('providers.get', { id: c.id });
    const engine = await app.call('providers.enable', { id: c.id, rev: fresh.rev, consent: true });
    setEnv('POS_STUB_DELAY_MS', '5000'); // le travailleur ne répondra jamais avant la borne de 1 s
    const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id });
    await expect(app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: preview.fingerprint, consent: true, decodedWav: wav() })).rejects.toMatchObject({
      code: 'CONFLICT',
      message: expect.stringMatching(/délai maximal|arrêtée après/),
    });
    const summary = (await app.call('recordings.list', { meetingId })).find((x) => x.id === rec.id);
    expect(summary!.transcripts).toEqual([]);
    const workdir = join(wsDir, 'files', 'recordings', '.local-stt');
    expect(existsSync(workdir) ? readdirSync(workdir) : []).toEqual([]);
  });
});
