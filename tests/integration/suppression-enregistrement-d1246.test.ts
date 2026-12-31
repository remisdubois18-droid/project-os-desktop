/**
 * D-1246 (UC-31) : une personne supprime un son ou une transcription sans attendre la durée de conservation, et garde une copie du son.
 * Par les appels publics, données inventées, moteur de transcription simulé.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { startTranscriptionRun } from '../../src/backend/util/transcription-run';
import { octetsDuSon } from '../helpers/magasin';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

const KEY = 'sk-transcription-SIMULEE-QXZW-1246';
const NOTICE = { purpose: 'Rédiger le compte rendu', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };

let server: SimulatedAssistantServer;
let root: string;
let app: BackendApp;
let projectId: string;
let meetingId: string;
let audio: string;

const db = () => app.requireSession().db;
const list = () => app.call('recordings.list', { meetingId });

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY });
});
afterAll(() => server.close());

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-d1246-'));
  app = new BackendApp({
    settingsDir: join(root, 'settings'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(root, 'ws'),
    defaultUserName: 'Claire',
    clock: () => new Date('2026-12-30T09:00:00Z'),
    secrets: new MemorySecretStore(),
  });
  await app.call('workspace.create', { name: 'Essai D-1246', directory: join(root, 'espace') });
  projectId = (await app.call('projects.create', { name: 'Projet A', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-12-30' })).meeting.id;
  mkdirSync(join(root, 'sources'));
  audio = join(root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
  await app.call('recordings.setNotice', { notice: NOTICE });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
});
afterEach(async () => {
  await app.call('workspace.close').catch(() => undefined);
  app.dispose();
  rmSync(root, { recursive: true, force: true });
});

/** Un son transcrit, puis corrigé : deux versions qui portent les mêmes paroles. */
async function transcribed() {
  const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
  let c = await app.call('providers.create', { providerId: 'transcription-external', baseUrl: server.base.openai, model: 'modele-simule-a' });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  await app.call('providers.test', { id: c.id });
  c = await app.call('providers.get', { id: c.id });
  const e = await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
  const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id, language: 'fr' });
  const first = await app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, language: 'fr', fingerprint: pv.fingerprint, consent: true });
  const second = await app.call('recordings.correctTranscript', { transcriptId: first.id, segments: first.segments.map((s, index) => ({ index, text: `${s.text} (relu)` })) });
  db().run('INSERT INTO recording_excerpts (proposal_id, excerpt, recording_id, created_at) VALUES (?, ?, ?, ?)', 'proposition', 'Bonjour à tous.', rec.id, '2026-12-30T09:00:00Z');
  return { rec, first, second };
}
const wordsLeft = () => db().all<{ text: string; segments: string }>('SELECT text, segments FROM recording_transcripts').map((t) => t.text + t.segments);

describe('supprimer un enregistrement à la main', () => {
  it('le son et ses transcriptions : plus aucun son, plus aucun mot, dans aucune version ; la trace dit qui et quoi', async () => {
    const { rec, first } = await transcribed();
    expect(octetsDuSon(app, rec.id)).not.toBeNull();
    await expect(app.call('recordings.remove', { recordingIds: [rec.id], what: 'all' })).resolves.toMatchObject({ sounds: 1, transcripts: 2, pending: 0 });
    expect(octetsDuSon(app, rec.id)).toBeNull();
    expect(wordsLeft()).toEqual(['[]', '[]']);
    expect(db().all('SELECT * FROM recording_excerpts')).toEqual([]);
    const after = (await list())[0]!;
    expect(after).toMatchObject({ audioDeletedBy: 'by_hand', audioPurgePending: false });
    expect(after.transcripts.map((t) => t.deletedBy)).toEqual(['by_hand', 'by_hand']);
    const ev = db().get<{ data: string }>("SELECT data FROM events WHERE entity_kind = 'recording' AND action = 'removed_by_hand' AND entity_id = ?", rec.id)!;
    expect(JSON.parse(ev.data).summary).toBe('À la main : son supprimé, 2 textes de transcription supprimés ; les sauvegardes déjà faites ne sont pas modifiées');
    // Les refus disent la vraie cause.
    await expect(app.call('recordings.audioData', { recordingId: rec.id })).rejects.toMatchObject({ message: expect.stringContaining('supprimé à la main') });
    await expect(app.call('recordings.correctTranscript', { transcriptId: first.id, segments: first.segments.map((s, index) => ({ index, text: s.text })) })).rejects.toMatchObject({ code: 'IMMUTABLE', message: expect.stringContaining('à la main') });
    // Une seconde demande ne retire rien et n'écrit rien.
    await expect(app.call('recordings.remove', { recordingIds: [rec.id], what: 'all' })).resolves.toMatchObject({ sounds: 0, transcripts: 0 });
    expect(db().get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'removed_by_hand'")!.n).toBe(1);
  });

  it('le son seul : le texte reste ; les transcriptions seules : le son reste et se transcrit encore', async () => {
    const { rec, second } = await transcribed();
    const elsewhere = (await app.call('meetings.schedule', { projectId, title: 'Autre réunion', date: '2026-10-02' })).meeting.id;
    await app.call('recordings.recordConsent', { meetingId: elsewhere, decision: 'granted', participantsInformed: true });
    const other = await app.call('recordings.importAudio', { meetingId: elsewhere, sourcePath: audio });
    await app.call('recordings.remove', { recordingIds: [rec.id], what: 'audio' });
    expect((await app.call('recordings.transcript', { id: second.id })).text).toContain('(relu)');
    // Le même fichier importé dans deux réunions n'est gardé qu'une fois : l'autre enregistrement garde le sien.
    expect((await app.call('recordings.audioData', { recordingId: other.id })).data.byteLength).toBe(readFileSync(audio).byteLength);
    await app.call('recordings.remove', { recordingIds: [rec.id], what: 'transcripts' });
    expect(wordsLeft()).toEqual(['[]', '[]']);
    expect((await app.call('recordings.list', { meetingId: elsewhere })).find((r) => r.id === other.id)).toMatchObject({ audioDeletedAt: null });
  });

  it('après un retrait d’accord et dans un projet clôturé : permis ; projet gelé : refusé, rien ne part', async () => {
    const { rec } = await transcribed();
    await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    db().run("UPDATE projects SET status = 'closed' WHERE id = ?", projectId);
    await app.call('retention.hold', { projectId, reason: 'Contentieux' });
    await expect(app.call('recordings.remove', { recordingIds: [rec.id], what: 'all' })).rejects.toMatchObject({ code: 'FORBIDDEN', message: expect.stringContaining('gelé (motif : Contentieux)') });
    expect(octetsDuSon(app, rec.id)).not.toBeNull();
    await app.call('retention.release', { projectId });
    await expect(app.call('recordings.remove', { recordingIds: [rec.id], what: 'all' })).resolves.toMatchObject({ sounds: 1, transcripts: 2 });
  });

  it('pendant une transcription du poste : refusé, puis permis', async () => {
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const run = startTranscriptionRun({ recordingId: rec.id, audioSeconds: 2 });
    try {
      await expect(app.call('recordings.remove', { recordingIds: [rec.id], what: 'audio' })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('est en cours') });
    } finally {
      run.finish();
    }
    await expect(app.call('recordings.remove', { recordingIds: [rec.id], what: 'audio' })).resolves.toMatchObject({ sounds: 1 });
  });

  it('pendant l’envoi à un service en ligne : refusé ; ce qui est supprimé ensuite ne revient pas', async () => {
    const { rec } = await transcribed();
    const [config] = await app.call('providers.list', {});
    const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: config!.id, language: 'fr' });
    server.set({ mode: 'delay', delayMs: 400 });
    try {
      const sent = app.call('recordings.transcribe', { recordingId: rec.id, configId: config!.id, language: 'fr', fingerprint: pv.fingerprint, consent: true });
      await new Promise((r) => setTimeout(r, 100));
      await expect(app.call('recordings.remove', { recordingIds: [rec.id], what: 'transcripts' })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('est en cours') });
      expect((await sent).version).toBe(3);
    } finally {
      server.set({ mode: 'ok', delayMs: 0 });
    }
    await expect(app.call('recordings.remove', { recordingIds: [rec.id], what: 'transcripts' })).resolves.toMatchObject({ transcripts: 3 });
    expect(wordsLeft().join('')).not.toMatch(/\p{L}/u);
  });

  it('tout ou rien : un enregistrement inconnu dans la demande, rien ne part', async () => {
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    await expect(app.call('recordings.remove', { recordingIds: [rec.id, '00000000-0000-4000-8000-000000000000'], what: 'all' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await list())[0]).toMatchObject({ audioDeletedAt: null });
  });
});

describe('garder une copie du son', () => {
  it('même contenu que le son importé, extension du son, remplacement confirmé, trace au Journal', async () => {
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const out = join(root, 'copie');
    const r = await app.call('recordings.exportAudio', { recordingId: rec.id, targetPath: out });
    expect(r).toMatchObject({ path: `${out}.wav`, replaced: false });
    expect(readFileSync(r.path)).toEqual(readFileSync(audio));
    await expect(app.call('recordings.exportAudio', { recordingId: rec.id, targetPath: r.path })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('recordings.exportAudio', { recordingId: rec.id, targetPath: r.path, overwrite: true })).resolves.toMatchObject({ replaced: true });
    expect(db().get<{ n: number }>("SELECT COUNT(*) AS n FROM events WHERE action = 'audio_copied'")!.n).toBe(2);
    await app.call('recordings.remove', { recordingIds: [rec.id], what: 'audio' });
    await expect(app.call('recordings.exportAudio', { recordingId: rec.id, targetPath: join(root, 'autre.wav') })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(join(root, 'autre.wav'))).toBe(false);
  });
});
