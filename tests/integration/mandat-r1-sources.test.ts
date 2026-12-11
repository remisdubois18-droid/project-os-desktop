/**
 * Mandat D-288, tranche r1-sources — par les appels publics (BackendApp réel, serveur de transcription simulé local,
 * données fictives) :
 * - RD-1e : transcription fournie par un tiers importée avec sa provenance, sous l'accord d'enregistrement en vigueur,
 *   sans copie du fichier source ; reprise par le texte parlé du compte rendu ; aucun son (quatre chemins du son et
 *   partage du son refusés ; conservation « Audio » jamais candidate) ; correction et extraction inchangées ;
 * - RD-4f (collecte) : intervalles non recueillis mesurés (pause, panne du micro, capture interrompue) et relus ;
 * - RD-4d : son non gardé après une transcription réussie et enregistrée, jamais après un échec, une annulation ou un
 *   refus tardif ; refusé si le son est partagé ; projet clôturé ;
 * - espace d'équipe simulé : un compte sans droit d'écriture sur les enregistrements est refusé.
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { RecordingShareService } from '../../src/backend/modules/recordings/shares';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { PosError } from '../../src/core/contracts/errors';
import { DEFAULT_REPLY, DEFAULT_TRANSCRIPT, startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

const KEY = 'sk-transcription-SIMULEE-QXZW-0345';
const NOTICE = { purpose: 'Rédiger le compte rendu du comité', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };
const FIX = join(__dirname, '..', 'fixtures', 'mandat-r1-sources');
const NO_SOUND = 'Cette source est une transcription importée : elle n’a pas de son.';

let server: SimulatedAssistantServer;
let root: string;
let app: BackendApp;
let now: Date;
let wsDir: string;
let projectId: string;
let meetingId: string;
let vtt: string;
let audio: string;
/** Crochet appelé avant l'appel imbriqué `providers.transcribe` (refus tardif, annulation simulée). */
let beforeTranscribe: (() => Promise<void>) | null;
/** Crochet appelé après la réponse du moteur, avant que le module ne la conserve (refus tardif). */
let afterTranscribe: (() => Promise<void>) | null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (m: string, p?: unknown) => (app.call as unknown as (m: string, p?: unknown) => Promise<any>)(m, p);
const db = () => app.requireSession().db;
const audios = () => server.requests.filter((x) => x.path.endsWith('/audio/transcriptions')).length;

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY });
});
afterAll(() => server.close());

beforeEach(async () => {
  server.set({ mode: 'ok', key: KEY, transcript: DEFAULT_TRANSCRIPT, reply: DEFAULT_REPLY, echoKey: false, failAfterReplies: null });
  root = mkdtempSync(join(tmpdir(), 'pos-r1-sources-'));
  now = new Date('2026-12-08T09:00:00Z');
  app = new BackendApp({
    settingsDir: join(root, 'settings'),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(root, 'ws'),
    defaultUserName: 'Claire',
    clock: () => now,
    secrets: new MemorySecretStore(),
    codeRequirement: 'off',
  });
  beforeTranscribe = null;
  afterTranscribe = null;
  const orig = app.call.bind(app) as unknown as (m: string, p?: unknown) => Promise<unknown>;
  (app as unknown as { call: typeof orig }).call = async (m, p) => {
    if (m === 'providers.transcribe' && beforeTranscribe) await beforeTranscribe();
    const out = await orig(m, p);
    if (m === 'providers.transcribe' && afterTranscribe) await afterTranscribe();
    return out;
  };
  wsDir = join(root, 'ws', 'espace');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Partenariat', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'COPIL du partenaire', date: '2026-12-08' })).meeting.id;
  mkdirSync(join(root, 'sources'));
  vtt = join(root, 'sources', 'copil-partenaire.vtt');
  copyFileSync(join(FIX, 'copil-partenaire.vtt'), vtt);
  audio = join(root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
});
afterEach(() => {
  app.dispose();
  rmSync(root, { recursive: true, force: true });
});

async function granted(id = meetingId) {
  await app.call('recordings.setNotice', { notice: NOTICE });
  return app.call('recordings.recordConsent', { meetingId: id, decision: 'granted', participantsInformed: true });
}

const importVtt = (over: Record<string, unknown> = {}) =>
  call('recordings.importTranscript', { meetingId, sourcePath: vtt, platform: 'Teams', authorizedBy: 'Marie Martin (hôte)', authorizedOn: '2026-12-08', ...over });

async function engine() {
  let c = await app.call('providers.create', { providerId: 'transcription-external', baseUrl: server.base.openai, model: 'modele-simule-a' });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
}

const filesUnder = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir, { recursive: true }).map(String) : []);

describe('RD-1e — import d’une transcription fournie par un tiers', () => {
  it('sans accord, ou accord retiré : refus, rien n’est écrit', async () => {
    await expect(importVtt()).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Aucun accord d’enregistrement en vigueur/) });
    await granted();
    await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    await expect(importVtt()).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(db().all('SELECT id FROM recordings')).toEqual([]);
    expect(db().all('SELECT id FROM recording_transcripts')).toEqual([]);
  });

  it('import : une ligne sans son et une version 1 avec sa provenance ; aucune copie du fichier ; Journal', async () => {
    await granted();
    const rec = await importVtt();
    expect(rec).toMatchObject({
      source: 'transcript',
      provenance: { platform: 'Teams', authorizedBy: 'Marie Martin (hôte)', authorizedOn: '2026-12-08' },
      fileName: 'copil-partenaire.vtt',
      mimeType: 'text/vtt',
      audioDeletedAt: null,
    });
    expect(rec.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(rec.transcripts).toHaveLength(1);
    expect(rec.transcripts[0]).toMatchObject({ version: 1, providerLabel: 'Import (Teams)', model: 'vtt', destination: 'aucune (fichier importé)', correctedFrom: null });
    const row = db().get<{ file_path: string; source_kind: string; consent_id: string }>('SELECT file_path, source_kind, consent_id FROM recordings WHERE id = ?', rec.id)!;
    expect(row).toMatchObject({ file_path: '', source_kind: 'transcript' });
    const t = await app.call('recordings.transcript', { id: rec.transcripts[0]!.id });
    expect(t.segments[1]).toEqual({ startMs: 5000, endMs: 9000, text: 'Le budget révisé est prêt.', speaker: 'Paul Durand' });
    // Le même accord, aucun accord d'envoi créé.
    expect(db().get<{ send_consent_id: string }>('SELECT send_consent_id FROM recording_transcripts WHERE id = ?', t.id)!.send_consent_id).toBe(row.consent_id);
    expect(db().all("SELECT id FROM recording_consents WHERE kind = 'external_send'")).toEqual([]);
    // Aucune copie du fichier source dans l'espace.
    expect(filesUnder(join(wsDir, 'files', 'recordings')).filter((f) => f.endsWith('.vtt'))).toEqual([]);
    const ev = db().get<{ action: string; data: string }>("SELECT action, data FROM events WHERE entity_kind = 'recording' AND entity_id = ?", rec.id)!;
    expect(ev.action).toBe('imported');
    expect(JSON.parse(ev.data).summary).toBe('Transcription « copil-partenaire.vtt » importée (Teams, autorisée par Marie Martin (hôte))');
  });

  it('l’espace se rouvre et se sauvegarde avec une transcription importée (aucun fichier exigé pour une ligne sans son)', async () => {
    await granted();
    const rec = await importVtt();
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect((await app.call('recordings.list', { meetingId }))[0]).toMatchObject({ id: rec.id, source: 'transcript', audioDeletedAt: null, audioDeletedBy: null });
    const backup = join(root, 'sauvegarde.posbackup');
    await app.call('backup.create', { destination: backup, password: 'mot-de-passe-fictif-1234' });
    const seen = await app.call('backup.inspect', { path: backup, password: 'mot-de-passe-fictif-1234' });
    expect(seen).toBeTruthy();
  });

  it('provenance exigée ; fichier mal formé : refus qui nomme la ligne, rien d’ajouté', async () => {
    await granted();
    await expect(importVtt({ authorizedBy: '  ' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(importVtt({ platform: '' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(importVtt({ authorizedOn: '2026-13-45' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(importVtt({ sourcePath: join(FIX, 'mal-forme.vtt') })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Ligne 8 : horodatage illisible/) });
    expect(db().all('SELECT id FROM recordings')).toEqual([]);
  });

  it('le compte rendu « texte parlé » la propose et la reprend par point', async () => {
    await granted();
    const rec = await importVtt();
    const src = await app.call('meetings.minutesSource', { meetingId });
    expect(src.recordings).toEqual([expect.objectContaining({ recordingId: rec.id, fileName: 'copil-partenaire.vtt', segmentCount: 3, hasTimings: true })]);
    const a = await app.call('meetings.addAgendaPoint', { meetingId, title: 'Ouverture' });
    const b = await app.call('meetings.addAgendaPoint', { meetingId, title: 'Budget' });
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription', recordingId: rec.id });
    await app.call('meetings.setSpokenMark', { meetingId, agendaId: a.id, recordingId: rec.id, startMs: 0 });
    await app.call('meetings.setSpokenMark', { meetingId, agendaId: b.id, recordingId: rec.id, startMs: 5000 });
    const draft = await app.call('meetings.generateMinutes', { meetingId });
    const faits = draft.sections.find((s) => s.key === 'faits')!.body;
    expect(faits).toContain('1. Ouverture\n   Texte parlé :\n      Marie Martin : Bonjour à tous, nous ouvrons le COPIL du partenaire.');
    expect(faits).toContain('2. Budget\n   Texte parlé :\n      Paul Durand : Le budget révisé est prêt. Je l’enverrai avant vendredi.');
  });

  it('aucun son : refus sur les quatre chemins du son et sur le partage du son', async () => {
    await granted();
    const rec = await importVtt();
    const e = await engine();
    await expect(call('recordings.previewSend', { recordingId: rec.id, configId: e.id })).rejects.toMatchObject({ code: 'VALIDATION', message: NO_SOUND });
    await expect(call('recordings.transcribe', { recordingId: rec.id, configId: e.id, fingerprint: 'x', consent: true })).rejects.toMatchObject({ code: 'VALIDATION', message: NO_SOUND });
    await expect(call('recordings.audioData', { recordingId: rec.id })).rejects.toMatchObject({ code: 'VALIDATION', message: NO_SOUND });
    // Remise : un jeton non valable reçoit d'abord le refus commun (rien n'est appris de plus) ; aucun jeton ne peut exister ici.
    await expect(call('recordings.redeemSendConsent', { recordingId: rec.id, configId: e.id, consentToken: 'x'.repeat(32) })).rejects.toMatchObject({ code: 'VALIDATION', details: { cause: 'accord d’envoi non valable' } });
    expect(audios()).toBe(0);
    // Chemin public du partage (relance 1) : l'aperçu du partage du son le refuse avec la même phrase.
    await expect(call('recordingShares.preview', { recordingId: rec.id, kind: 'audio' })).rejects.toMatchObject({ code: 'VALIDATION', message: NO_SOUND });
    // Garde « sans son » de la remise atteinte avec un jeton valable (accord d'envoi écrit en base : l'API n'en émet jamais pour une telle source).
    const token = 'jeton-fictif-r1-sources-0123456789';
    const s = app.requireSession();
    db().run(
      `INSERT INTO recording_consents (id, meeting_id, project_id, kind, decision, participants_informed, recording_id, config_id, destination, data_sent, token_sha256, expires_at, at, by_name)
       VALUES ('envoi-fictif', ?, ?, 'external_send', 'granted', 0, ?, ?, 'essai', '[]', ?, ?, ?, 'Claire')`,
      meetingId, projectId, rec.id, e.id, createHash('sha256').update(`${s.actor.id}\u0000${token}`).digest('hex'), new Date(now.getTime() + 600_000).toISOString(), now.toISOString(),
    );
    await expect(call('recordings.redeemSendConsent', { recordingId: rec.id, configId: e.id, consentToken: token })).rejects.toMatchObject({ code: 'VALIDATION', message: NO_SOUND, details: { cause: 'source sans son' } });
    const shares = new RecordingShareService(app.requireSession(), call as never) as unknown as { audioEnvelopeOf(r: unknown): Promise<Uint8Array>; localRecording(id: string): unknown };
    await expect(shares.audioEnvelopeOf(shares.localRecording(rec.id))).rejects.toMatchObject({ message: NO_SOUND });
  });

  it('conservation : « Audio » jamais candidate (aucune purge en attente) ; « Transcriptions » effacée', async () => {
    await granted();
    const rec = await importVtt();
    now = new Date('2027-03-01T09:00:00Z');
    await app.call('recordings.setRetention', { kind: 'audio', days: 1, justification: 'Essai' });
    await app.call('recordings.setRetention', { kind: 'transcript', days: 1, justification: 'Essai' });
    const pa = await app.call('recordings.previewRetention', { kind: 'audio' });
    expect(pa.candidates).toEqual([]);
    await app.call('recordings.applyRetention', { kind: 'audio', fingerprint: pa.fingerprint });
    expect(db().all('SELECT recording_id FROM recording_audio_purges')).toEqual([]);
    const pt = await app.call('recordings.previewRetention', { kind: 'transcript' });
    expect(pt.candidates.map((c) => c.id)).toEqual([rec.transcripts[0]!.id]);
    await app.call('recordings.applyRetention', { kind: 'transcript', fingerprint: pt.fingerprint });
    const t = await app.call('recordings.transcript', { id: rec.transcripts[0]!.id });
    expect(t).toMatchObject({ text: '', segments: [] });
    expect(t.deletedAt).not.toBeNull();
  });

  it('correction et extraction marchent sur une transcription importée', async () => {
    await granted();
    const rec = await importVtt();
    const t = await app.call('recordings.transcript', { id: rec.transcripts[0]!.id });
    const corrected = await call('recordings.correctTranscript', { transcriptId: t.id, segments: t.segments.map((x, index) => ({ index, text: index === 2 ? 'Je l’enverrai jeudi.' : x.text })) });
    expect(corrected).toMatchObject({ version: 2, correctedFrom: 1 });
    expect(corrected.segments[2]).toMatchObject({ speaker: 'Paul Durand', text: 'Je l’enverrai jeudi.' });
    let c = await app.call('providers.create', { providerId: 'openai', baseUrl: server.base.openai, model: 'modele-simule-a' });
    c = await app.call('providers.setKey', { id: c.id, key: KEY });
    await app.call('providers.test', { id: c.id });
    c = await app.call('providers.get', { id: c.id });
    const assistant = await app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
    const input = { transcriptId: corrected.id, configId: assistant.id, targetTypeKey: 'action' };
    const pv = await app.call('recordings.previewExtraction', input);
    const r = await app.call('recordings.extractActions', { ...input, fingerprint: pv.assistant.fingerprint });
    expect(r.run.outcome).toBe('proposed');
  });
});

describe('RD-4f — propos non recueillis mesurés', () => {
  const webm = (n: number) => {
    const b = new Uint8Array(n).fill(1);
    b.set([0x1a, 0x45, 0xdf, 0xa3], 0);
    return b;
  };

  it('pause puis reprise, panne du micro : intervalles relus sur la capture et l’enregistrement', async () => {
    await granted();
    now = new Date('2026-12-08T09:00:00Z');
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(500) });
    now = new Date('2026-12-08T09:12:00Z');
    await app.call('recordings.pauseCapture', { captureId: c.id });
    now = new Date('2026-12-08T09:19:00Z');
    await app.call('recordings.resumeCapture', { captureId: c.id });
    now = new Date('2026-12-08T09:30:00Z');
    await call('recordings.pauseCapture', { captureId: c.id, cause: 'device' });
    const live = (await app.call('recordings.captures', { meetingId }))[0]!;
    expect(live.gaps).toEqual([
      { kind: 'pause', from: '2026-12-08T09:12:00.000Z', to: '2026-12-08T09:19:00.000Z', atMs: 720_000 },
      { kind: 'panne', from: '2026-12-08T09:30:00.000Z', to: null, atMs: 1_380_000 },
    ]);
    now = new Date('2026-12-08T09:31:00Z');
    const rec = await app.call('recordings.stopCapture', { captureId: c.id });
    expect(rec.gaps).toEqual([live.gaps![0], { ...live.gaps![1], to: '2026-12-08T09:31:00.000Z' }]);
    expect((await app.call('recordings.meeting', { meetingId })).recordings[0]!.gaps).toEqual(rec.gaps);
  });

  it('interruption (fermeture puis réouverture de l’espace) : pause ouverte gardée, interruption ajoutée ; capture active : sans heure', async () => {
    await granted();
    const other = (await app.call('meetings.schedule', { projectId, title: 'Revue', date: '2026-12-08' })).meeting.id;
    await granted(other);
    const p = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: p.id, seq: 0, chunk: webm(500) });
    now = new Date('2026-12-08T09:12:00Z');
    await app.call('recordings.pauseCapture', { captureId: p.id });
    const a = await app.call('recordings.startCapture', { meetingId: other, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: a.id, seq: 0, chunk: webm(500) });
    await app.call('workspace.close');
    // Heure de la dernière écriture du fichier partiel (mesurée par le système de fichiers) : 09:20.
    const dir = join(wsDir, 'files', 'recordings', other);
    const partial = join(dir, readdirSync(dir).find((f) => f.startsWith(a.id) && f.endsWith('.project-os-partial'))!);
    utimesSync(partial, new Date('2026-12-08T09:20:00Z'), new Date('2026-12-08T09:20:00Z'));
    await app.call('workspace.open', { directory: wsDir });
    const paused = (await app.call('recordings.captures', { meetingId }))[0]!;
    expect(paused.status).toBe('interrupted');
    expect(paused.gaps).toEqual([
      { kind: 'pause', from: '2026-12-08T09:12:00.000Z', to: null, atMs: 720_000 },
      { kind: 'interruption', from: '2026-12-08T09:12:00.000Z', to: null, atMs: 720_000 },
    ]);
    const active = (await app.call('recordings.captures', { meetingId: other }))[0]!;
    expect(active.gaps).toEqual([{ kind: 'interruption', from: '2026-12-08T09:20:00.000Z', to: null, atMs: 480_000 }]);
    // Une ouverture suivante n'ajoute rien (la capture est déjà interrompue).
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect((await app.call('recordings.captures', { meetingId }))[0]!.gaps).toEqual(paused.gaps);
    // La partie conservée garde ses intervalles.
    const kept = await app.call('recordings.recoverCapture', { captureId: p.id, keep: true });
    const rec = (await app.call('recordings.meeting', { meetingId })).recordings.find((r) => r.id === kept.recordingId)!;
    expect(rec.gaps).toEqual(paused.gaps);
  });

  it('fichier partiel absent : interruption sans heure, avec la durée déjà comptée', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(500) });
    now = new Date('2026-12-08T09:05:00Z');
    await app.call('recordings.pauseCapture', { captureId: c.id });
    now = new Date('2026-12-08T09:06:00Z');
    await app.call('recordings.resumeCapture', { captureId: c.id });
    await app.call('workspace.close');
    const dir = join(wsDir, 'files', 'recordings', meetingId);
    for (const f of readdirSync(dir)) rmSync(join(dir, f), { force: true });
    await app.call('workspace.open', { directory: wsDir });
    expect((await app.call('recordings.captures', { meetingId }))[0]!.gaps).toEqual([
      { kind: 'pause', from: '2026-12-08T09:05:00.000Z', to: '2026-12-08T09:06:00.000Z', atMs: 300_000 },
      { kind: 'interruption', from: null, to: null, atMs: 300_000 },
    ]);
  });

  it('capture ancienne sans relevé (NULL) : rien n’est dit', async () => {
    await granted();
    const c = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: c.id, seq: 0, chunk: webm(500) });
    db().run('UPDATE recording_captures SET gaps = NULL WHERE id = ?', c.id);
    await app.call('recordings.pauseCapture', { captureId: c.id });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect((await app.call('recordings.captures', { meetingId }))[0]!.gaps).toBeNull();
  });
});

describe('RD-4d — son non gardé après la transcription', () => {
  async function imported() {
    await granted();
    const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    const e = await engine();
    const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id, language: 'fr' });
    return { rec, e, pv, send: { recordingId: rec.id, configId: e.id, language: 'fr', fingerprint: pv.fingerprint, consent: true } };
  }
  const audioFile = (rec: { id: string }) => join(wsDir, db().get<{ file_path: string }>('SELECT file_path FROM recordings WHERE id = ?', rec.id)!.file_path);

  it('supprimé après un succès : le texte reste ; badge « après la transcription » ; Journal', async () => {
    const { rec, send } = await imported();
    expect(existsSync(audioFile(rec))).toBe(true);
    const t = await call('recordings.transcribe', { ...send, dropAudio: true });
    expect(t.text).toContain('Bonjour à tous.');
    expect(existsSync(audioFile(rec))).toBe(false);
    const after = (await app.call('recordings.list', { meetingId }))[0]!;
    expect(after).toMatchObject({ audioDeletedBy: 'after_transcription', audioPurgePending: false });
    expect(after.audioDeletedAt).not.toBeNull();
    expect((await app.call('recordings.transcript', { id: t.id })).text).toBe(t.text);
    const purge = db().get<{ run_id: string | null; completed_at: string | null }>('SELECT run_id, completed_at FROM recording_audio_purges WHERE recording_id = ?', rec.id)!;
    expect(purge.run_id).toBeNull();
    expect(purge.completed_at).not.toBeNull();
    const ev = db().get<{ data: string }>("SELECT data FROM events WHERE entity_kind = 'recording' AND action = 'audio_dropped' AND entity_id = ?", rec.id)!;
    expect(JSON.parse(ev.data).summary).toBe('Son supprimé après la transcription (choix de la personne)');
    // Une suppression par la conservation reste dite « conservation » ; l'audio déjà supprimé n'est plus candidat.
    const second = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
    now = new Date('2027-03-01T09:00:00Z');
    await app.call('recordings.setRetention', { kind: 'audio', days: 1, justification: 'Essai' });
    const pa = await app.call('recordings.previewRetention', { kind: 'audio' });
    expect(pa.candidates.map((c) => c.id)).toEqual([second.id]);
    await app.call('recordings.applyRetention', { kind: 'audio', fingerprint: pa.fingerprint });
    const list = await app.call('recordings.list', { meetingId });
    expect(list.map((r) => [r.id, r.audioDeletedBy])).toEqual([[rec.id, 'after_transcription'], [second.id, 'retention']]);
  });

  it('gardé après un échec du moteur, une annulation, un refus tardif', async () => {
    const { rec, send, e } = await imported();
    server.set({ mode: 'server-error' });
    await expect(call('recordings.transcribe', { ...send, dropAudio: true })).rejects.toBeTruthy();
    expect(existsSync(audioFile(rec))).toBe(true);
    server.set({ mode: 'ok' });
    beforeTranscribe = async () => {
      throw new PosError('CANCELLED', 'Annulée (essai).');
    };
    await expect(call('recordings.transcribe', { ...send, dropAudio: true })).rejects.toMatchObject({ code: 'CANCELLED' });
    expect(existsSync(audioFile(rec))).toBe(true);
    beforeTranscribe = null;
    afterTranscribe = async () => {
      afterTranscribe = null;
      await app.call('recordings.recordConsent', { meetingId, decision: 'withdrawn', participantsInformed: true });
    };
    const pv = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id, language: 'fr' });
    await expect(call('recordings.transcribe', { ...send, fingerprint: pv.fingerprint, dropAudio: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(existsSync(audioFile(rec))).toBe(true);
    expect((await app.call('recordings.list', { meetingId }))[0]!.audioDeletedAt).toBeNull();
    expect(db().all('SELECT recording_id FROM recording_audio_purges')).toEqual([]);
  });

  it('texte vide (aucun propos reconnu) : le son est gardé, le Journal le dit (relance 1, B1)', async () => {
    const { rec, send } = await imported();
    server.set({ transcript: '' });
    const t = await call('recordings.transcribe', { ...send, dropAudio: true });
    expect(t.text.trim()).toBe('');
    expect(existsSync(audioFile(rec))).toBe(true);
    expect((await app.call('recordings.list', { meetingId }))[0]!).toMatchObject({ audioDeletedAt: null, audioDeletedBy: null });
    expect(db().all('SELECT recording_id FROM recording_audio_purges')).toEqual([]);
    const ev = db().get<{ data: string }>("SELECT data FROM events WHERE entity_kind = 'recording' AND action = 'audio_kept' AND entity_id = ?", rec.id)!;
    expect(JSON.parse(ev.data).summary).toBe('Son gardé : aucun propos reconnu');
  });

  it('partage du son publié pendant la transcription : le son est gardé, et le Journal le dit', async () => {
    const { rec, send } = await imported();
    afterTranscribe = async () => {
      afterTranscribe = null;
      db().run(
        `INSERT INTO recording_shares (id, project_id, kind, author_account_id, sha256, size, state, state_at, state_by_account_id, recording_id, version, covering_scope, authorization_ref, created_at)
         VALUES ('partage-2', ?, 'audio', 'compte', ?, 10, 'active', ?, 'compte', ?, 1, 'project', 'auto', ?)`,
        projectId, rec.sha256, now.toISOString(), rec.id, now.toISOString(),
      );
    };
    const t = await call('recordings.transcribe', { ...send, dropAudio: true });
    expect(t.text).toContain('Bonjour à tous.');
    expect(existsSync(audioFile(rec))).toBe(true);
    expect((await app.call('recordings.list', { meetingId }))[0]!.audioDeletedAt).toBeNull();
    expect(db().get("SELECT 1 AS x FROM events WHERE entity_kind = 'recording' AND action = 'audio_kept' AND entity_id = ?", rec.id)).toBeTruthy();
  });

  it('refusé avant l’envoi si le son de l’enregistrement est partagé', async () => {
    const { rec, send } = await imported();
    db().run(
      `INSERT INTO recording_shares (id, project_id, kind, author_account_id, sha256, size, state, state_at, state_by_account_id, recording_id, version, covering_scope, authorization_ref, created_at)
       VALUES ('partage-1', ?, 'audio', 'compte', ?, 10, 'active', ?, 'compte', ?, 1, 'project', 'auto', ?)`,
      projectId,
      rec.sha256,
      now.toISOString(),
      rec.id,
      now.toISOString(),
    );
    const before = audios();
    await expect(call('recordings.transcribe', { ...send, dropAudio: true })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/partagé/) });
    expect(audios()).toBe(before);
    expect(existsSync(audioFile(rec))).toBe(true);
    // Sans la case, la transcription reste possible.
    await expect(call('recordings.transcribe', send)).resolves.toBeTruthy();
  });

  it('projet clôturé : refus (code et message exacts), rien n’est envoyé', async () => {
    const { rec, send } = await imported();
    const p = await app.call('projects.get', { id: projectId });
    await app.call('projects.close', { id: projectId, rev: p.project.rev, kind: 'approved', comment: 'Fin de l’essai' });
    // Refus de référence : le même contrôle (`assertProjectWritable`) sur une autre écriture du module.
    const CLOSED = await app.call('recordings.importAudio', { meetingId, sourcePath: audio }).then(() => { throw new Error('accepté à tort'); }, (e: PosError) => ({ code: e.code, message: e.message }));
    expect(CLOSED.code).toBe('FORBIDDEN');
    expect(CLOSED.message).toBe('Ce projet est clôturé ou archivé : il est consultable mais plus modifiable.');
    const before = audios();
    const closed = await call('recordings.transcribe', { ...send, dropAudio: true }).catch((e: PosError) => e);
    const closedImport = await importVtt().catch((e: PosError) => e);
    process.stdout.write(`[r1] refus projet clôturé : ${closed.code} « ${closed.message} »\n`);
    for (const e of [closed, closedImport]) expect(e).toMatchObject({ code: CLOSED.code, message: CLOSED.message });
    expect(audios()).toBe(before);
    expect(existsSync(audioFile(rec))).toBe(true);
  });
});

describe('Espace d’équipe simulé', () => {
  it('un compte sans droit d’écriture sur les enregistrements ne peut pas importer une transcription', async () => {
    await granted();
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const reader = await app.call('access.createAccount', { name: 'Paul Durand' });
    const READS: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } };
    const role = await app.call('access.createRole', { name: 'Lecture seule', permissions: [READS] });
    await app.call('access.assign', { accountId: reader.id, roleId: role.id, scope: { kind: 'project', projectId } });
    await app.call('access.selectAccount', { accountId: reader.id });
    await expect(importVtt()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(db().all('SELECT id FROM recordings')).toEqual([]);
    await app.call('access.selectAccount', { accountId: owner.id });
    await expect(importVtt()).resolves.toMatchObject({ source: 'transcript' });
  });
});
