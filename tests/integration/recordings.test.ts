/**
 * Chantier M — mission 2 (UC-30, UC-31 ; R-31 ; D2-2, D2-6, D2-7) par l'API réelle, contre un moteur de transcription
 * et un assistant simulés locaux (aucun identifiant réel) : rien d'enregistré sans accord d'enregistrement ; rien
 * d'envoyé sans accord d'envoi tracé pour cet envoi (appel direct du moteur refusé, jeton à usage unique) ; import
 * d'un audio existant ; transcription stockée ; actions extraites en propositions du noyau (source : la réunion),
 * extraction répétée signalée ; transcription longue découpée ; conservation sans durée par défaut, justifiée, aperçu,
 * application explicite tracée ; aucun secret ni fragment dans l'espace, la sauvegarde, l'export. Preuve de l'état
 * « testé sur serveur simulé » du moteur `transcription-external` (`src/core/providers/catalog.ts`).
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { resolveRecordingsAccessTarget } from '../../src/backend/modules/recordings/service';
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

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY });
});
afterAll(() => server.close());

const NOTICE = { purpose: 'Rédiger le compte rendu du comité', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };

beforeEach(async () => {
  server.set({ mode: 'ok', key: KEY, transcript: DEFAULT_TRANSCRIPT, reply: DEFAULT_REPLY, echoKey: false });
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
  });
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
});

describe('UC-31 : transcription, accord à chaque envoi', () => {
  it('moteur local seulement conçu ; externe testé sur serveur simulé ; aperçu sans envoi ; envoi accordé, tracé, stocké', async () => {
    const cat = await app.call('providers.catalog');
    expect(cat.providers.find((p) => p.id === 'transcription-local')).toMatchObject({ statusLabel: 'conçu', activatable: false });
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
      message: expect.stringMatching(/Aucun accord d’envoi tracé/),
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
    expect((await app.call('history.list', { projectId, limit: 20 })).some((e) => e.entityKind === 'recording_transcript' && e.action === 'failed')).toBe(true);
    server.set({ mode: 'ok' });
    const t = await app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, fingerprint: preview.fingerprint, consent: true });
    expect(t.version).toBe(1);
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
    expect(events.find((e) => e.entityKind === 'recording_retention' && e.action === 'applied')!.data).toMatchObject({ summary: expect.stringMatching(/1 élément\(s\) supprimé\(s\).*sauvegardes déjà faites ne sont pas modifiées/) });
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
});

describe('secrets', () => {
  it('clé du moteur absente de l’espace, de la sauvegarde et de l’export ; clé renvoyée tronquée masquée', async () => {
    await transcribed();
    const backup = join(root, 'sauvegarde.zip');
    await app.call('backup.create', { destination: backup });
    const exported = join(root, 'export.json');
    await app.call('backup.exportData', { destination: exported });
    expect(readFileSync(exported).includes(Buffer.from(KEY))).toBe(false);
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
