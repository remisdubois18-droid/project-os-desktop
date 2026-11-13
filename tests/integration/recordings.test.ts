/**
 * Chantier M — mission 2 (UC-30, UC-31 ; R-31 ; D2-2, D2-6, D2-7) par l'API réelle, contre un moteur de transcription
 * et un assistant simulés locaux (aucun identifiant réel) : rien d'enregistré sans accord d'enregistrement ; rien
 * d'envoyé sans accord d'envoi tracé pour cet envoi (appel direct du moteur refusé, jeton à usage unique) ; import
 * d'un audio existant ; transcription stockée ; actions extraites en propositions du noyau (source : la réunion),
 * extraction répétée signalée ; transcription longue découpée ; conservation sans durée par défaut, justifiée, aperçu,
 * application explicite tracée ; aucun secret ni fragment dans l'espace, la sauvegarde, l'export. Preuve de l'état
 * « testé sur serveur simulé » du moteur `transcription-external` (`src/core/providers/catalog.ts`).
 * Relance 1 (revue du moment C) : essais E1 à E7 de la revue repris (jeton rejoué, détourné, expiré ; envoi refusé
 * après retrait de l'accord d'enregistrement ; retrait pendant la copie ; effacement réel dans la base ; nom long ;
 * signature du format).
 */
import { RECORDING_SHARE_READ_METHODS } from '../../src/core/contracts/api/recordingShares';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { PosError } from '../../src/core/contracts/errors';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { API_PARAM_SCHEMAS } from '../../src/core/contracts/api';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { RecordingService, resolveRecordingsAccessTarget } from '../../src/backend/modules/recordings/service';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { ZipReader } from '../../src/backend/util/zip';
import { DEFAULT_REPLY, DEFAULT_TRANSCRIPT, startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

const KEY = 'sk-transcription-SIMULEE-QXZW-0001';
let server: SimulatedAssistantServer;
let root: string;
let app: BackendApp;
let now: Date;
let wsDir: string;
let projectId: string;
let meetingId: string;
let audio: string;
/** Appel d'origine (non intercepté) ; jetons vus passer vers `providers.transcribe` ; panne simulée avant la remise. */
let direct: (m: string, p?: unknown) => Promise<unknown>;
let captured: string[];
let failBefore: boolean;
/** Crochet exécuté juste avant l'appel imbriqué `providers.transcribe` (jeton émis, pas encore remis). */
let beforeTranscribe: (() => Promise<void>) | null;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY });
});
afterAll(() => server.close());

const NOTICE = { purpose: 'Rédiger le compte rendu du comité', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };

beforeEach(async () => {
  server.set({ mode: 'ok', key: KEY, transcript: DEFAULT_TRANSCRIPT, reply: DEFAULT_REPLY, echoKey: false, failAfterReplies: null });
  server.uploads.length = 0;
  root = mkdtempSync(join(tmpdir(), 'pos-rec-'));
  now = new Date('2026-10-01T09:00:00Z');
  app = new BackendApp({
    settingsDir: join(root, 'settings'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(root, 'ws'),
    defaultUserName: 'Testeur',
    clock: () => now,
    secrets: new MemorySecretStore(),
    // Hors objet : la sélection de compte reste libre (le défaut produit est `by-team`, D-50).
    codeRequirement: 'off',
  });
  // Interception de l'appel imbriqué `providers.transcribe` (essais E1, E2 de la revue) : le jeton n'est jamais rendu
  // à l'appelant ; seul ce test le lit au passage pour tenter de le rejouer.
  captured = [];
  failBefore = false;
  beforeTranscribe = null;
  const orig = app.call.bind(app) as unknown as (m: string, p?: unknown) => Promise<unknown>;
  direct = orig;
  (app as unknown as { call: typeof orig }).call = async (m, p) => {
    if (m === 'providers.transcribe' && p && typeof p === 'object' && 'consentToken' in p) {
      captured.push((p as { consentToken: string }).consentToken);
      if (failBefore) throw new PosError('CONFLICT', 'Panne simulée avant la remise de l’audio.');
      if (beforeTranscribe) await beforeTranscribe();
    }
    return orig(m, p);
  };
  wsDir = join(root, 'ws', 'espace');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité de pilotage', date: '2026-10-01' })).meeting.id;
  await app.call('meetings.addParticipant', { meetingId, name: 'Alice', role: 'Cheffe de projet' });
  mkdirSync(join(root, 'sources'));
  audio = join(root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
});
afterEach(() => {
  app.dispose();
  rmSync(root, { recursive: true, force: true });
});

async function config(providerId: string, model = 'modele-simule-a') {
  let c = await app.call('providers.create', { providerId, baseUrl: server.base.openai, model });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  const t = await app.call('providers.test', { id: c.id });
  expect(t.ok, t.error ?? '').toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
}

async function granted() {
  await app.call('recordings.setNotice', { notice: NOTICE });
  return app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
}

/**
 * Accord d'enregistrement remplacé sans retrait, écrit directement en base : l'API le refuse depuis RW3-M-1 (un second
 * « accordé » quand un accord est en vigueur). Garde les contrôles de défense (`consentStillHolds`) qui restent dans le
 * module pour un état que l'API ne produit plus.
 */
function replacedConsent() {
  const s = app.requireSession();
  s.db.run(
    `INSERT INTO recording_consents (id, meeting_id, project_id, kind, decision, participants_informed, notice, note, data_sent, at, by_name)
     SELECT ?, meeting_id, project_id, kind, decision, participants_informed, notice, note, data_sent, ?, by_name
       FROM recording_consents WHERE meeting_id = ? AND kind = 'recording' AND decision = 'granted' ORDER BY at DESC, rowid DESC LIMIT 1`,
    `remplace-${Math.random().toString(36).slice(2)}`,
    s.now(),
    meetingId,
  );
}

async function transcribed() {
  await granted();
  const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
  const engine = await config('transcription-external');
  const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id, language: 'fr' });
  const transcript = await app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, language: 'fr', fingerprint: preview.fingerprint, consent: true });
  return { rec, engine, transcript };
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? filesUnder(p) : [p];
  });
}

describe('réglages : aucune durée par défaut', () => {
  it('sans réglage : aucune règle, aucune notice ; limites et rappels affichés ; durée sans justification refusée', async () => {
    const s = await app.call('recordings.settings');
    expect(s.retention.audio).toMatchObject({ days: null, justification: null });
    expect(s.retention.transcript).toMatchObject({ days: null });
    expect(s.notice).toBeNull();
    expect(s.limits.maxBytes).toBe(500 * 1024 * 1024);
    expect(s.notes.join(' ')).toMatch(/Aucune durée de conservation n’est réglée par défaut/);
    expect(s.notes.join(' ')).toMatch(/sauvegarde déjà faite n’est pas modifiée/);
    await expect(app.call('recordings.setRetention', { kind: 'audio', days: 30 })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/incomplète/) });
    const p = await app.call('recordings.previewRetention', { kind: 'audio' });
    expect(p.candidates).toEqual([]);
    await expect(app.call('recordings.applyRetention', { kind: 'audio', fingerprint: p.fingerprint })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Aucune règle/) });
  });
});

describe('UC-30 : accord avant tout enregistrement', () => {
  it('sans accord : import refusé, rien écrit ; accord exige la notice et l’information des participants ; refus et retrait tracés', async () => {
    await expect(app.call('recordings.importAudio', { meetingId, sourcePath: audio })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Aucun accord d’enregistrement/) });
    expect(existsSync(join(wsDir, 'files', 'recordings'))).toBe(false);
    await expect(app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true })).rejects.toMatchObject({ message: expect.stringMatching(/notice/) });
    await app.call('recordings.setNotice', { notice: NOTICE });
    await expect(app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: false })).rejects.toMatchObject({ message: expect.stringMatching(/participants/) });
    let st = await app.call('recordings.recordConsent', { meetingId, decision: 'refused', participantsInformed: true, note: 'Un participant refuse' });
    expect(st.recordingConsent).toBeNull();
    await expect(app.call('recordings.importAudio', { meetingId, sourcePath: audio })).rejects.toMatchObject({ code: 'VALIDATION' });
    st = await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    expect(st.recordingConsent).toMatchObject({ decision: 'granted', participantsInformed: true, by: 'Testeur' });
    expect(st.participants).toEqual([{ name: 'Alice', role: 'Cheffe de projet' }]);
    expect(st.notice).toEqual(NOTICE);
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    expect(rec).toMatchObject({ meetingId, projectId, meetingTitle: 'Comité de pilotage', fileName: 'comite.wav', mimeType: 'audio/wav', size: statSync(audio).size });
    expect(readFileSync(join(wsDir, 'files', 'recordings', meetingId, `${rec.id}-comite.wav`))).toEqual(readFileSync(audio));
    st = await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    expect(st.recordingConsent).toBeNull();
    expect(st.recordings).toHaveLength(1); // retrait : l'audio déjà importé n'est jamais supprimé automatiquement
    await expect(app.call('recordings.importAudio', { meetingId, sourcePath: audio })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(st.consents.map((c) => c.decision)).toEqual(['refused', 'granted', 'withdrawn']);
    const actions = (await app.call('history.list', { projectId, limit: 50 })).filter((e) => e.entityKind === 'recording_consent').map((e) => e.action);
    expect(actions).toEqual(expect.arrayContaining(['recording_refused', 'recording_granted', 'recording_withdrawn']));
  });

  it('format non accepté refusé ; cible d’accès résolue sur la table du module', async () => {
    await granted();
    const txt = join(root, 'sources', 'note.txt');
    writeFileSync(txt, 'texte');
    await expect(app.call('recordings.importAudio', { meetingId, sourcePath: txt })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Format audio non accepté/) });
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const session = (app as unknown as { requireSession(): Parameters<typeof resolveRecordingsAccessTarget>[1] }).requireSession();
    expect(resolveRecordingsAccessTarget({ method: 'recordings.previewSend', params: { recordingId: rec.id } }, session)).toEqual({ projectId, objectId: meetingId });
    expect(resolveRecordingsAccessTarget({ method: 'recordings.meeting', params: { meetingId } }, session)).toEqual({ projectId, objectId: meetingId });
  });

  it('E7 : contenu non conforme à l’extension (texte nommé .mp3) refusé, rien copié', async () => {
    await granted();
    const fake = join(root, 'sources', 'notes.mp3');
    writeFileSync(fake, 'Ceci est un texte, pas un audio.');
    await expect(app.call('recordings.importAudio', { meetingId, sourcePath: fake })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/ne correspond pas au format \.mp3/) });
    expect(existsSync(join(wsDir, 'files', 'recordings', meetingId))).toBe(false);
    expect(await app.call('recordings.list', { meetingId })).toEqual([]);
  });

  it('E6 : nom de fichier long tronqué en gardant l’extension (conservé et envoyé au moteur)', async () => {
    await granted();
    const longName = join(root, 'sources', `${'Compte rendu du comite de pilotage '.repeat(4)}.wav`);
    writeFileSync(longName, readFileSync(audio));
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: longName });
    expect(rec.fileName.endsWith('.wav')).toBe(true);
    expect(rec.fileName.length).toBeLessThanOrEqual(120);
    const engine = await config('transcription-external');
    const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id });
    await app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: preview.fingerprint, consent: true });
    expect(String(server.uploads[0]!.fileName)).toBe(rec.fileName);
  });

  it('E4 : accord retiré pendant la copie d’un import : refus, copie supprimée, rien enregistré', async () => {
    await granted();
    const big = join(root, 'sources', 'long.wav');
    const content = Buffer.alloc(48 * 1024 * 1024, 3);
    content.write('RIFF', 0, 'ascii');
    content.write('WAVE', 8, 'ascii');
    writeFileSync(big, content);
    let importDone = false;
    const pImport = app.call('recordings.importAudio', { meetingId, sourcePath: big }).then(
      () => ((importDone = true), { ok: true as const }),
      (e: unknown) => ((importDone = true), { ok: false as const, e }),
    );
    const dir = join(wsDir, 'files', 'recordings', meetingId);
    for (let i = 0; i < 5000 && !(existsSync(dir) && readdirSync(dir).some((f) => f.endsWith('.project-os-tmp'))); i++) await new Promise((r) => setImmediate(r));
    await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    expect(importDone).toBe(false); // le retrait a bien eu lieu pendant la copie
    const outcome = await pImport;
    expect(outcome).toMatchObject({ ok: false, e: { code: 'CONFLICT', message: expect.stringMatching(/a changé pendant l’import/) } });
    expect(await app.call('recordings.list', { meetingId })).toEqual([]);
    expect(existsSync(dir) ? readdirSync(dir) : []).toEqual([]);
  });
});

describe('RW3-M-1 : un seul accord en vigueur', () => {
  it('RW3-M-1 : nouvel « accordé » refusé pendant la copie d’un import : import conservé, une seule décision « accordé »', async () => {
    await granted();
    const big = join(root, 'sources', 'long-rw3.wav');
    const content = Buffer.alloc(48 * 1024 * 1024, 3);
    content.write('RIFF', 0, 'ascii');
    content.write('WAVE', 8, 'ascii');
    writeFileSync(big, content);
    let importDone = false;
    const pImport = app.call('recordings.importAudio', { meetingId, sourcePath: big }).finally(() => (importDone = true));
    const dir = join(wsDir, 'files', 'recordings', meetingId);
    for (let i = 0; i < 5000 && !(existsSync(dir) && readdirSync(dir).some((f) => f.endsWith('.project-os-tmp'))); i++) await new Promise((r) => setImmediate(r));
    await expect(app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/déjà en vigueur.*donné le .* par .*Retirez-le avant d’en consigner un nouveau/),
    });
    expect(importDone).toBe(false); // le second accord a bien été tenté pendant la copie
    const rec = await pImport;
    expect(await app.call('recordings.list', { meetingId })).toEqual([expect.objectContaining({ id: rec.id })]);
    const st = await app.call('recordings.meeting', { meetingId });
    expect(st.consents.map((c) => c.decision)).toEqual(['granted']);
  });
});

describe('UC-31 : transcription, accord à chaque envoi', () => {
  it('moteur local seulement conçu ; externe testé sur serveur simulé ; aperçu sans envoi ; envoi accordé, tracé, stocké', async () => {
    const cat = await app.call('providers.catalog');
    // Moteur embarqué (R-34) implémenté : état honnête « testé (tests automatisés du dépôt) », activable après auto-test.
    expect(cat.providers.find((p) => p.id === 'transcription-local')).toMatchObject({ statusLabel: 'testé (tests automatisés du dépôt)', activatable: true });
    expect(cat.providers.find((p) => p.id === 'transcription-external')).toMatchObject({ statusLabel: 'testé sur serveur simulé', activatable: true });
    await granted();
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const engine = await config('transcription-external');
    expect(engine.consent!.dataSent.join(' ')).toMatch(/audio de l’enregistrement choisi/);
    const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id, language: 'fr' });
    expect(preview).toMatchObject({ recording: { fileName: 'comite.wav' }, config: { destination: expect.stringMatching(/ce poste/) }, language: 'fr' });
    expect(server.uploads).toEqual([]);
    const t = await app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, language: 'fr', fingerprint: preview.fingerprint, consent: true });
    expect(server.uploads).toEqual([{ model: 'modele-simule-a', language: 'fr', fileName: 'comite.wav', fileBytes: rec.size }]);
    expect(t).toMatchObject({ version: 1, text: DEFAULT_TRANSCRIPT, language: 'fr', providerLabel: expect.stringMatching(/Transcription externe/) });
    expect(t.segments).toHaveLength(3);
    expect(t.segments[1]).toEqual({ startMs: 3000, endMs: 6000, text: 'Alice enverra le compte rendu avant le 5 octobre.', speaker: null });
    const st = await app.call('recordings.meeting', { meetingId });
    expect(st.consents.find((c) => c.kind === 'external_send')).toMatchObject({ decision: 'granted', used: true, recordingId: rec.id, configId: engine.id });
    expect(st.recordings[0]!.transcripts).toHaveLength(1);
  });

  it('appel direct du moteur sans accord tracé pour cet envoi : refusé, rien n’est envoyé ; seul un moteur de transcription est accepté', async () => {
    await granted();
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const engine = await config('transcription-external');
    await expect(app.call('providers.transcribe', { recordingId: rec.id, configId: engine.id, consentToken: 'jeton-invente-0123456789abcdef' })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/Aucun accord d’envoi valable/),
    });
    await expect(app.call('recordings.redeemSendConsent', { recordingId: rec.id, configId: engine.id, consentToken: 'jeton-invente-0123456789abcdef' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(server.uploads).toEqual([]);
    // Un envoi accordé passe ; le moteur refuse ensuite une connexion qui n'est pas un moteur de transcription.
    const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id });
    await app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: preview.fingerprint, consent: true });
    expect(server.uploads).toHaveLength(1);
    const assistant = await config('openai');
    await expect(app.call('providers.transcribe', { recordingId: rec.id, configId: assistant.id, consentToken: 'jeton-invente-0123456789abcdef' })).rejects.toMatchObject({ message: expect.stringMatching(/pas un moteur de transcription/) });
  });

  it('panne du moteur : rien enregistré, échec tracé, reprise par un nouvel envoi accordé', async () => {
    await granted();
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const engine = await config('transcription-external');
    server.set({ mode: 'invalid-json' });
    const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id });
    await expect(app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ message: expect.stringMatching(/illisible/) });
    expect((await app.call('recordings.meeting', { meetingId })).recordings[0]!.transcripts).toEqual([]);
    const failed = (await app.call('history.list', { projectId, limit: 20 })).find((e) => e.entityKind === 'recording_transcript' && e.action === 'failed')!;
    expect(failed.data).toMatchObject({ cause: 'échec de l’envoi ou du moteur' });
    server.set({ mode: 'ok' });
    const t = await app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: preview.fingerprint, consent: true });
    expect(t.version).toBe(1);
  });

  const refused = { code: 'VALIDATION', message: expect.stringMatching(/Aucun accord d’envoi valable/) };
  const send = async (recordingId: string, configId: string) => {
    const preview = await app.call('recordings.previewSend', { recordingId, configId });
    return app.call('recordings.transcribe', { recordingId, configId, fingerprint: preview.fingerprint, consent: true });
  };

  it('E1 : jeton rejoué après un envoi réussi : refusé, rien envoyé', async () => {
    await granted();
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const e = await config('transcription-external');
    await send(rec.id, e.id);
    expect(server.uploads).toHaveLength(1);
    const token = captured[0]!;
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    await expect(direct('providers.transcribe', { recordingId: rec.id, configId: e.id, consentToken: token })).rejects.toMatchObject(refused);
    await expect(direct('recordings.redeemSendConsent', { recordingId: rec.id, configId: e.id, consentToken: token })).rejects.toMatchObject(refused);
    expect(server.uploads).toHaveLength(1);
  });

  it('E2 : jeton non utilisé : autre enregistrement, autre réunion, autre moteur, expiré : refusés ; valable : une seule fois', async () => {
    await granted();
    const rec1 = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const rec2 = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const other = (await app.call('meetings.schedule', { projectId, title: 'Autre réunion', date: '2026-10-02' })).meeting.id;
    await app.call('recordings.recordConsent', { meetingId: other, decision: 'granted', participantsInformed: true });
    const rec3 = await app.call('recordings.importAudio', { meetingId: other, sourcePath: audio });
    const e1 = await config('transcription-external');
    const e2 = await config('transcription-external');
    failBefore = true;
    await expect(send(rec1.id, e1.id)).rejects.toMatchObject({ code: 'CONFLICT' });
    failBefore = false;
    const token = captured.at(-1)!;
    for (const [recordingId, configId] of [
      [rec2.id, e1.id],
      [rec3.id, e1.id],
      [rec1.id, e2.id],
    ]) {
      await expect(direct('providers.transcribe', { recordingId, configId, consentToken: token })).rejects.toMatchObject(refused);
    }
    now = new Date('2026-10-01T09:16:00Z'); // 16 minutes après l'accord : expiré
    await expect(direct('providers.transcribe', { recordingId: rec1.id, configId: e1.id, consentToken: token })).rejects.toMatchObject(refused);
    expect(server.uploads).toHaveLength(0);
    failBefore = true;
    await expect(send(rec1.id, e1.id)).rejects.toMatchObject({ code: 'CONFLICT' });
    failBefore = false;
    const token2 = captured.at(-1)!;
    now = new Date('2026-10-01T09:30:00Z'); // 14 minutes après ce second accord : valable
    await direct('providers.transcribe', { recordingId: rec1.id, configId: e1.id, consentToken: token2 });
    expect(server.uploads).toHaveLength(1);
    await expect(direct('providers.transcribe', { recordingId: rec1.id, configId: e1.id, consentToken: token2 })).rejects.toMatchObject(refused);
    expect(server.uploads).toHaveLength(1);
  });

  it('E3 (décision M2-M-5) : accord d’enregistrement retiré : aucun envoi de l’audio ni de la transcription ; de nouveau accordé : envoi possible', async () => {
    const { rec, engine, transcript } = await transcribed();
    const assistant = await config('openai');
    const sentBefore = server.requests.length;
    await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id });
    expect(preview.recordingConsent).toMatchObject({ inForce: false, decision: 'withdrawn', by: 'Testeur' });
    await expect(app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/accord d’enregistrement de cette réunion est retiré/),
    });
    // Refus avant tout accord d'envoi : aucun nouvel accord d'envoi tracé (M2R1-M-3).
    expect((await app.call('recordings.meeting', { meetingId })).consents.filter((c) => c.kind === 'external_send')).toHaveLength(1);
    const input = { transcriptId: transcript.id, configId: assistant.id, targetTypeKey: 'action' };
    const ex = await app.call('recordings.previewExtraction', input);
    expect(ex.recordingConsent.inForce).toBe(false);
    await expect(app.call('recordings.extractActions', { ...input, fingerprint: ex.assistant.fingerprint })).rejects.toMatchObject({ message: expect.stringMatching(/retiré/) });
    expect(server.uploads).toHaveLength(1); // le seul envoi fait avant le retrait
    expect(server.requests.length).toBe(sentBefore);
    // Accord de nouveau donné : l'envoi redevient possible (avec un nouvel accord d'envoi).
    await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    const again = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id });
    expect(again.recordingConsent.inForce).toBe(true);
    await app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: again.fingerprint, consent: true });
    expect(server.uploads).toHaveLength(2);
  });

  it('E10 : jeton émis puis accord d’enregistrement retiré avant la remise de l’audio : refus à la remise, rien envoyé', async () => {
    await granted();
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const e = await config('transcription-external');
    failBefore = true;
    await expect(send(rec.id, e.id)).rejects.toMatchObject({ code: 'CONFLICT' });
    failBefore = false;
    const token = captured.at(-1)!;
    await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    await expect(direct('providers.transcribe', { recordingId: rec.id, configId: e.id, consentToken: token })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/est retiré/) });
    await expect(direct('recordings.redeemSendConsent', { recordingId: rec.id, configId: e.id, consentToken: token })).rejects.toMatchObject({ message: expect.stringMatching(/est retiré/) });
    expect(server.uploads).toHaveLength(0);
    expect((await app.call('recordings.meeting', { meetingId })).consents.find((c) => c.kind === 'external_send')).toMatchObject({ used: false });
  });

  it('E13 (décision M2R1-M-2) : accord retiré pendant la transcription : réponse non conservée, trace « non conservée »', async () => {
    await granted();
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const e = await config('transcription-external');
    server.set({ mode: 'delay', delayMs: 300 });
    const before = server.requests.length;
    const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
    const pending = app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: preview.fingerprint, consent: true }).then(
      () => ({ ok: true as const }),
      (err: unknown) => ({ ok: false as const, err }),
    );
    while (!server.requests.slice(before).some((x) => x.path.endsWith('/audio/transcriptions'))) await new Promise((r) => setTimeout(r, 5));
    await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    expect(await pending).toMatchObject({ ok: false, err: { code: 'CONFLICT', message: expect.stringMatching(/Reçu après l’arrêt de l’envoi : non conservé/) } });
    server.set({ mode: 'ok' });
    expect((await app.call('recordings.meeting', { meetingId })).recordings[0]!.transcripts).toEqual([]);
    const events = await app.call('history.list', { projectId, limit: 30 });
    expect(events.find((x) => x.entityKind === 'recording_transcript' && x.action === 'discarded')!.data).toMatchObject({ summary: expect.stringMatching(/reçue après l’arrêt de l’envoi \(accord d’enregistrement retiré\) : non conservée/) });
  });

  it('E15 (M2R1-M-5) : l’horloge du poste recule : le retrait l’emporte (ordre d’enregistrement), import refusé', async () => {
    await granted();
    now = new Date('2026-10-01T08:58:00Z');
    const st = await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    expect(st.recordingConsent).toBeNull();
    expect(st.consents.map((c) => c.decision)).toEqual(['granted', 'withdrawn']);
    await expect(app.call('recordings.importAudio', { meetingId, sourcePath: audio })).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});

describe('actions extraites : propositions du noyau (D2-6)', () => {
  it('aperçu, propositions en attente (source : la réunion), extraction répétée signalée puis confirmée', async () => {
    const { transcript } = await transcribed();
    const assistant = await config('openai');
    const input = { transcriptId: transcript.id, configId: assistant.id, targetTypeKey: 'action' };
    const preview = await app.call('recordings.previewExtraction', input);
    expect(preview.previous).toEqual([]);
    expect(preview.assistant.request.body).toContain('Alice enverra le compte rendu');
    const r = await app.call('recordings.extractActions', { ...input, fingerprint: preview.assistant.fingerprint });
    expect(r.proposals.map((p) => [p.sourceKind, p.sourceId, p.status])).toEqual([
      ['ai', meetingId, 'pending'],
      ['ai', meetingId, 'pending'],
    ]);
    const again = await app.call('recordings.previewExtraction', input);
    expect(again.previous).toHaveLength(1);
    await expect(app.call('recordings.extractActions', { ...input, fingerprint: again.assistant.fingerprint })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/déjà été extraites/) });
    const confirmed = await app.call('recordings.extractActions', { ...input, fingerprint: again.assistant.fingerprint, confirmRepeat: true });
    expect(confirmed.run.outcome).toBe('proposed');
    const accepted = await app.call('proposals.accept', { id: r.proposals[0]!.id });
    expect(accepted.item.origin).toMatchObject({ kind: 'proposal', sourceKind: 'ai', sourceId: meetingId });
  });

  it('transcription longue (plus de 20 000 caractères) : envoyée en parties, doublons fusionnés', async () => {
    const long = Array.from({ length: 900 }, (_, i) => `Phrase numéro ${i} du comité, avec du contenu utile.`).join(' ');
    expect(long.length).toBeGreaterThan(40_000);
    server.set({ transcript: long });
    const { transcript } = await transcribed();
    expect(transcript.characters).toBe(long.length);
    const assistant = await config('openai');
    const input = { transcriptId: transcript.id, configId: assistant.id, targetTypeKey: 'action' };
    const preview = await app.call('recordings.previewExtraction', input);
    expect(preview.assistant.requests.length).toBeGreaterThanOrEqual(3);
    for (const req of preview.assistant.requests) expect((JSON.parse(req.body) as { messages: { content: string }[] }).messages.at(-1)!.content.length).toBeLessThanOrEqual(20_000 + 20);
    const chats = () => server.requests.filter((x) => x.path.endsWith('/chat/completions')).length;
    const before = chats();
    const r = await app.call('recordings.extractActions', { ...input, fingerprint: preview.assistant.fingerprint });
    expect(chats() - before).toBe(preview.assistant.requests.length);
    expect(r.proposals).toHaveLength(2); // mêmes actions dans chaque partie : fusionnées
    expect(r.run.warnings.join(' ')).toMatch(/parties/);
  });

  it('E14 (M2R1-M-1) : accord retiré pendant une extraction en plusieurs parties : parties suivantes non envoyées, rien conservé', async () => {
    const long = Array.from({ length: 900 }, (_, i) => `Phrase numéro ${i} du comité, avec du contenu utile.`).join(' ');
    server.set({ transcript: long });
    const { transcript } = await transcribed();
    const assistant = await config('openai');
    const input = { transcriptId: transcript.id, configId: assistant.id, targetTypeKey: 'action' };
    const preview = await app.call('recordings.previewExtraction', input);
    expect(preview.assistant.requests.length).toBeGreaterThanOrEqual(3);
    const chats = () => server.requests.filter((x) => x.path.endsWith('/chat/completions')).length;
    const before = chats();
    server.set({ mode: 'delay', delayMs: 300 });
    const pending = app.call('recordings.extractActions', { ...input, fingerprint: preview.assistant.fingerprint });
    while (chats() === before) await new Promise((r) => setTimeout(r, 5));
    await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    const atWithdrawal = chats() - before;
    const r = await pending;
    server.set({ mode: 'ok' });
    expect(atWithdrawal).toBe(1);
    expect(chats() - before).toBe(1); // aucune partie envoyée après le retrait
    expect(r.run.outcome).toBe('failed');
    const n = preview.assistant.requests.length;
    // Texte exact de l'arrêt entre les parties (M2R3-M-5, M2R4-M-2).
    expect(r.run.error).toContain(`Envoi arrêté avant la partie 2 sur ${n} (1 partie(s) sur ${n} déjà envoyée(s) ; reçu après l’arrêt de l’envoi : non conservé) : aucune proposition créée.`);
    expect(r.run.error).not.toMatch(/reçu après le retrait/);
    // Trace : seule la première partie comptée comme envoyée (M2R3-M-2).
    expect(r.run.sentChars).toBe(preview.assistant.requests[0]!.body.length);
    expect(r.run.sentChars).toBeLessThan(preview.assistant.size);
    expect(r.proposals).toEqual([]);
    expect(await app.call('proposals.list', { projectId, sourceKind: 'ai' })).toEqual([]);
    expect((await app.call('recordings.transcript', { id: transcript.id })).extractions).toEqual([]);
  });

  const LONG = Array.from({ length: 900 }, (_, i) => `Phrase numéro ${i} du comité, avec du contenu utile.`).join(' ');
  const chatCount = () => server.requests.filter((x) => x.path.endsWith('/chat/completions')).length;
  const waitFor = async (cond: () => boolean) => {
    while (!cond()) await new Promise((r) => setTimeout(r, 5));
  };

  it('E26 (décision M2R2-M-2) : retrait puis nouvel accord pendant un envoi : résultat non conservé ; le nouvel accord vaut pour la suite', async () => {
    await granted();
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const e = await config('transcription-external');
    const assistant = await config('openai');
    const regrant = async (at: string, back: string) => {
      now = new Date(at);
      await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
      now = new Date(back);
      await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    };
    // Transcription : retrait puis nouvel accord pendant l'envoi.
    let pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
    server.set({ mode: 'delay', delayMs: 300 });
    let before = server.requests.length;
    const pending = app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true }).then(
      () => ({ ok: true as const }),
      (err: unknown) => ({ ok: false as const, err }),
    );
    await waitFor(() => server.requests.slice(before).some((x) => x.path.endsWith('/audio/transcriptions')));
    await regrant('2026-10-01T09:01:00Z', '2026-10-01T09:02:00Z');
    expect(await pending).toMatchObject({ ok: false, err: { code: 'CONFLICT', message: expect.stringMatching(/retiré .*pendant l’envoi.*Reçu après l’arrêt de l’envoi : non conservé/s) } });
    server.set({ mode: 'ok' });
    expect((await app.call('recordings.meeting', { meetingId })).recordings[0]!.transcripts).toEqual([]);
    // Le nouvel accord vaut pour les envois suivants.
    server.set({ transcript: LONG });
    pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
    const t = await app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true });
    // Extraction en 3 parties : retrait puis nouvel accord pendant la première : arrêt, rien conservé.
    const input = { transcriptId: t.id, configId: assistant.id, targetTypeKey: 'action' };
    const ex = await app.call('recordings.previewExtraction', input);
    expect(ex.assistant.requests.length).toBeGreaterThanOrEqual(3);
    before = chatCount();
    server.set({ mode: 'delay', delayMs: 300 });
    const p2 = app.call('recordings.extractActions', { ...input, fingerprint: ex.assistant.fingerprint });
    await waitFor(() => chatCount() > before);
    await regrant('2026-10-01T09:05:00Z', '2026-10-01T09:06:00Z');
    const r2 = await p2;
    server.set({ mode: 'ok' });
    expect(chatCount() - before).toBe(1);
    expect(r2.run).toMatchObject({ outcome: 'failed', error: expect.stringMatching(/retiré .*pendant l’envoi/) });
    expect(await app.call('proposals.list', { projectId, sourceKind: 'ai' })).toEqual([]);
    // Nouvelle extraction sous le nouvel accord : permise.
    const ex2 = await app.call('recordings.previewExtraction', input);
    expect((await app.call('recordings.extractActions', { ...input, fingerprint: ex2.assistant.fingerprint })).run.outcome).toBe('proposed');
  });

  it('M2R1-M-6 (fermé) : jeton émis avant un retrait, accord redonné ensuite : jeton caduc', async () => {
    await granted();
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const e = await config('transcription-external');
    failBefore = true;
    const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
    await expect(app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    failBefore = false;
    const token = captured.at(-1)!;
    await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    await expect(direct('providers.transcribe', { recordingId: rec.id, configId: e.id, consentToken: token })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/ne couvre que les envois suivants/) });
    expect(server.uploads).toHaveLength(0);
  });

  it('E21 (M2R2-M-3) : conservation appliquée pendant une extraction en plusieurs parties : arrêt, aucune proposition, trace claire', async () => {
    server.set({ transcript: LONG });
    const { transcript } = await transcribed();
    const assistant = await config('openai');
    await app.call('recordings.setRetention', { kind: 'transcript', days: 1, justification: 'Essai de la revue' });
    const input = { transcriptId: transcript.id, configId: assistant.id, targetTypeKey: 'action' };
    const ex = await app.call('recordings.previewExtraction', input);
    const before = chatCount();
    server.set({ mode: 'delay', delayMs: 300 });
    const pending = app.call('recordings.extractActions', { ...input, fingerprint: ex.assistant.fingerprint });
    await waitFor(() => chatCount() > before);
    now = new Date('2026-10-05T09:00:00Z');
    const rp = await app.call('recordings.previewRetention', { kind: 'transcript' });
    await app.call('recordings.applyRetention', { kind: 'transcript', fingerprint: rp.fingerprint });
    const r = await pending;
    server.set({ mode: 'ok' });
    expect(chatCount() - before).toBe(1);
    expect(r.run).toMatchObject({ outcome: 'failed', error: expect.stringMatching(/supprimée \(conservation\).*pendant l’envoi/) });
    expect(await app.call('proposals.list', { projectId, sourceKind: 'ai' })).toEqual([]);
    expect((await app.call('recordings.transcript', { id: transcript.id })).extractions).toEqual([]);
  });

  it('E24 (M2R2-M-4) : contrôle de l’accord en erreur avant la partie ou après la réception : envoi tracé, rien conservé', async () => {
    const { transcript } = await transcribed();
    const assistant = await config('openai');
    const input = { transcriptId: transcript.id, configId: assistant.id, targetTypeKey: 'action' };
    const orig = app.call.bind(app) as unknown as (m: string, p?: unknown) => Promise<unknown>;
    for (const failAt of [1, 2]) {
      let n = 0;
      (app as unknown as { call: typeof orig }).call = async (m, p) => {
        if (m === 'recordings.sendAllowed' && ++n === failAt) throw new PosError('FORBIDDEN', 'Droit retiré (simulé).');
        return orig(m, p);
      };
      const runsBefore = (await app.call('providers.runs', { projectId })).length;
      const sentBefore = chatCount();
      const ex = await app.call('recordings.previewExtraction', input);
      const r = await app.call('recordings.extractActions', { ...input, fingerprint: ex.assistant.fingerprint });
      (app as unknown as { call: typeof orig }).call = orig;
      expect(r.run.outcome).toBe('failed');
      expect(chatCount() - sentBefore).toBe(failAt - 1); // 1 : rien envoyé ; 2 : l'unique partie envoyée
      if (failAt === 2) expect(r.run.error).toMatch(/Contrôle de l’accord impossible après l’envoi .*reçu après l’arrêt de l’envoi, non conservé/);
      const runs = await app.call('providers.runs', { projectId });
      expect(runs.length).toBe(runsBefore + 1);
      // Taille réellement envoyée (M2R3-M-2) : rien avant la partie ; l'unique partie après la réception.
      expect(runs[0]!.sentChars).toBe(failAt === 1 ? 0 : ex.assistant.size);
      expect(await app.call('proposals.list', { projectId, sourceKind: 'ai' })).toEqual([]);
    }
  });

  it('E29c (décision M2R3-M-4) : audio supprimé par la conservation pendant sa transcription : transcription non conservée, cause tracée', async () => {
    await granted();
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const e = await config('transcription-external');
    await app.call('recordings.setRetention', { kind: 'audio', days: 1, justification: 'Essai de la revue' });
    const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
    server.set({ mode: 'delay', delayMs: 300 });
    const before = server.requests.length;
    const pending = app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true }).then(
      () => ({ ok: true as const }),
      (err: unknown) => ({ ok: false as const, err }),
    );
    await waitFor(() => server.requests.slice(before).some((x) => x.path.endsWith('/audio/transcriptions')));
    now = new Date('2026-10-05T09:00:00Z');
    const rp = await app.call('recordings.previewRetention', { kind: 'audio' });
    await app.call('recordings.applyRetention', { kind: 'audio', fingerprint: rp.fingerprint });
    expect(await pending).toMatchObject({ ok: false, err: { code: 'CONFLICT', message: expect.stringMatching(/audio a été supprimé \(conservation\).*Reçu après l’arrêt de l’envoi : non conservé/) } });
    server.set({ mode: 'ok' });
    expect((await app.call('recordings.meeting', { meetingId })).recordings[0]!.transcripts).toEqual([]);
    const ev = (await app.call('history.list', { projectId, limit: 30 })).find((x) => x.entityKind === 'recording_transcript' && x.action === 'discarded')!;
    expect(ev.data).toMatchObject({ cause: 'audio supprimé (conservation)', summary: expect.stringMatching(/reçue après l’arrêt de l’envoi \(audio supprimé \(conservation\)\) : non conservée/) });
  });

  it('M2R3-M-3 : refus puis nouvel accord pendant l’envoi, et horloge reculée pendant l’envoi : résultat non conservé', async () => {
    await granted();
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const e = await config('transcription-external');
    const during = async (act: () => Promise<void>) => {
      const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
      server.set({ mode: 'delay', delayMs: 300 });
      const before = server.requests.length;
      const pending = app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true }).then(
        () => ({ ok: true as const }),
        (err: unknown) => ({ ok: false as const, err }),
      );
      await waitFor(() => server.requests.slice(before).some((x) => x.path.endsWith('/audio/transcriptions')));
      await act();
      const out = await pending;
      server.set({ mode: 'ok' });
      return out;
    };
    // Refus puis nouvel accord.
    const refusedThenGranted = await during(async () => {
      await app.call('recordings.recordConsent', { meetingId, decision: 'refused', participantsInformed: true });
      await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    });
    expect(refusedThenGranted).toMatchObject({ ok: false, err: { message: expect.stringMatching(/a été refusé .*pendant l’envoi/) } });
    // Horloge du poste reculée pendant l'envoi : retrait daté avant le début, puis nouvel accord.
    now = new Date('2026-10-01T10:00:00Z');
    const clockBack = await during(async () => {
      now = new Date('2026-10-01T08:30:00Z');
      await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
      await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    });
    expect(clockBack).toMatchObject({ ok: false, err: { message: expect.stringMatching(/a été retiré \(2026-10-01 08:30.*pendant l’envoi/) } });
    expect((await app.call('recordings.meeting', { meetingId })).recordings[0]!.transcripts).toEqual([]);
  });

  it('M2R3-M-1 : repère d’envoi inconnu ou pris dans une autre réunion : refus, jamais « permis »', async () => {
    const { transcript } = await transcribed();
    const current = (await app.call('recordings.meeting', { meetingId })).recordingConsent!;
    expect(await app.call('recordings.sendAllowed', { transcriptId: transcript.id, consentId: current.id })).toEqual({ allowed: true, reason: null });
    const unknown = await app.call('recordings.sendAllowed', { transcriptId: transcript.id, consentId: '00000000-0000-4000-8000-000000000000' });
    expect(unknown).toMatchObject({ allowed: false, reason: expect.stringMatching(/Repère de l’envoi introuvable/) });
    const other = (await app.call('meetings.schedule', { projectId, title: 'Autre réunion', date: '2026-10-02' })).meeting.id;
    const otherConsent = (await app.call('recordings.recordConsent', { meetingId: other, decision: 'granted', participantsInformed: true })).recordingConsent!;
    expect(await app.call('recordings.sendAllowed', { transcriptId: transcript.id, consentId: otherConsent.id })).toMatchObject({ allowed: false });
  });

  it('M2R2-K-4 : jeton d’accord d’envoi lié au compte qui l’a émis : présenté par un autre compte, refusé, rien envoyé', async () => {
    await granted();
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const e = await config('transcription-external');
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const other = await app.call('access.createAccount', { name: 'Rémi' });
    const role = await app.call('access.createRole', {
      name: 'Tout',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
      ],
    });
    await app.call('access.assign', { accountId: other.id, roleId: role.id, scope: { kind: 'workspace' } });
    failBefore = true;
    const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
    await expect(app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    failBefore = false;
    const token = captured.at(-1)!;
    await app.call('access.selectAccount', { accountId: other.id });
    await expect(direct('providers.transcribe', { recordingId: rec.id, configId: e.id, consentToken: token })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/émis par un autre compte/) });
    expect(server.uploads).toHaveLength(0);
    // Le compte émetteur, lui, peut s'en servir (le refus tient au compte, pas au jeton).
    await app.call('access.selectAccount', { accountId: owner.id });
    await direct('providers.transcribe', { recordingId: rec.id, configId: e.id, consentToken: token });
    expect(server.uploads).toHaveLength(1);
  });

  it('M2R4-M-1 : audio supprimé entre l’émission du jeton et sa remise : refus avec la cause exacte, rien envoyé, trace', async () => {
    now = new Date('2026-09-20T09:00:00Z'); // audio importé 12 jours avant l'envoi : échu pour une règle d'un jour
    await granted();
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    now = new Date('2026-10-05T09:00:00Z');
    const e = await config('transcription-external');
    await app.call('recordings.setRetention', { kind: 'audio', days: 1, justification: 'Essai de la revue' });
    const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
    beforeTranscribe = async () => {
      beforeTranscribe = null;
      const rp = await app.call('recordings.previewRetention', { kind: 'audio' });
      await app.call('recordings.applyRetention', { kind: 'audio', fingerprint: rp.fingerprint });
      now = new Date('2026-10-05T09:07:00Z'); // remise à une autre heure : le message porte la date inscrite (M2R5-M-1)
    };
    const err = await app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true }).catch((x: unknown) => x);
    expect(err).toMatchObject({ code: 'VALIDATION', message: 'L’audio a été supprimé (conservation) le 2026-10-05 09:00 : rien n’est envoyé.' });
    expect(server.uploads).toHaveLength(0);
    expect((await app.call('recordings.meeting', { meetingId })).consents.find((c) => c.kind === 'external_send')).toMatchObject({ used: false });
    const ev = (await app.call('history.list', { projectId, limit: 30 })).find((x) => x.entityKind === 'recording_transcript' && x.action === 'failed')!;
    expect(ev.data).toMatchObject({ cause: 'audio supprimé (conservation)', summary: expect.stringMatching(/audio a été supprimé \(conservation\) le 2026-10-05 09:00/) });
    expect(JSON.stringify(ev.data)).not.toMatch(/ce compte/);
  });

  it('M2R5-M-2 : retrait de l’accord ET suppression de l’audio entre le jeton et la remise : la suppression est dite (audio contrôlé avant l’accord)', async () => {
    now = new Date('2026-09-20T09:00:00Z');
    await granted();
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    now = new Date('2026-10-05T09:00:00Z');
    const e = await config('transcription-external');
    await app.call('recordings.setRetention', { kind: 'audio', days: 1, justification: 'Essai de la revue' });
    const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
    beforeTranscribe = async () => {
      beforeTranscribe = null;
      await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
      const rp = await app.call('recordings.previewRetention', { kind: 'audio' });
      await app.call('recordings.applyRetention', { kind: 'audio', fingerprint: rp.fingerprint });
    };
    await expect(app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'L’audio a été supprimé (conservation) le 2026-10-05 09:00 : rien n’est envoyé.',
    });
    expect(server.uploads).toHaveLength(0);
    const ev = (await app.call('history.list', { projectId, limit: 30 })).find((x) => x.entityKind === 'recording_transcript' && x.action === 'failed')!;
    expect(ev.data).toMatchObject({ cause: 'audio supprimé (conservation)' });
  });

  it('M2R5-M-2 : jeton présenté par un autre compte ET audio supprimé : refus commun (jeton contrôlé d’abord) ; compte émetteur : suppression', async () => {
    now = new Date('2026-09-20T09:00:00Z');
    await granted();
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    now = new Date('2026-10-05T09:00:00Z');
    const e = await config('transcription-external');
    await app.call('recordings.setRetention', { kind: 'audio', days: 1, justification: 'Essai de la revue' });
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const other = await app.call('access.createAccount', { name: 'Rémi' });
    const role = await app.call('access.createRole', {
      name: 'Tout',
      permissions: [
        { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
        { grant: { kind: 'nature', nature: 'write' }, scope: { kind: 'workspace' } },
      ],
    });
    await app.call('access.assign', { accountId: other.id, roleId: role.id, scope: { kind: 'workspace' } });
    failBefore = true;
    const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
    await expect(app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    failBefore = false;
    const token = captured.at(-1)!;
    const rp = await app.call('recordings.previewRetention', { kind: 'audio' });
    await app.call('recordings.applyRetention', { kind: 'audio', fingerprint: rp.fingerprint });
    await app.call('access.selectAccount', { accountId: other.id });
    await expect(direct('recordings.redeemSendConsent', { recordingId: rec.id, configId: e.id, consentToken: token })).rejects.toMatchObject({
      message: expect.stringMatching(/émis par un autre compte/),
      details: { cause: 'accord d’envoi non valable' },
    });
    await app.call('access.selectAccount', { accountId: owner.id });
    await expect(direct('recordings.redeemSendConsent', { recordingId: rec.id, configId: e.id, consentToken: token })).rejects.toMatchObject({
      message: 'L’audio a été supprimé (conservation) le 2026-10-05 09:00 : rien n’est envoyé.',
      details: { cause: 'audio supprimé (conservation)' },
    });
    expect(server.uploads).toHaveLength(0);
  });

  it('M2R4-M-2 : causes exactes de la trace « non conservée » : retrait, refus, retrait et refus pendant l’envoi', async () => {
    await granted();
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const e = await config('transcription-external');
    const decide = (decision: 'granted' | 'refused' | 'withdrawn') => app.call('recordings.recordConsent', { meetingId, decision, participantsInformed: true });
    const during = async (act: () => Promise<void>) => {
      const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
      server.set({ mode: 'delay', delayMs: 300 });
      const before = server.requests.length;
      const pending = app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true }).catch((x: unknown) => x);
      await waitFor(() => server.requests.slice(before).some((x) => x.path.endsWith('/audio/transcriptions')));
      await act();
      await pending;
      server.set({ mode: 'ok' });
    };
    await during(() => decide('withdrawn').then(() => undefined));
    await decide('granted');
    await during(() => decide('refused').then(() => undefined));
    await decide('granted');
    await during(async () => (await decide('withdrawn'), await decide('granted'), undefined));
    await during(async () => (await decide('refused'), await decide('granted'), undefined));
    const causes = (await app.call('history.list', { projectId, limit: 100 }))
      .filter((x) => x.entityKind === 'recording_transcript' && x.action === 'discarded')
      .map((x) => (x.data as { cause: string }).cause)
      .reverse();
    expect(causes).toEqual([
      'accord d’enregistrement retiré',
      'accord d’enregistrement refusé',
      'accord d’enregistrement retiré pendant l’envoi',
      'accord d’enregistrement refusé pendant l’envoi',
    ]);
    expect((await app.call('recordings.meeting', { meetingId })).recordings[0]!.transcripts).toEqual([]);
  });

  it('M2R4-M-2 : relecture de l’accord en erreur avant la deuxième partie : texte exact avec les parties déjà envoyées', async () => {
    server.set({ transcript: LONG });
    const { transcript } = await transcribed();
    const assistant = await config('openai');
    const input = { transcriptId: transcript.id, configId: assistant.id, targetTypeKey: 'action' };
    const ex = await app.call('recordings.previewExtraction', input);
    const n = ex.assistant.requests.length;
    expect(n).toBeGreaterThanOrEqual(3);
    const orig = app.call.bind(app) as unknown as (m: string, p?: unknown) => Promise<unknown>;
    let calls = 0;
    (app as unknown as { call: typeof orig }).call = async (m, p) => {
      if (m === 'recordings.sendAllowed' && ++calls === 2) throw new PosError('FORBIDDEN', 'Droit retiré (simulé).');
      return orig(m, p);
    };
    const before = chatCount();
    const r = await app.call('recordings.extractActions', { ...input, fingerprint: ex.assistant.fingerprint });
    (app as unknown as { call: typeof orig }).call = orig;
    expect(chatCount() - before).toBe(1);
    expect(r.run.error).toBe(`Contrôle de l’accord impossible avant la partie 2 sur ${n} (Droit retiré (simulé).) (1 partie(s) sur ${n} déjà envoyée(s) ; reçu après l’arrêt de l’envoi : non conservé) : aucune proposition créée.`);
    expect(r.run.sentChars).toBe(ex.assistant.requests[0]!.body.length);
  });

  it('E45a : fichier remis contrôlé (modifié, lien hors du dossier, trop grand) : trois refus, rien envoyé', async () => {
    const { symlinkSync, truncateSync } = await import('node:fs');
    const { TRANSCRIPTION_MAX_UPLOAD_BYTES } = await import('../../src/core/providers/transcription');
    await granted();
    const e = await config('transcription-external');
    const audioRequests = () => server.requests.filter((x) => x.path.endsWith('/audio/transcriptions')).length;
    const before = audioRequests();
    const session = (app as unknown as { requireSession(): { db: { get<T>(sql: string, ...p: unknown[]): T | undefined } } }).requireSession();
    const attempt = async (alter: (abs: string) => void) => {
      const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
      alter(join(wsDir, session.db.get<{ file_path: string }>('SELECT file_path FROM recordings WHERE id = ?', rec.id)!.file_path));
      const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
      return app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true }).then(
        () => 'envoyé',
        (x: PosError) => `${x.code} ${x.message}`,
      );
    };
    expect(await attempt((abs) => writeFileSync(abs, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 8)])))).toBe('CONFLICT L’audio a changé depuis son import : rien n’a été envoyé.');
    const outside = join(root, 'sources', 'dehors.wav');
    writeFileSync(outside, readFileSync(audio));
    expect(
      await attempt((abs) => {
        rmSync(abs);
        symlinkSync(outside, abs);
      }),
    ).toBe('VALIDATION Audio hors du dossier des enregistrements de l’espace : refusé.');
    expect(await attempt((abs) => truncateSync(abs, TRANSCRIPTION_MAX_UPLOAD_BYTES + 1))).toBe(
      `VALIDATION L’audio dépasse la taille maximale d’envoi (${TRANSCRIPTION_MAX_UPLOAD_BYTES / 1024 / 1024} Mo) : rien n’a été envoyé.`,
    );
    expect(server.uploads).toHaveLength(0);
    expect(audioRequests() - before).toBe(0);
    // Contrôlés à la remise, avant de consommer le jeton (M2R6-M-3) : accords d'envoi non utilisés, cause en donnée.
    const consents = (await app.call('recordings.meeting', { meetingId })).consents.filter((c) => c.kind === 'external_send');
    expect(consents.map((c) => c.used)).toEqual([false, false, false]);
    const causes = (await app.call('history.list', { projectId, limit: 50 }))
      .filter((x) => x.entityKind === 'recording_transcript' && x.action === 'failed')
      .map((x) => (x.data as { cause: string }).cause)
      .reverse();
    expect(causes).toEqual(['fichier audio modifié', 'fichier audio hors du dossier', 'audio trop grand']);
  }, 60_000);

  it('M2R4-M-3 : un repère « refusé » ou « retiré » n’ouvre jamais l’envoi, même suivi d’un accord', async () => {
    const { transcript } = await transcribed();
    const refusedState = await app.call('recordings.recordConsent', { meetingId, decision: 'refused', participantsInformed: true });
    const refusedId = refusedState.consents.at(-1)!.id;
    const regranted = await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    expect(await app.call('recordings.sendAllowed', { transcriptId: transcript.id, consentId: refusedId })).toMatchObject({ allowed: false, reason: expect.stringMatching(/Repère de l’envoi introuvable/) });
    expect(await app.call('recordings.sendAllowed', { transcriptId: transcript.id, consentId: regranted.recordingConsent!.id })).toEqual({ allowed: true, reason: null });
  });

  it('M2R4-M-4 : panne du fournisseur à la deuxième partie : message avec la partie déjà reçue ; taille et empreinte des parties réellement parties', async () => {
    server.set({ transcript: LONG });
    const { transcript } = await transcribed();
    const assistant = await config('openai');
    const input = { transcriptId: transcript.id, configId: assistant.id, targetTypeKey: 'action' };
    const ex = await app.call('recordings.previewExtraction', input);
    const n = ex.assistant.requests.length;
    server.set({ failAfterReplies: 1 });
    const r = await app.call('recordings.extractActions', { ...input, fingerprint: ex.assistant.fingerprint });
    server.set({ failAfterReplies: null });
    expect(r.run.outcome).toBe('failed');
    expect(r.run.error).toContain(`(1 partie(s) sur ${n} déjà reçue(s) avant la panne : non conservée(s))`);
    const bodies = ex.assistant.requests.slice(0, 2).map((x) => x.body);
    expect(r.run.sentChars).toBe(bodies[0]!.length + bodies[1]!.length);
    const session = (app as unknown as { requireSession(): { db: { get<T>(sql: string, ...p: unknown[]): T | undefined } } }).requireSession();
    const { createHash } = await import('node:crypto');
    expect(session.db.get<{ sent_sha256: string }>('SELECT sent_sha256 FROM provider_runs WHERE id = ?', r.run.id)!.sent_sha256).toBe(createHash('sha256').update(bodies.join('\n')).digest('hex'));
    expect(await app.call('proposals.list', { projectId, sourceKind: 'ai' })).toEqual([]);
  });

  it('M2R6-M-3 : fichier audio introuvable à la remise : cause en donnée et dans la trace `failed`, jeton non consommé, rien envoyé', async () => {
    await granted();
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const e = await config('transcription-external');
    const file = join(wsDir, 'files', 'recordings', meetingId, `${rec.id}-comite.wav`);
    // Remise directe d'un jeton valable après retrait du fichier du disque.
    failBefore = true;
    let pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
    await expect(app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    failBefore = false;
    rmSync(file);
    await expect(direct('recordings.redeemSendConsent', { recordingId: rec.id, configId: e.id, consentToken: captured.at(-1)! })).rejects.toMatchObject({
      code: 'NOT_FOUND',
      details: { cause: 'fichier audio introuvable' },
    });
    // Par l'écran : fichier retiré entre le jeton et la remise ; trace `failed` avec la cause exacte.
    writeFileSync(file, readFileSync(audio));
    pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
    beforeTranscribe = async () => {
      beforeTranscribe = null;
      rmSync(file);
    };
    await expect(app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const failed = (await app.call('history.list', { projectId, limit: 30 })).find((x) => x.entityKind === 'recording_transcript' && x.action === 'failed')!;
    expect(failed.data).toMatchObject({ cause: 'fichier audio introuvable' });
    expect((await app.call('recordings.meeting', { meetingId })).consents.filter((c) => c.kind === 'external_send').map((c) => c.used)).toEqual([false, false]);
    expect(server.uploads).toHaveLength(0);
  });

  it('M2R6-M-4 : cause hors de la liste fermée du module (erreur imbriquée étrangère) : trace `failed` avec la cause générique', async () => {
    await granted();
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const e = await config('transcription-external');
    const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
    beforeTranscribe = async () => {
      beforeTranscribe = null;
      throw new PosError('CONFLICT', 'Erreur étrangère.', { cause: 'Alice, 2026-10-01, clé sk-xyz' });
    };
    await expect(app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    const failed = (await app.call('history.list', { projectId, limit: 30 })).find((x) => x.entityKind === 'recording_transcript' && x.action === 'failed')!;
    expect(failed.data).toMatchObject({ cause: 'échec de l’envoi ou du moteur' });
  });

  it('M2R6-M-5 : causes d’accord dans la trace `failed` (refus à la remise) : retiré, refusé, retiré ou refusé pendant l’envoi', async () => {
    await granted();
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const e = await config('transcription-external');
    const decide = (decision: 'granted' | 'refused' | 'withdrawn') => app.call('recordings.recordConsent', { meetingId, decision, participantsInformed: true });
    const attempt = async (hook: () => Promise<void>) => {
      const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
      beforeTranscribe = async () => {
        beforeTranscribe = null;
        await hook();
      };
      await app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true }).catch(() => undefined);
    };
    await attempt(async () => void (await decide('withdrawn')));
    await decide('granted');
    await attempt(async () => void (await decide('refused')));
    await decide('granted');
    await attempt(async () => void (await decide('withdrawn'), await decide('granted')));
    await attempt(async () => void (await decide('refused'), await decide('granted')));
    const causes = (await app.call('history.list', { projectId, limit: 100 }))
      .filter((x) => x.entityKind === 'recording_transcript' && x.action === 'failed')
      .map((x) => (x.data as { cause: string }).cause)
      .reverse();
    expect(causes).toEqual([
      'accord d’enregistrement retiré',
      'accord d’enregistrement refusé',
      'accord d’enregistrement retiré pendant l’envoi',
      'accord d’enregistrement refusé pendant l’envoi',
    ]);
    expect(server.uploads).toHaveLength(0);
  });

  it('E13 bis (M2R1-M-2) : accord retiré pendant une extraction en une partie : réponse non conservée, aucune proposition', async () => {
    const { transcript } = await transcribed();
    const assistant = await config('openai');
    const input = { transcriptId: transcript.id, configId: assistant.id, targetTypeKey: 'action' };
    const preview = await app.call('recordings.previewExtraction', input);
    expect(preview.assistant.requests).toHaveLength(1);
    const chats = () => server.requests.filter((x) => x.path.endsWith('/chat/completions')).length;
    const before = chats();
    server.set({ mode: 'delay', delayMs: 300 });
    const pending = app.call('recordings.extractActions', { ...input, fingerprint: preview.assistant.fingerprint });
    while (chats() === before) await new Promise((r) => setTimeout(r, 5));
    await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    const r = await pending;
    server.set({ mode: 'ok' });
    expect(r.run).toMatchObject({ outcome: 'failed', error: expect.stringMatching(/Reçu après l’arrêt de l’envoi : non conservé/) });
    expect(await app.call('proposals.list', { projectId, sourceKind: 'ai' })).toEqual([]);
  });
});

describe('conservation (R-31) : séparée, justifiée, aperçu, application explicite tracée', () => {
  it('règle audio : aperçu après l’échéance, application, fichier retiré, transcription gardée (règle distincte)', async () => {
    const { rec } = await transcribed();
    await app.call('recordings.setRetention', { kind: 'audio', days: 30, justification: 'Le temps de valider le compte rendu' });
    expect((await app.call('recordings.previewRetention', { kind: 'audio' })).candidates).toEqual([]);
    now = new Date('2026-11-15T09:00:00Z');
    const p = await app.call('recordings.previewRetention', { kind: 'audio' });
    expect(p.candidates).toEqual([{ id: rec.id, meetingTitle: 'Comité de pilotage', label: 'comite.wav', createdAt: '2026-10-01T09:00:00.000Z' }]);
    await expect(app.call('recordings.applyRetention', { kind: 'audio', fingerprint: 'autre' })).rejects.toMatchObject({ code: 'CONFLICT' });
    const run = await app.call('recordings.applyRetention', { kind: 'audio', fingerprint: p.fingerprint });
    expect(run).toMatchObject({ kind: 'audio', days: 30, deleted: 1, by: 'Testeur' });
    expect(existsSync(join(wsDir, 'files', 'recordings', meetingId, `${rec.id}-comite.wav`))).toBe(false);
    const st = await app.call('recordings.meeting', { meetingId });
    expect(st.recordings[0]!.audioDeletedAt).not.toBeNull();
    expect(st.recordings[0]!.transcripts[0]!.deletedAt).toBeNull();
    expect((await app.call('recordings.previewRetention', { kind: 'transcript' })).candidates).toEqual([]);
    const events = await app.call('history.list', { limit: 50 });
    expect(events.find((e) => e.entityKind === 'recording_retention' && e.action === 'applied')!.data).toMatchObject({ summary: expect.stringMatching(/1 élément(?:s|\(s\))? supprimé(?:s|\(s\))?.*sauvegardes déjà faites ne sont pas modifiées/) });
    const engine = (await app.call('providers.list')).find((c) => c.capability === 'transcription')!;
    await expect(app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id })).rejects.toMatchObject({ message: expect.stringMatching(/supprimé/) });
  });

  it('règle des transcriptions : texte effacé, audio gardé', async () => {
    const { transcript, rec } = await transcribed();
    await app.call('recordings.setRetention', { kind: 'transcript', days: 7, justification: 'Extraction des actions faite' });
    now = new Date('2026-10-20T09:00:00Z');
    const p = await app.call('recordings.previewRetention', { kind: 'transcript' });
    await app.call('recordings.applyRetention', { kind: 'transcript', fingerprint: p.fingerprint });
    expect(await app.call('recordings.transcript', { id: transcript.id })).toMatchObject({ text: '', segments: [], deletedAt: expect.any(String) });
    expect(existsSync(join(wsDir, 'files', 'recordings', meetingId, `${rec.id}-comite.wav`))).toBe(true);
  });

  it('E5 : transcription effacée par la conservation : absente de tous les fichiers de l’espace après fermeture', async () => {
    const PHRASE = Buffer.from('Alice enverra le compte rendu avant le 5 octobre');
    const { transcript } = await transcribed();
    await app.call('recordings.setRetention', { kind: 'transcript', days: 1, justification: 'Essai de la revue' });
    now = new Date('2026-10-05T09:00:00Z');
    const p = await app.call('recordings.previewRetention', { kind: 'transcript' });
    expect(p.candidates.map((c) => c.id)).toEqual([transcript.id]);
    await app.call('recordings.applyRetention', { kind: 'transcript', fingerprint: p.fingerprint });
    await app.call('workspace.close');
    const hits = filesUnder(wsDir)
      .filter((f) => !f.includes(join('files', 'recordings')))
      .filter((f) => readFileSync(f).includes(PHRASE));
    expect(hits).toEqual([]);
  });
});

describe('conservation automatique (mission 3, R-31) : jamais par défaut, activée après aperçu, appliquée à l’ouverture', () => {
  it('désactivée par défaut ; activation refusée sans règle ou sans l’aperçu courant ; appliquée et tracée à l’ouverture ; désactivée si la règle change', async () => {
    const { rec } = await transcribed();
    expect((await app.call('recordings.settings')).retention.audio).toMatchObject({ auto: null, lastAutoRun: null });
    await expect(app.call('recordings.setAutoRetention', { kind: 'audio', enabled: true, fingerprint: 'x' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Aucune règle/) });
    await app.call('recordings.setRetention', { kind: 'audio', days: 30, justification: 'Le temps de valider le compte rendu' });
    await expect(app.call('recordings.setAutoRetention', { kind: 'audio', enabled: true })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/Revoyez l’aperçu/) });
    const p = await app.call('recordings.previewRetention', { kind: 'audio' });
    expect(p.candidates).toEqual([]);
    const st = await app.call('recordings.setAutoRetention', { kind: 'audio', enabled: true, fingerprint: p.fingerprint });
    expect(st.retention.audio.auto).toMatchObject({ enabledBy: 'Testeur', enabledAt: expect.any(String) });
    expect(st.retention.transcript.auto).toBeNull();
    // Réouverture avant l'échéance : rien n'est supprimé.
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect((await app.call('recordings.meeting', { meetingId })).recordings[0]!.audioDeletedAt).toBeNull();
    // Réouverture après l'échéance : application automatique, tracée, transcription gardée (règle distincte).
    now = new Date('2026-11-15T09:00:00Z');
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    const m = await app.call('recordings.meeting', { meetingId });
    expect(m.recordings[0]!.audioDeletedAt).toBe('2026-11-15T09:00:00.000Z');
    expect(m.recordings[0]!.transcripts[0]!.deletedAt).toBeNull();
    expect(existsSync(join(wsDir, 'files', 'recordings', meetingId, `${rec.id}-comite.wav`))).toBe(false);
    const settings = await app.call('recordings.settings');
    expect(settings.retention.audio.lastAutoRun).toEqual({ at: '2026-11-15T09:00:00.000Z', deleted: 1 });
    const events = await app.call('history.list', { limit: 50 });
    expect(events.find((e) => e.entityKind === 'recording_retention' && e.action === 'applied_auto')!.data).toMatchObject({ automatic: true, summary: expect.stringMatching(/appliquée automatiquement .*1 élément/) });
    expect(events.some((e) => e.entityKind === 'recording_retention' && e.action === 'auto_enabled')).toBe(true);
    // Changer la règle désactive l'application automatique.
    const changed = await app.call('recordings.setRetention', { kind: 'audio', days: 60, justification: 'Nouvelle durée' });
    expect(changed.retention.audio.auto).toBeNull();
    expect((await app.call('history.list', { limit: 50 })).some((e) => e.entityKind === 'recording_retention' && e.action === 'auto_disabled')).toBe(true);
  });

  it('désactivation explicite ; aucune application à l’ouverture sans activation, même règle échue', async () => {
    const { rec } = await transcribed();
    await app.call('recordings.setRetention', { kind: 'audio', days: 1, justification: 'Essai' });
    now = new Date('2026-10-05T09:00:00Z');
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect((await app.call('recordings.meeting', { meetingId })).recordings[0]!.audioDeletedAt).toBeNull();
    const p = await app.call('recordings.previewRetention', { kind: 'audio' });
    expect(p.candidates.map((c) => c.id)).toEqual([rec.id]);
    await app.call('recordings.setAutoRetention', { kind: 'audio', enabled: true, fingerprint: p.fingerprint });
    await app.call('recordings.setAutoRetention', { kind: 'audio', enabled: false });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect((await app.call('recordings.meeting', { meetingId })).recordings[0]!.audioDeletedAt).toBeNull();
  });
});

describe('capture du micro (mission 3, point 1 ; R-31, D3-6)', () => {
  const webm = (n: number, fill = 1) => {
    const b = new Uint8Array(n).fill(fill);
    b.set([0x1a, 0x45, 0xdf, 0xa3], 0);
    return b;
  };
  const chunk = (n: number, fill = 2) => new Uint8Array(n).fill(fill);

  it('sans accord : refus, micro jamais armé ; avec accord : armé pendant la capture, morceaux dans l’ordre, arrêt → enregistrement, micro désarmé', async () => {
    await expect(app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Aucun accord/) });
    expect(app.microphone.allows('media', ['audio'])).toBe(false);
    await granted();
    const started = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    expect(started).toMatchObject({ status: 'active', limits: { chunkMaxBytes: 1024 * 1024, maxSeconds: 4 * 3600 } });
    expect(app.microphone.allows('media', ['audio'])).toBe(true);
    expect(app.microphone.allows('media', ['audio', 'video'])).toBe(false);
    await app.call('recordings.appendCapture', { captureId: started.id, seq: 0, chunk: webm(1000) });
    await app.call('recordings.appendCapture', { captureId: started.id, seq: 0, chunk: webm(1000) }); // renvoi ignoré
    await expect(app.call('recordings.appendCapture', { captureId: started.id, seq: 2, chunk: chunk(10) })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/Morceau manquant/) });
    now = new Date('2026-10-01T09:00:05Z');
    const c1 = await app.call('recordings.appendCapture', { captureId: started.id, seq: 1, chunk: chunk(500) });
    expect(c1).toMatchObject({ bytes: 1500, chunks: 2, seconds: 5 });
    // Pause : micro désarmé ; un morceau livré en retard (audio d'avant la pause) est écrit sans réarmer le micro ;
    // reprise : réarmé.
    await app.call('recordings.pauseCapture', { captureId: started.id });
    expect(app.microphone.allows('media', ['audio'])).toBe(false);
    expect(await app.call('recordings.appendCapture', { captureId: started.id, seq: 2, chunk: chunk(10) })).toMatchObject({ status: 'paused', bytes: 1510 });
    expect(app.microphone.allows('media', ['audio'])).toBe(false);
    now = new Date('2026-10-01T09:10:00Z');
    await app.call('recordings.resumeCapture', { captureId: started.id });
    expect(app.microphone.allows('media', ['audio'])).toBe(true);
    now = new Date('2026-10-01T09:10:03Z');
    await app.call('recordings.appendCapture', { captureId: started.id, seq: 3, chunk: chunk(200) });
    const rec = await app.call('recordings.stopCapture', { captureId: started.id });
    expect(app.microphone.allows('media', ['audio'])).toBe(false);
    expect(rec).toMatchObject({ meetingId, mimeType: 'audio/webm', size: 1710, fileName: expect.stringMatching(/^capture-.*\.webm$/) });
    // Compte auteur (ADK9-4, MC30-M-3) : celui de l'appel qui produit l'enregistrement.
    expect(app.requireSession().db.get<{ a: string }>('SELECT created_by_account_id AS a FROM recordings WHERE id = ?', rec.id)!.a).toBe(app.requireSession().actor.id);
    const file = join(wsDir, 'files', 'recordings', meetingId);
    expect(readdirSync(file).filter((f) => f.endsWith('.webm'))).toHaveLength(1);
    expect(readdirSync(file).some((f) => f.endsWith('.project-os-partial'))).toBe(false);
    const st = await app.call('recordings.meeting', { meetingId });
    expect(st.captures).toEqual([expect.objectContaining({ status: 'finished', seconds: 8, recordingId: rec.id })]);
    // L'enregistrement capté se transcrit comme un import (accord d'envoi à chaque envoi).
    const e = await config('transcription-external');
    const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id });
    await app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: pv.fingerprint, consent: true });
    expect(server.uploads).toHaveLength(1);
  });

  it('accord retiré pendant la capture : arrêt immédiat, rien conservé, micro désarmé ; une seule capture armée à la fois', async () => {
    await granted();
    const other = (await app.call('meetings.schedule', { projectId, title: 'Autre', date: '2026-10-02' })).meeting.id;
    await app.call('recordings.recordConsent', { meetingId: other, decision: 'granted', participantsInformed: true });
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await expect(app.call('recordings.startCapture', { meetingId: other, mimeType: 'audio/webm' })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/Une autre capture/) });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(100) });
    await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    // M3-M-1 : la capture est terminée par le retrait lui-même, sans attendre le morceau suivant.
    expect(app.microphone.allows('media', ['audio'])).toBe(false);
    expect((await app.call('recordings.meeting', { meetingId })).captures[0]).toMatchObject({ status: 'discarded', note: expect.stringMatching(/retiré ; capture arrêtée, rien n’est conservé/) });
    await expect(app.call('recordings.appendCapture', { captureId: c.id, seq: 1, chunk: chunk(100) })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/n’est pas en cours/) });
    const st = await app.call('recordings.meeting', { meetingId });
    expect(st.recordings).toEqual([]);
    expect(st.captures[0]).toMatchObject({ status: 'discarded' });
    expect(existsSync(join(wsDir, 'files', 'recordings', meetingId)) ? readdirSync(join(wsDir, 'files', 'recordings', meetingId)) : []).toEqual([]);
  });

  it('interruption (fermeture pendant la capture) : partie synchronisée conservée, reprise ou suppression ; abandon', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(300) });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 1, chunk: chunk(200) });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    let st = await app.call('recordings.meeting', { meetingId });
    expect(st.captures[0]).toMatchObject({ status: 'interrupted', bytes: 500 });
    await expect(app.call('recordings.appendCapture', { captureId: c.id, seq: 2, chunk: chunk(10) })).rejects.toMatchObject({ code: 'VALIDATION' });
    const kept = await app.call('recordings.recoverCapture', { captureId: c.id, keep: true });
    expect(kept.status).toBe('recovered');
    st = await app.call('recordings.meeting', { meetingId });
    expect(st.recordings).toEqual([expect.objectContaining({ size: 500, fileName: expect.stringMatching(/partielle\.webm$/) })]);
    // Compte auteur d'une capture récupérée (MC30-M-3) : le compte qui récupère, comme `created_by`.
    expect(app.requireSession().db.get<{ a: string }>('SELECT created_by_account_id AS a FROM recordings WHERE id = ?', st.recordings[0]!.id)!.a).toBe(app.requireSession().actor.id);
    // Abandon d'une capture : fichier partiel retiré, rien d'enregistré.
    const d = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: d.id, seq: 0, chunk: webm(100) });
    await app.call('recordings.abortCapture', { captureId: d.id });
    expect(readdirSync(join(wsDir, 'files', 'recordings', meetingId)).some((f) => f.includes(d.id))).toBe(false);
    // Interruption puis suppression.
    const e = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: e.id, seq: 0, chunk: webm(100) });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect((await app.call('recordings.recoverCapture', { captureId: e.id, keep: false })).status).toBe('discarded');
    expect(readdirSync(join(wsDir, 'files', 'recordings', meetingId)).some((f) => f.includes(e.id))).toBe(false);
    expect((await app.call('recordings.meeting', { meetingId })).recordings).toHaveLength(1);
  });

  const partials = () => {
    const dir = join(wsDir, 'files', 'recordings', meetingId);
    return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.project-os-partial')) : [];
  };
  const events = async (action: string) => (await app.call('history.list', { limit: 200 })).filter((e) => e.entityKind === 'recording_capture' && e.action === action);

  it('M3-M-1 : retrait ou refus pendant une pause : capture terminée aussitôt, partiel retiré, trace ; essai E1', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(400) });
    await app.call('recordings.pauseCapture', { captureId: c.id });
    expect(partials()).toHaveLength(1);
    await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    expect(partials()).toEqual([]);
    expect((await app.call('recordings.meeting', { meetingId })).captures[0]).toMatchObject({ status: 'discarded' });
    expect(await events('discarded')).toHaveLength(1);
    await expect(app.call('recordings.resumeCapture', { captureId: c.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    // Refus : même effet sur une capture en cours.
    await granted();
    const d = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: d.id, seq: 0, chunk: webm(100) });
    await app.call('recordings.recordConsent', { meetingId, decision: 'refused', participantsInformed: true });
    expect(app.microphone.allows('media', ['audio'])).toBe(false);
    expect(partials()).toEqual([]);
    expect((await app.call('recordings.meeting', { meetingId })).captures.map((x) => x.status)).toEqual(['discarded', 'discarded']);
    expect((await app.call('recordings.meeting', { meetingId })).recordings).toEqual([]);
  });

  it('RW3-M-1 : nouvel « accordé » refusé pendant une capture ; arrêt → enregistrement conservé ; une seule décision « accordé »', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(400) });
    await expect(app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true })).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/déjà en vigueur/),
    });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 1, chunk: chunk(100) });
    await app.call('recordings.pauseCapture', { captureId: c.id });
    await app.call('recordings.resumeCapture', { captureId: c.id });
    const rec = await app.call('recordings.stopCapture', { captureId: c.id });
    expect(rec).toMatchObject({ meetingId, size: 500 });
    const st = await app.call('recordings.meeting', { meetingId });
    expect(st.captures).toEqual([expect.objectContaining({ status: 'finished', recordingId: rec.id })]);
    expect(st.consents.map((x) => x.decision)).toEqual(['granted']);
    const actions = (await app.call('history.list', { projectId, limit: 50 })).filter((e) => e.entityKind === 'recording_consent').map((e) => e.action);
    expect(actions).toEqual(['recording_granted']);
  });

  it('RW3-M-1 : deux « accordé » simultanés : un seul consigné', async () => {
    await app.call('recordings.setNotice', { notice: NOTICE });
    const both = await Promise.allSettled([
      app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true }),
      app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true }),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((await app.call('recordings.meeting', { meetingId })).consents.map((x) => x.decision)).toEqual(['granted']);
    // Retirer puis accorder reste possible.
    await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    expect((await app.call('recordings.meeting', { meetingId })).consents.map((x) => x.decision).sort()).toEqual(['granted', 'granted', 'withdrawn']);
  });

  it('M3-M-1 : capture interrompue puis retrait : partiel retiré ; essai E2 (pause, retrait, fermeture, réouverture)', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(400) });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect((await app.call('recordings.meeting', { meetingId })).captures[0]).toMatchObject({ status: 'interrupted', keepable: true });
    await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    expect(partials()).toEqual([]);
    expect((await app.call('recordings.meeting', { meetingId })).captures[0]).toMatchObject({ status: 'discarded', keepable: false });
    // E2 : pause, retrait, fermeture, réouverture : plus rien sur le disque, rien à conserver.
    await granted();
    const d = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: d.id, seq: 0, chunk: webm(400) });
    await app.call('recordings.pauseCapture', { captureId: d.id });
    await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect(partials()).toEqual([]);
    await expect(app.call('recordings.recoverCapture', { captureId: d.id, keep: true })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('M3-M-1 : à l’ouverture, partiel d’une capture interrompue retiré si l’accord de départ n’est plus en vigueur (trace), « Conserver » non proposé', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(400) });
    await app.call('recordings.pauseCapture', { captureId: c.id });
    // Nouvel accord : l'accord de départ de la capture n'est plus celui en vigueur (la capture n'est pas terminée par un accord).
    replacedConsent(); // accord de départ remplacé hors de l'API (RW3-M-1 : l'API refuse un second « accordé »)
    expect((await app.call('recordings.meeting', { meetingId })).captures[0]).toMatchObject({ status: 'paused' });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect(partials()).toEqual([]);
    const cap = (await app.call('recordings.meeting', { meetingId })).captures[0]!;
    expect(cap).toMatchObject({ status: 'discarded', keepable: false, note: expect.stringMatching(/plus en vigueur.*retirée à l’ouverture/) });
    expect(await events('discarded')).toHaveLength(1);
  });

  it('M3-M-1 : capture interrompue dont l’accord de départ a été remplacé pendant la session : « Conserver » refusé et non proposé (essai E2)', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(400) });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    replacedConsent(); // accord de départ remplacé hors de l'API (RW3-M-1 : l'API refuse un second « accordé »)
    expect((await app.call('recordings.meeting', { meetingId })).captures[0]).toMatchObject({ status: 'interrupted', keepable: false });
    await expect(app.call('recordings.recoverCapture', { captureId: c.id, keep: true })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/plus en vigueur/) });
    expect((await app.call('recordings.meeting', { meetingId })).recordings).toEqual([]);
    expect((await app.call('recordings.recoverCapture', { captureId: c.id, keep: false })).status).toBe('discarded');
    expect(partials()).toEqual([]);
  });

  it('M3-M-3 : trace « interrompue » à l’ouverture ; armement laissé par une session précédente retiré (nouvelle capture possible)', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(100) });
    expect(app.microphone.allows('media', ['audio'])).toBe(true);
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect(app.microphone.allows('media', ['audio'])).toBe(false);
    expect(await events('interrupted')).toHaveLength(1);
    // L'armement de la capture interrompue ne bloque pas une nouvelle capture.
    const d = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    expect(d.status).toBe('active');
    await app.call('workspace.close');
    // Même garde au démarrage : armement d'une capture ouverte sans écrivain retiré avant d'armer la nouvelle.
    await app.call('workspace.open', { directory: wsDir });
    app.microphone.armMicrophone(d.id, 60_000);
    const e = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    expect(e.status).toBe('active');
  });

  it('M3-M-2 : armement refusé → rien n’est écrit ; renvoi du même morceau écrit une seule fois', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(100) });
    app.microphone.disarmMicrophone(c.id);
    app.microphone.armMicrophone('autre-capture', 60_000);
    await expect(app.call('recordings.appendCapture', { captureId: c.id, seq: 1, chunk: chunk(50) })).rejects.toMatchObject({ code: 'CONFLICT' });
    const partial = join(wsDir, 'files', 'recordings', meetingId, partials()[0]!);
    expect(statSync(partial).size).toBe(100);
    expect((await app.call('recordings.meeting', { meetingId })).captures[0]).toMatchObject({ bytes: 100, chunks: 1 });
    app.microphone.disarmMicrophone('autre-capture');
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 1, chunk: chunk(50) });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 1, chunk: chunk(50) }); // renvoi ignoré
    expect((await app.call('recordings.stopCapture', { captureId: c.id })).size).toBe(150);
  });

  it('M3-M-3 : reprise refusée si l’accord a changé pendant la pause ; arrêt refusé si l’accord a changé (essais E1, E4)', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(100) });
    await app.call('recordings.pauseCapture', { captureId: c.id });
    replacedConsent(); // accord de départ remplacé hors de l'API (RW3-M-1 : l'API refuse un second « accordé »)
    await expect(app.call('recordings.resumeCapture', { captureId: c.id })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/retiré/) });
    expect(app.microphone.allows('media', ['audio'])).toBe(false);
    expect(partials()).toEqual([]);
    const d = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: d.id, seq: 0, chunk: webm(100) });
    replacedConsent(); // accord de départ remplacé hors de l'API (RW3-M-1 : l'API refuse un second « accordé »)
    await expect(app.call('recordings.stopCapture', { captureId: d.id })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/rien n’est conservé/) });
    expect((await app.call('recordings.meeting', { meetingId })).recordings).toEqual([]);
    expect(partials()).toEqual([]);
  });

  it('M3-M-3 : bornes : durée maximale de 4 h (essai E7), morceau vide ou de plus de 1 Mio refusé', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(100) });
    await expect(app.call('recordings.appendCapture', { captureId: c.id, seq: 1, chunk: new Uint8Array(0) })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('recordings.appendCapture', { captureId: c.id, seq: 1, chunk: new Uint8Array(1024 * 1024 + 1) })).rejects.toMatchObject({ code: 'VALIDATION' });
    now = new Date('2026-10-01T13:00:01Z'); // 4 h et 1 s de capture active
    await expect(app.call('recordings.appendCapture', { captureId: c.id, seq: 1, chunk: chunk(10) })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Durée maximale/) });
    expect((await app.call('recordings.meeting', { meetingId })).captures[0]).toMatchObject({ bytes: 100, chunks: 1 });
    expect((await app.call('recordings.stopCapture', { captureId: c.id })).size).toBe(100);
  });

  it('M3-M-5 : signature du premier morceau contrôlée ; partiel vide non conservable ; repli de l’arrêt tracé', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await expect(app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: chunk(100) })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/pas un flux WebM/) });
    expect((await app.call('recordings.meeting', { meetingId })).captures[0]).toMatchObject({ bytes: 0, chunks: 0 });
    await app.call('recordings.abortCapture', { captureId: c.id });
    const o = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/ogg' });
    await expect(app.call('recordings.appendCapture', { captureId: o.id, seq: 0, chunk: webm(100) })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/pas un flux Ogg/) });
    const ogg = new Uint8Array(100).fill(3);
    ogg.set([0x4f, 0x67, 0x67, 0x53], 0);
    await app.call('recordings.appendCapture', { captureId: o.id, seq: 0, chunk: ogg });
    await app.call('recordings.abortCapture', { captureId: o.id });
    // Capture interrompue sans aucun morceau : seule la suppression est possible (essai E14).
    const e = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect((await app.call('recordings.meeting', { meetingId })).captures.find((x) => x.id === e.id)).toMatchObject({ status: 'interrupted', keepable: false });
    await expect(app.call('recordings.recoverCapture', { captureId: e.id, keep: true })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Aucun son/) });
    expect((await app.call('recordings.recoverCapture', { captureId: e.id, keep: false })).status).toBe('discarded');
    // Repli de l'arrêt (accord remplacé entre les deux contrôles) : capture non conservée et tracée.
    const f = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: f.id, seq: 0, chunk: webm(100) });
    const session = (app as unknown as { requireSession(): { db: { run(sql: string, ...p: unknown[]): unknown } } }).requireSession();
    const before = (await events('discarded')).length;
    const orig = app.call.bind(app) as unknown as (m: string, p?: unknown) => Promise<unknown>;
    const pending = orig('recordings.stopCapture', { captureId: f.id }).catch((x: unknown) => x);
    // Le second contrôle a lieu après la publication du fichier (étape asynchrone) : l'accord est retiré entre les deux.
    session.db.run("INSERT INTO recording_consents (id, meeting_id, project_id, kind, decision, participants_informed, notice, note, data_sent, at, by_name) VALUES ('retrait-direct', ?, ?, 'recording', 'withdrawn', 1, NULL, NULL, '[]', ?, 'Testeur')", meetingId, projectId, '2026-10-01T09:00:00.000Z');
    expect(await pending).toMatchObject({ code: 'VALIDATION' });
    expect((await events('discarded')).length).toBe(before + 1);
    expect((await app.call('recordings.meeting', { meetingId })).recordings).toEqual([]);
  });

  const recordingFiles = () => {
    const dir = join(wsDir, 'files', 'recordings', meetingId);
    return existsSync(dir) ? readdirSync(dir) : [];
  };

  it('LM3-1 (N12) : « conserver » lancé en même temps qu’un retrait : rien n’est conservé, trace, fichier retiré', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    // Partiel volumineux : la publication (hachage) laisse le temps au retrait d'être enregistré.
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(1024 * 1024) });
    for (let i = 1; i < 8; i++) await app.call('recordings.appendCapture', { captureId: c.id, seq: i, chunk: chunk(1024 * 1024) });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    const [kept, withdrawn] = await Promise.allSettled([
      app.call('recordings.recoverCapture', { captureId: c.id, keep: true }),
      app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true }),
    ]);
    expect(withdrawn.status).toBe('fulfilled');
    expect(kept.status).toBe('rejected');
    const st = await app.call('recordings.meeting', { meetingId });
    expect(st.recordings).toEqual([]);
    expect(st.captures[0]).toMatchObject({ status: 'discarded' });
    expect(recordingFiles()).toEqual([]);
    expect((await events('discarded')).length).toBeGreaterThanOrEqual(1);
  });

  it('LM3-1 (N6) : démarrage lancé en même temps qu’un retrait : aucune capture ouverte, micro désarmé, rien sur le disque', async () => {
    await granted();
    const [started, withdrawn] = await Promise.allSettled([
      app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' }),
      app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true }),
    ]);
    expect(withdrawn.status).toBe('fulfilled');
    const st = await app.call('recordings.meeting', { meetingId });
    // Quel que soit l'ordre : aucune capture ne reste ouverte après le retrait.
    expect(st.captures.every((x) => x.status !== 'active' && x.status !== 'paused')).toBe(true);
    if (started.status === 'fulfilled') expect(st.captures.find((x) => x.id === started.value.id)).toMatchObject({ status: 'discarded' });
    expect(app.microphone.allows('media', ['audio'])).toBe(false);
    expect(recordingFiles()).toEqual([]);
  });

  /**
   * Changement d'accord inscrit **juste avant la transaction** de l'opération (après la lecture de l'accord) : crochet sur
   * `session.tx`, armé au bon moment (LM4-1). `remplace` : nouvel accord accordé (autre identifiant) au lieu d'un retrait.
   */
  function avantTransaction(remplace: boolean) {
    const session = (app as unknown as { requireSession(): { db: { run(sql: string, ...p: unknown[]): unknown }; tx<T>(fn: () => T): T } }).requireSession();
    const origTx = session.tx.bind(session);
    let arme = false;
    let n = 0;
    session.tx = <T,>(fn: () => T): T => {
      if (arme) {
        arme = false;
        n++;
        session.db.run(
          "INSERT INTO recording_consents (id, meeting_id, project_id, kind, decision, participants_informed, notice, note, data_sent, at, by_name) VALUES (?, ?, ?, 'recording', ?, 1, NULL, NULL, '[]', ?, 'Testeur')",
          `changement-${n}`,
          meetingId,
          projectId,
          remplace ? 'granted' : 'withdrawn',
          `2026-10-01T09:00:0${n}.000Z`,
        );
      }
      return origTx(fn);
    };
    return {
      armer: () => (arme = true),
      retirer: () => (session.tx = origTx),
    };
  }

  for (const remplace of [false, true]) {
    it(`LM4-1 (V1${remplace ? 'b' : ''}) : accord ${remplace ? 'remplacé' : 'retiré'} après sa lecture, avant la transaction du démarrage : refus « a changé », trace, micro désarmé, rien gardé`, async () => {
      await granted();
      const crochet = avantTransaction(remplace);
      const orig = app.call.bind(app) as unknown as (m: string, p?: unknown) => Promise<unknown>;
      (app as unknown as { call: typeof orig }).call = async (m, p) => {
        const r = await orig(m, p);
        if (m === 'meetings.get') crochet.armer(); // l'accord est lu juste après, puis vient la transaction
        return r;
      };
      try {
        await expect(orig('recordings.startCapture', { meetingId, mimeType: 'audio/webm' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/a changé pendant le démarrage/) });
      } finally {
        (app as unknown as { call: typeof orig }).call = orig;
        crochet.retirer();
      }
      expect(app.microphone.allows('media', ['audio'])).toBe(false);
      expect((await app.call('recordings.meeting', { meetingId })).captures).toEqual([]);
      expect(recordingFiles()).toEqual([]);
      const traces = await events('discarded');
      expect(traces).toHaveLength(1);
      expect(String((traces[0]!.data as { summary?: string }).summary)).toMatch(/non démarrée/);
      expect(await events('started')).toEqual([]);
    });

    it(`LM4-1 (V2${remplace ? 'b' : ''}) : accord ${remplace ? 'remplacé' : 'retiré'} pendant la publication d’un partiel : refus, capture « discarded », une seule trace, aucun fichier`, async () => {
      await granted();
      const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
      await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(400) });
      await app.call('workspace.close');
      await app.call('workspace.open', { directory: wsDir });
      const crochet = avantTransaction(remplace);
      crochet.armer(); // première transaction de la reprise : après la publication du fichier
      try {
        await expect(app.call('recordings.recoverCapture', { captureId: c.id, keep: true })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/n’est plus en vigueur/) });
      } finally {
        crochet.retirer();
      }
      const st = await app.call('recordings.meeting', { meetingId });
      expect(st.recordings).toEqual([]);
      expect(st.captures[0]).toMatchObject({ status: 'discarded' });
      expect(recordingFiles()).toEqual([]);
      expect(await events('discarded')).toHaveLength(1);
      expect((await app.call('history.list', { limit: 200 })).some((e) => e.action === 'captured_partial')).toBe(false);
      await app.call('workspace.close');
      await app.call('workspace.open', { directory: wsDir });
      expect((await app.call('recordings.meeting', { meetingId })).recordings).toEqual([]);
      expect(recordingFiles()).toEqual([]);
    });
  }

  it('LM4-2 (V8b) : accord remplacé pendant la pause : le morceau tardif est refusé, la capture terminée, rien gardé', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(100) });
    await app.call('recordings.pauseCapture', { captureId: c.id });
    replacedConsent(); // accord de départ remplacé hors de l'API (RW3-M-1 : l'API refuse un second « accordé »)
    await expect(app.call('recordings.appendCapture', { captureId: c.id, seq: 1, chunk: chunk(50) })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/retiré/) });
    expect((await app.call('recordings.meeting', { meetingId })).captures[0]).toMatchObject({ status: 'discarded' });
    expect(partials()).toEqual([]);
    expect(app.microphone.allows('media', ['audio'])).toBe(false);
  });

  it('LM4-3 : morceau reçu pendant la pause accepté dans les 5 s, refusé au-delà (capture toujours en pause, micro jamais réarmé)', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(100) });
    await app.call('recordings.pauseCapture', { captureId: c.id });
    now = new Date('2026-10-01T09:00:05.000Z'); // borne exacte : 5,000 s acceptée (LM5-4)
    expect(await app.call('recordings.appendCapture', { captureId: c.id, seq: 1, chunk: chunk(50) })).toMatchObject({ status: 'paused', bytes: 150 });
    now = new Date('2026-10-01T09:00:05.001Z'); // 5,001 s : refusée
    await expect(app.call('recordings.appendCapture', { captureId: c.id, seq: 2, chunk: chunk(50) })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/plus de 5 s après la pause/) });
    now = new Date('2026-10-01T08:59:00Z'); // horloge reculée : écart négatif refusé (LM5-2), message distinct (LM6-1)
    await expect(app.call('recordings.appendCapture', { captureId: c.id, seq: 2, chunk: chunk(50) })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/horloge du poste reculée depuis la pause/) });
    now = new Date('2026-10-01T08:59:59.999Z'); // 1 ms avant l'heure de pause : même refus (écart de −1 ms, LM6-1)
    await expect(app.call('recordings.appendCapture', { captureId: c.id, seq: 2, chunk: chunk(50) })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/horloge du poste reculée/) });
    now = new Date('2026-10-01T09:00:06Z');
    await expect(app.call('recordings.appendCapture', { captureId: c.id, seq: 2, chunk: chunk(50) })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/plus de 5 s après la pause/) });
    expect((await app.call('recordings.meeting', { meetingId })).captures[0]).toMatchObject({ status: 'paused', bytes: 150 });
    now = new Date('2026-10-01T10:00:00Z'); // une heure après : toujours refusé
    await expect(app.call('recordings.appendCapture', { captureId: c.id, seq: 2, chunk: chunk(50) })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(app.microphone.allows('media', ['audio'])).toBe(false);
    // Reprise puis nouvelle pause : nouvelle fenêtre.
    await app.call('recordings.resumeCapture', { captureId: c.id });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 2, chunk: chunk(50) });
    await app.call('recordings.pauseCapture', { captureId: c.id });
    expect(await app.call('recordings.appendCapture', { captureId: c.id, seq: 3, chunk: chunk(50) })).toMatchObject({ bytes: 250 });
    expect((await app.call('recordings.stopCapture', { captureId: c.id })).size).toBe(250);
  });

  it('LM4-2 (V11) : échec du traitement des captures à l’ouverture : conservation automatique quand même appliquée, deux traces', async () => {
    const { rec } = await transcribed();
    await app.call('recordings.setRetention', { kind: 'audio', days: 30, justification: 'Le temps de valider le compte rendu' });
    const pv = await app.call('recordings.previewRetention', { kind: 'audio' });
    await app.call('recordings.setAutoRetention', { kind: 'audio', enabled: true, fingerprint: pv.fingerprint });
    now = new Date('2026-11-15T09:00:00Z');
    const orig = RecordingService.prototype.markInterruptedCaptures;
    RecordingService.prototype.markInterruptedCaptures = () => {
      throw new Error('échec simulé des captures');
    };
    try {
      await app.call('workspace.close');
      await app.call('workspace.open', { directory: wsDir });
    } finally {
      RecordingService.prototype.markInterruptedCaptures = orig;
    }
    expect((await app.call('recordings.meeting', { meetingId })).recordings.find((r) => r.id === rec.id)!.audioDeletedAt).toBe('2026-11-15T09:00:00.000Z');
    const hist = await app.call('history.list', { limit: 100 });
    expect(hist.some((e) => e.entityKind === 'recording_retention' && e.action === 'applied_auto')).toBe(true);
    expect(hist.find((e) => e.entityKind === 'recording_capture' && e.action === 'open_failed')!.data).toMatchObject({ summary: expect.stringMatching(/échec simulé des captures/) });
    expect(hist.some((e) => e.action === 'auto_failed')).toBe(false);
  });

  it('LM3-3 : repli de l’arrêt atteint (accord changé pendant la finalisation du fichier) : non conservé et tracé', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(100) });
    const session = (app as unknown as { requireSession(): { db: { run(sql: string, ...p: unknown[]): unknown }; service<T>(k: string, f: () => T): T } }).requireSession();
    const svc = session.service<{ writers: Map<string, { finish(): Promise<unknown> }> }>('recordings', () => {
      throw new Error('service absent');
    });
    const w = svc.writers.get(c.id)!;
    const finish = w.finish.bind(w);
    w.finish = async () => {
      const r = await finish();
      session.db.run("INSERT INTO recording_consents (id, meeting_id, project_id, kind, decision, participants_informed, notice, note, data_sent, at, by_name) VALUES ('retrait-finalisation', ?, ?, 'recording', 'withdrawn', 1, NULL, NULL, '[]', ?, 'Testeur')", meetingId, projectId, '2026-10-01T09:00:00.000Z');
      return r;
    };
    await expect(app.call('recordings.stopCapture', { captureId: c.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    const cap = (await app.call('recordings.meeting', { meetingId })).captures[0]!;
    expect(cap).toMatchObject({ status: 'discarded' });
    expect(cap.note).not.toMatch(/avant l’arrêt/);
    expect((await events('discarded')).some((e) => /non conservée/.test(String((e.data as { summary?: string }).summary)))).toBe(true);
    expect((await app.call('recordings.meeting', { meetingId })).recordings).toEqual([]);
    expect(recordingFiles()).toEqual([]);
  });

  it('LM3-3 (N11) : capture déjà « interrompue », accord remplacé ensuite : partiel retiré à l’ouverture suivante', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(400) });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect((await app.call('recordings.meeting', { meetingId })).captures[0]).toMatchObject({ status: 'interrupted' });
    replacedConsent(); // accord de départ remplacé hors de l'API (RW3-M-1 : l'API refuse un second « accordé »)
    expect(partials()).toHaveLength(1);
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect(partials()).toEqual([]);
    expect((await app.call('recordings.meeting', { meetingId })).captures[0]).toMatchObject({ status: 'discarded', note: expect.stringMatching(/retirée à l’ouverture/) });
  });

  it('K-12 : tables et dossier propres au poste déclarés ; aucune méthode du module n’est captée', async () => {
    const mod = BACKEND_MODULES.find((m) => m.id === 'recordings')!;
    expect(mod.replication).toMatchObject({ stationFileDirs: ['recordings'], uncapturedMethods: ['recordings.*', ...RECORDING_SHARE_READ_METHODS] });
    expect([...mod.replication!.stationTables!].sort()).toEqual([
      'recording_audio_purges',
      'recording_captures',
      'recording_consents',
      'recording_excerpts',
      'recording_extractions',
      'recording_retention_runs',
      'recording_settings',
      'recording_share_contents',
      'recording_share_outbox',
      'recording_transcripts',
      'recordings',
    ]);
    const dispatcher = (app as unknown as { dispatcher: { uncapturedReason(m: string, p: unknown): string | null } }).dispatcher;
    const methods = Object.keys(API_PARAM_SCHEMAS).filter((m) => m.startsWith('recordings.'));
    expect(methods.length).toBeGreaterThan(20);
    for (const m of methods) expect(dispatcher.uncapturedReason(m, {}), m).not.toBeNull();
    expect(dispatcher.uncapturedReason('recordings.startCapture', { meetingId, mimeType: 'audio/webm' })).toBe('declared');
  });
});

describe('secrets', () => {
  it('clé du moteur absente de l’espace, de la sauvegarde et de l’export ; clé renvoyée tronquée masquée', async () => {
    await transcribed();
    const backup = join(root, 'sauvegarde.zip');
    await app.call('backup.create', { destination: backup });
    const exported = join(root, 'export.json');
    await app.call('backup.exportData', { destination: exported, password: 'mot-de-passe-de-test' });
    // Enveloppe POSENC et contenu déchiffré : la clé n'apparaît nulle part (SEC-01).
    expect(readFileSync(exported).includes(Buffer.from(KEY))).toBe(false);
    expect((await decryptPayload(exported, { password: 'mot-de-passe-de-test' })).plain.includes(Buffer.from(KEY))).toBe(false);
    const zip = ZipReader.open(backup);
    try {
      for (const e of zip.entries) expect(zip.read(e).includes(Buffer.from(KEY)), e.name).toBe(false);
    } finally {
      zip.close();
    }
    await app.call('workspace.close');
    for (const f of filesUnder(wsDir)) expect(readFileSync(f).includes(Buffer.from(KEY)), f).toBe(false);
  });
});
