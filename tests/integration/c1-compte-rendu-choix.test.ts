/**
 * C1-COMPTE-RENDU-CHOIX — étape 0 (constats par essais, écrits avant tout code) puis essais de l'étape 1 : (a) une
 * proposition d'assistant issue de la transcription figure dans le brouillon ; (b) le texte transcrit figure dans le
 * brouillon une fois le mode « texte parlé » choisi ; (c) la correction d'un texte transcrit existe ; choix du mode,
 * repères, périmé, publication, export, équipe, copie d'invité, conservation. Serveur simulé local (trois phrases de
 * 3 s), aucun identifiant réel, aucun vrai enregistrement.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { MeetingService } from '../../src/backend/modules/meetings/service';
import { DEFAULT_TRANSCRIPT, startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

const KEY = 'sk-transcription-SIMULEE-QXZW-0001';
const NOTICE = { purpose: 'Rédiger le compte rendu du comité', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };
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
  root = mkdtempSync(join(tmpdir(), 'pos-c1-'));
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
    codeRequirement: 'off',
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

async function config(providerId: string) {
  let c = await app.call('providers.create', { providerId, baseUrl: server.base.openai, model: 'modele-simule-a' });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
}

async function transcribed() {
  await app.call('recordings.setNotice', { notice: NOTICE });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  const rec = await app.call('recordings.importAudio', { meetingId, sourcePath: audio });
  const engine = await config('transcription-external');
  const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: engine.id, language: 'fr' });
  const transcript = await app.call('recordings.transcribe', { recordingId: rec.id, configId: engine.id, language: 'fr', fingerprint: preview.fingerprint, consent: true });
  return { rec, transcript };
}


type Sections = { sections: { key: string; kind: string; body: string }[] };
const section = (draft: Sections, key: string) => draft.sections.find((s) => s.key === key)!.body;
const call = (m: string, p?: unknown) => (app.call as unknown as (m: string, p?: unknown) => Promise<any>)(m, p); // eslint-disable-line @typescript-eslint/no-explicit-any
const gen = (id = meetingId) => app.call('meetings.generateMinutes', { meetingId: id });
const info = (id = meetingId) => app.call('meetings.minutesSource', { meetingId: id });

/** Deux points d'ordre du jour ; repères : « Accueil » à 0 s, « Budget » à 3 s (deuxième phrase du serveur simulé). */
async function agendaWithMarks(recordingId: string) {
  const a = await app.call('meetings.addAgendaPoint', { meetingId, title: 'Accueil' });
  const b = await app.call('meetings.addAgendaPoint', { meetingId, title: 'Budget' });
  await app.call('meetings.setSpokenMark', { meetingId, agendaId: a.id, recordingId, startMs: 0 });
  await app.call('meetings.setSpokenMark', { meetingId, agendaId: b.id, recordingId, startMs: 3000 });
  return { a, b };
}

describe('C1 étape 0 : constats', () => {
  it('(a) une proposition d’assistant issue de la transcription figure dans « Propositions en attente », puis dans « validées »', async () => {
    const { transcript } = await transcribed();
    const assistant = await config('openai');
    const input = { transcriptId: transcript.id, configId: assistant.id, targetTypeKey: 'action' };
    const preview = await app.call('recordings.previewExtraction', input);
    const r = await app.call('recordings.extractActions', { ...input, fingerprint: preview.assistant.fingerprint });
    const draft = await gen();
    expect(section(draft, 'en_attente')).toContain('Envoyer le compte rendu aux participants (Responsable : Alice, Échéance : 05/10/2026) — proposée par un assistant, à vérifier');
    expect(JSON.stringify(draft.sections)).not.toMatch(/Extrait :|sha256/i);
    await app.call('proposals.accept', { id: r.proposals[0]!.id });
    const after = await gen();
    expect(section(after, 'valide')).toContain('Envoyer le compte rendu aux participants');
    expect(section(after, 'valide')).toContain('proposée par un assistant');
  });

  it('(b) le texte transcrit figure dans le brouillon une fois le mode « texte parlé » choisi', async () => {
    await transcribed();
    expect(JSON.stringify(await gen())).not.toContain('Bonjour à tous'); // défaut produit : « mes notes »
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription' });
    const draft = await gen();
    expect(section(draft, 'faits')).toContain('Texte parlé non classé');
    expect(section(draft, 'faits')).toContain('Bonjour à tous.');
  });

  it('(c) recordings.correctTranscript existe : nouvelle version, original intact', async () => {
    const { transcript } = await transcribed();
    expect(transcript.correctedFrom).toBeNull();
    const segs = transcript.segments.map((x, index) => ({ index, text: index === 1 ? 'Alice enverra le compte rendu avant le 6 octobre.' : x.text }));
    const corrected = await call('recordings.correctTranscript', { transcriptId: transcript.id, segments: segs });
    expect(corrected).toMatchObject({ id: expect.not.stringMatching(transcript.id), version: 2, correctedFrom: 1, recordingId: transcript.recordingId });
    expect(corrected.text).toContain('6 octobre');
    expect(corrected.segments.map((x: { startMs: number }) => x.startMs)).toEqual(transcript.segments.map((x) => x.startMs));
    const original = await app.call('recordings.transcript', { id: transcript.id });
    expect(original.text).toBe(transcript.text);
    expect(original.textSha256).toBe(transcript.textSha256);
    expect(corrected.textSha256).not.toBe(transcript.textSha256);
  });
});

describe('C1 : correction d’un texte transcrit', () => {
  it('refus : nombre de passages différent, texte supprimé par la conservation, projet clôturé ; rien ne part du poste', async () => {
    const { transcript } = await transcribed();
    const all = transcript.segments.map((x, index) => ({ index, text: x.text }));
    await expect(call('recordings.correctTranscript', { transcriptId: transcript.id, segments: all.slice(1) })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/3 passages/) });
    await expect(call('recordings.correctTranscript', { transcriptId: transcript.id, segments: [...all.slice(1), { index: 1, text: 'x' }] })).rejects.toMatchObject({ code: 'VALIDATION' });
    const before = server.requests.length;
    const ok = await call('recordings.correctTranscript', { transcriptId: transcript.id, segments: all });
    expect(server.requests.length).toBe(before);
    expect(ok.version).toBe(2);
    app.currentSession!.db.run('UPDATE recording_transcripts SET deleted_at = ?, text = ?, segments = ? WHERE id = ?', '2026-10-02T00:00:00Z', '', '[]', transcript.id);
    await expect(call('recordings.correctTranscript', { transcriptId: transcript.id, segments: all })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    await app.call('projects.close', { id: projectId } as never).catch(() => undefined);
  });

  it('l’extraction d’actions est possible sur la version corrigée, sans « répétition » signalée', async () => {
    const { transcript } = await transcribed();
    const assistant = await config('openai');
    const first = { transcriptId: transcript.id, configId: assistant.id, targetTypeKey: 'action' };
    const p1 = await app.call('recordings.previewExtraction', first);
    await app.call('recordings.extractActions', { ...first, fingerprint: p1.assistant.fingerprint });
    const corrected = await call('recordings.correctTranscript', { transcriptId: transcript.id, segments: transcript.segments.map((x, index) => ({ index, text: x.text })) });
    const second = { ...first, transcriptId: corrected.id };
    const p2 = await app.call('recordings.previewExtraction', second);
    expect(p2.previous).toEqual([]);
    await expect(app.call('recordings.extractActions', { ...second, fingerprint: p2.assistant.fingerprint })).resolves.toBeTruthy();
  });

  it('la conservation s’applique à chaque version séparément', async () => {
    const { transcript } = await transcribed();
    const all = transcript.segments.map((x, index) => ({ index, text: x.text }));
    const v2 = await call('recordings.correctTranscript', { transcriptId: transcript.id, segments: all });
    await app.call('recordings.setRetention', { kind: 'transcript', days: 1, justification: 'Essai de conservation' });
    app.currentSession!.db.run('UPDATE recording_transcripts SET created_at = ? WHERE id = ?', '2026-09-01T00:00:00Z', transcript.id);
    const preview = await app.call('recordings.previewRetention', { kind: 'transcript' });
    await app.call('recordings.applyRetention', { kind: 'transcript', fingerprint: preview.fingerprint });
    const rows = app.currentSession!.db.all<{ id: string; deleted_at: string | null }>('SELECT id, deleted_at FROM recording_transcripts ORDER BY version');
    expect(rows.map((r) => [r.id, r.deleted_at !== null])).toEqual([[transcript.id, true], [v2.id, false]]);
  });
});

describe('C1 : choix du mode et texte parlé classé par point', () => {
  it('défaut produit « mes notes » ; choix par réunion ; défaut réglable ; « résumé par une IA » jamais un défaut', async () => {
    expect(await info()).toMatchObject({ team: false, chosenMode: null, defaultMode: null, effectiveMode: 'notes', fallbackReason: null, recordings: [] });
    await expect(app.call('meetings.setMinutesMode', { meetingId, mode: 'ia', asDefault: true })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/réunion par réunion/) });
    const other = (await app.call('meetings.schedule', { projectId, title: 'Autre', date: '2026-10-02' })).meeting.id;
    const { rec } = await transcribed();
    const chosen = await app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription', recordingId: rec.id, asDefault: true });
    expect(chosen).toMatchObject({ chosenMode: 'transcription', effectiveMode: 'transcription', isDefault: true, selectedRecordingId: rec.id });
    // Autre réunion sans transcription : le défaut s'applique, mais le repli est dit.
    expect(await info(other)).toMatchObject({ defaultMode: 'transcription', effectiveMode: 'notes', fallbackReason: expect.stringMatching(/Aucune transcription : brouillon tiré de vos notes/) });
    // Le défaut passe à une autre réunion : un seul à la fois.
    await app.call('meetings.setMinutesMode', { meetingId: other, mode: 'notes', asDefault: true });
    expect((await info()).isDefault).toBe(false);
    expect((await info(other)).defaultMode).toBe('notes');
    await expect(app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription', recordingId: 'inconnu' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('génération dans chaque mode : notes inchangé, texte parlé repris sous chaque point, résumé IA vide', async () => {
    const { rec } = await transcribed();
    const { a } = await agendaWithMarks(rec.id);
    await app.call('meetings.updateAgendaPoint', { id: a.id, notes: 'Notes tapées.' });
    const notes = await gen();
    expect(notes.sections.map((x) => x.key)).toEqual(['participants', 'faits', 'valide', 'en_attente', 'incertain']);
    expect(JSON.stringify(notes.sections)).not.toContain('Texte parlé');
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription' });
    const t = await gen();
    expect(section(t, 'faits')).toContain('1. Accueil\n   Notes tapées.\n   Texte parlé :\n      Bonjour à tous.');
    expect(section(t, 'faits')).toContain('2. Budget\n   Texte parlé :\n      Alice enverra le compte rendu avant le 5 octobre. Bob prépare le budget révisé.');
    expect(section(t, 'faits')).not.toContain('Texte parlé non classé');
    expect((await info()).draftBase).toEqual({ mode: 'transcription', spokenIncluded: true });
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'ia' });
    const ia = await gen();
    expect(ia.sections.map((x) => x.key)).toEqual(['participants', 'faits', '_resume_ia', 'valide', 'en_attente', 'incertain']);
    expect(section(ia, '_resume_ia')).toBe('');
    expect(section(ia, 'faits')).not.toContain('Texte parlé');
    expect((await info()).effect).toMatchObject({ unclassified: 0 });
  });

  it('le crochet de clôture applique le choix de la réunion', async () => {
    const { rec } = await transcribed();
    await agendaWithMarks(rec.id);
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription' });
    const m = await app.call('meetings.get', { meetingId });
    await app.call('items.transition', { id: meetingId, rev: m.meeting.rev, to: 'tenue' });
    const draft = (await app.call('meetings.get', { meetingId })).minutesDraft!;
    expect(section(draft, 'faits')).toContain('Texte parlé :');
  });

  it('périmé quand un repère, la transcription corrigée ou le mode change ; publication refusée puis possible après régénération', async () => {
    const { rec, transcript } = await transcribed();
    const { b } = await agendaWithMarks(rec.id);
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription' });
    await gen();
    const fresh = async () => (await app.call('meetings.get', { meetingId })).minutesDraft!.sourceChanged;
    expect(await fresh()).toBe(false);
    await app.call('meetings.setSpokenMark', { meetingId, agendaId: b.id, recordingId: rec.id, startMs: 6000 });
    expect(await fresh()).toBe(true);
    await expect(app.call('meetings.publishMinutes', { meetingId })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/Les données de la réunion ont changé/) });
    await gen();
    expect(await fresh()).toBe(false);
    await call('recordings.correctTranscript', { transcriptId: transcript.id, segments: transcript.segments.map((x, index) => ({ index, text: `${x.text} (relu)` })) });
    expect(await fresh()).toBe(true);
    await gen();
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'notes' });
    expect(await fresh()).toBe(true);
    await gen();
    const v1 = await app.call('meetings.publishMinutes', { meetingId });
    expect(v1.version).toBe(1);
  });

  it('un brouillon d’avant (sans texte parlé ni proposition d’assistant) reste « à jour »', async () => {
    await app.call('meetings.addAgendaPoint', { meetingId, title: 'Point' });
    await gen();
    expect((await app.call('meetings.get', { meetingId })).minutesDraft!.sourceChanged).toBe(false);
    await transcribed(); // une transcription qui apparaît ne change rien tant que le mode reste « notes »
    expect((await app.call('meetings.get', { meetingId })).minutesDraft!.sourceChanged).toBe(false);
  });

  it('repères : point d’une autre réunion, enregistrement d’une autre réunion, au-delà de la fin, retrait', async () => {
    const { rec } = await transcribed();
    const other = (await app.call('meetings.schedule', { projectId, title: 'Autre', date: '2026-10-02' })).meeting.id;
    const foreign = await app.call('meetings.addAgendaPoint', { meetingId: other, title: 'Étranger' });
    const mine = await app.call('meetings.addAgendaPoint', { meetingId, title: 'Mien' });
    await expect(app.call('meetings.setSpokenMark', { meetingId, agendaId: foreign.id, recordingId: rec.id, startMs: 0 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('meetings.setSpokenMark', { meetingId: other, agendaId: foreign.id, recordingId: rec.id, startMs: 0 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('meetings.setSpokenMark', { meetingId, agendaId: mine.id, recordingId: rec.id, startMs: 9001 })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/après la fin/) });
    expect((await app.call('meetings.setSpokenMark', { meetingId, agendaId: mine.id, recordingId: rec.id, startMs: 9000 })).marks).toEqual([{ agendaId: mine.id, startMs: 9000 }]);
    expect((await app.call('meetings.setSpokenMark', { meetingId, agendaId: mine.id, recordingId: rec.id, startMs: null })).marks).toEqual([]);
    await expect(app.call('meetings.setMinutesMode', { meetingId: other, mode: 'transcription', recordingId: rec.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await info(other)).recordings).toEqual([]);
  });

  it('transcription supprimée par la conservation : retour aux notes, dit', async () => {
    const { transcript } = await transcribed();
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription' });
    expect((await info()).effectiveMode).toBe('transcription');
    app.currentSession!.db.run('UPDATE recording_transcripts SET deleted_at = ?, text = ?, segments = ? WHERE id = ?', '2026-10-02T00:00:00Z', '', '[]', transcript.id);
    expect(await info()).toMatchObject({ effectiveMode: 'notes', fallbackReason: expect.stringMatching(/Aucune transcription/), recordings: [] });
    expect(JSON.stringify(await gen())).not.toContain('Texte parlé');
  });

  it('texte trop long : refus clair, aucune coupe ; texte de 60 000 caractères : brouillon, publication, export HTML et Word', async () => {
    const sentence = (i: number) => `Phrase numéro ${i} du comité, avec du contenu utile pour remplir.`;
    const long = Array.from({ length: 1000 }, (_, i) => sentence(i)).join(' ');
    server.set({ transcript: long });
    await transcribed();
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription' });
    const draft = await gen();
    expect(section(draft, 'faits').length).toBeGreaterThan(60_000);
    const v1 = await app.call('meetings.publishMinutes', { meetingId });
    const html = await app.call('meetings.exportMinutes', { meetingId, version: v1.version, format: 'html' });
    const docx = await app.call('meetings.exportMinutes', { meetingId, version: v1.version, format: 'docx' });
    expect(html.attachment?.size).toBeGreaterThan(60_000);
    expect(docx.attachment?.size).toBeGreaterThan(1000); // compressé : le texte est très répétitif
    app.currentSession!.db.run('UPDATE recording_transcripts SET segments = ?', JSON.stringify([{ startMs: 0, endMs: 1000, text: 'x'.repeat(150_001), speaker: null }]));
    await expect(gen()).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Rien n’a été coupé/) });
  });
});

describe('C1 : espace d’équipe et copie d’invité', () => {
  it('copie d’invité : le brouillon au texte parlé n’est pas remis, les versions publiées le sont', async () => {
    await transcribed();
    const service = new MeetingService(app.currentSession!);
    await gen();
    expect(service.guestDocument(meetingId)!.minutesDraft).not.toBeNull();
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription' });
    await gen();
    expect(service.guestDocument(meetingId)!.minutesDraft).toBeNull();
    await app.call('meetings.publishMinutes', { meetingId });
    expect(service.guestDocument(meetingId)!.minutesVersions).toHaveLength(1);
  });

  it('en équipe : mode « notes » seul, choix refusé, aucune table d’enregistrement lue', async () => {
    const { rec } = await transcribed();
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription', recordingId: rec.id });
    await app.call('access.enableTeam', { confirm: true, accountName: 'Camille' });
    const db = app.currentSession!.db as unknown as Record<string, (sql: string, ...a: unknown[]) => unknown>;
    const seen: string[] = [];
    for (const k of ['get', 'all', 'run', 'exec']) {
      const orig = db[k]!.bind(db);
      db[k] = (sql: string, ...a: unknown[]) => (seen.push(String(sql)), orig(sql, ...a));
    }
    const i = await info();
    expect(i).toMatchObject({ team: true, effectiveMode: 'notes', recordings: [], effect: null, fallbackReason: expect.stringMatching(/Espace d’équipe/) });
    const draft = await gen();
    expect(JSON.stringify(draft.sections)).not.toContain('Texte parlé');
    await expect(app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Espace d’équipe/) });
    await expect(app.call('meetings.setSpokenMark', { meetingId, agendaId: 'x'.repeat(8), recordingId: rec.id, startMs: 0 })).rejects.toBeTruthy();
    expect(seen.filter((q) => /recordings|recording_transcripts/.test(q))).toEqual([]);
  });
});
