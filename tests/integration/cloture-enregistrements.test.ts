/**
 * CORR-UC22-CLOTURE-ENR (UC-22, UC-30) : un projet clôturé est en lecture seule aussi pour le module Enregistrements.
 * Par l'API réelle : accord d'enregistrement (et retrait), import d'audio, capture, transcription, actions extraites
 * sont refusés avec le message commun des autres modules ; la lecture reste permise ; projet ouvert : inchangé.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { DEFAULT_REPLY, DEFAULT_TRANSCRIPT, startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

const KEY = 'sk-transcription-SIMULEE-QXZW-0002';
const NOTICE = { purpose: 'Rédiger le compte rendu du comité', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };
const CLOS = /clôturé ou archivé/;

let server: SimulatedAssistantServer;
let root: string;
let app: BackendApp;
let projectId: string;
let meetingId: string;
let audio: string;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY });
});
afterAll(() => server.close());

beforeEach(async () => {
  server.set({ mode: 'ok', key: KEY, transcript: DEFAULT_TRANSCRIPT, reply: DEFAULT_REPLY, echoKey: false, failAfterReplies: null });
  root = mkdtempSync(join(tmpdir(), 'pos-clot-enr-'));
  app = new BackendApp({
    settingsDir: join(root, 'settings'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(root, 'ws'),
    defaultUserName: 'Testeur',
    clock: () => new Date('2026-10-01T09:00:00Z'),
    secrets: new MemorySecretStore(),
  });
  await app.call('workspace.create', { directory: join(root, 'ws', 'espace'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité de pilotage', date: '2026-10-01' })).meeting.id;
  mkdirSync(join(root, 'sources'));
  audio = join(root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
});
afterEach(() => {
  app.dispose();
  rmSync(root, { recursive: true, force: true });
});

async function close() {
  const rev = (await app.call('projects.get', { id: projectId })).project.rev;
  await app.call('projects.close', { id: projectId, rev, kind: 'approved', comment: 'Clôture pour l’essai.' });
  expect((await app.call('projects.get', { id: projectId })).project.status).not.toBe('active');
}

describe('UC-22 : projet clôturé, enregistrements en lecture seule', () => {
  it('projet ouvert : accord, import, retrait fonctionnent comme avant', async () => {
    await app.call('recordings.setNotice', { notice: NOTICE });
    await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    expect(rec.meetingId).toBe(meetingId);
    const st = await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    expect(st.recordingConsent).toBeNull();
  });

  it('projet clôturé : chaque écriture est refusée sans rien persister ; lecture et liste permises', async () => {
    await app.call('recordings.setNotice', { notice: NOTICE });
    await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    let engine = await app.call('providers.create', { providerId: 'transcription-external', baseUrl: server.base.openai, model: 'modele-simule-a' });
    engine = await app.call('providers.setKey', { id: engine.id, key: KEY });
    expect((await app.call('providers.test', { id: engine.id })).ok).toBe(true);
    engine = await app.call('providers.get', { id: engine.id });
    engine = await app.call('providers.enable', { id: engine.id, rev: engine.rev, consent: true });
    const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id, language: 'fr' });
    const before = await app.call('recordings.meeting', { meetingId });

    await close();

    const refus = { code: 'FORBIDDEN', message: expect.stringMatching(CLOS) };
    await expect(app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true })).rejects.toMatchObject(refus);
    await expect(app.call('recordings.recordConsent', { meetingId, decision: 'refused', participantsInformed: true })).rejects.toMatchObject(refus);
    await expect(app.call('recordings.importAudio', { meetingId, sourcePath: audio })).rejects.toMatchObject(refus);
    await expect(app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' })).rejects.toMatchObject(refus);
    await expect(app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, language: 'fr', fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject(refus);
    expect(server.uploads.length).toBe(0);

    const after = await app.call('recordings.meeting', { meetingId });
    expect(after.recordings.map((r) => r.id)).toEqual(before.recordings.map((r) => r.id));
    expect(after.consents.length).toBe(before.consents.length);
    expect(after.recordingConsent?.id).toBe(before.recordingConsent?.id);
    expect((await app.call('recordings.list', { projectId })).map((r) => r.id)).toEqual([rec.id]);
    expect((await app.call('recordings.audioData', { recordingId: rec.id })).size).toBeGreaterThan(0);
    expect((await app.call('recordings.captures', { meetingId })).length).toBe(0);
  });
});
