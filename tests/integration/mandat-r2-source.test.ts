/**
 * Mandat D-288, tranche r2-source — par les appels publics (BackendApp réel, serveur de transcription simulé local, données
 * fictives) :
 * - RD-3c : les lectures existantes (`meetings.get`, `recordings.captures`, `meetings.minutesSource` avec `session`,
 *   `recordings.transcript`) suffisent à la source d'une proposition : instant (pause retirée), proposition faite dans une
 *   pause (instant inconnu), passage autour de l'instant, pièce et diapositive (version gardée avec la proposition ; journal) ;
 * - RD-3a (D-300) : la clôture d'une réunion enregistrée ne lance rien (aucune transcription, aucun envoi, choix inchangé) ;
 *   les écritures de la chaîne d'un clic (choix « Le texte parlé », régénération avec la révision lue) gardent la correction ;
 * - projet clôturé : lectures permises, écritures de la chaîne refusées.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { passageAround, pieceAt, pieceAtMs, proposalInstant } from '../../src/core/meetings/proposal-source';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';

const KEY = 'sk-transcription-SIMULEE-QXZW-0357';
const NOTICE = { purpose: 'Rédiger le compte rendu du comité', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };

let server: SimulatedAssistantServer;
let root: string;
let app: BackendApp;
let now: Date;
let projectId: string;
let meetingId: string;
let pdf: string;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (m: string, p?: unknown) => (app.call as unknown as (m: string, p?: unknown) => Promise<any>)(m, p);
const db = () => app.requireSession().db;
const at = (hhmmss: string) => {
  now = new Date(`2026-12-08T${hhmmss}.000Z`);
};
const webm = (n: number) => {
  const b = new Uint8Array(n).fill(1);
  b.set([0x1a, 0x45, 0xdf, 0xa3], 0);
  return b;
};

beforeAll(async () => {
  server = await startSimulatedAssistantServer({ key: KEY });
});
afterAll(() => server.close());

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'pos-r2-source-'));
  now = new Date('2026-12-08T08:50:00Z');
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
  await app.call('workspace.create', { directory: join(root, 'ws', 'espace'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Partenariat', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'COPIL du partenaire', date: '2026-12-08' })).meeting.id;
  mkdirSync(join(root, 'sources'));
  pdf = join(root, 'sources', 'COPIL-v2.pdf');
  writeFileSync(pdf, '%PDF-1.4\n% pièce fictive\n');
});
afterEach(() => {
  app.dispose();
  rmSync(root, { recursive: true, force: true });
});

async function engine() {
  let c = await app.call('providers.create', { providerId: 'transcription-external', baseUrl: server.base.openai, model: 'modele-simule-a' });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
}

/**
 * Séance de Claire : capture à 09:00:00, COPIL-v2.pdf diapositive 1 à 09:00:01, diapositive 2 à 09:00:03, proposition à 09:00:04
 * pendant la projection (version gardée : diapositive 2), pause de 09:00:06 à 09:05:00, proposition à 09:02:00 (dans la pause),
 * arrêt et conservation à 09:05:03. Rien n'est transcrit ici.
 */
async function seance() {
  await app.call('recordings.setNotice', { notice: NOTICE });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  const budget = await app.call('meetings.addAgendaPoint', { meetingId, title: 'Budget' });
  const att = await app.call('meetings.addAttachment', { meetingId, sourcePath: pdf });
  at('09:00:00');
  const cap = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
  await app.call('recordings.appendCapture', { captureId: cap.id, seq: 0, chunk: webm(500) });
  at('09:00:01');
  await call('meetings.logSession', { meetingId, kind: 'point', agendaId: budget.id });
  await call('meetings.logSession', { meetingId, kind: 'slide', attachmentId: att.id, slide: 1 });
  at('09:00:03');
  await call('meetings.logSession', { meetingId, kind: 'slide', attachmentId: att.id, slide: 2 });
  at('09:00:04');
  const during = await app.call('meetings.createProposal', { meetingId, agendaId: budget.id, targetTypeKey: 'action', title: 'Réviser le budget', presented: { attachmentId: att.id, slide: 2 } });
  at('09:00:06');
  await app.call('recordings.pauseCapture', { captureId: cap.id });
  at('09:02:00');
  const paused = await app.call('meetings.createProposal', { meetingId, agendaId: budget.id, targetTypeKey: 'action', title: 'Relancer le fournisseur' });
  at('09:05:00');
  await app.call('recordings.resumeCapture', { captureId: cap.id });
  at('09:05:03');
  const rec = await app.call('recordings.stopCapture', { captureId: cap.id });
  return { budget, att, rec, during, paused };
}

async function transcribe(recordingId: string) {
  const e = await engine();
  const preview = await app.call('recordings.previewSend', { recordingId, configId: e.id, language: 'fr' });
  return app.call('recordings.transcribe', { recordingId, configId: e.id, language: 'fr', fingerprint: preview.fingerprint, consent: true });
}

describe('RD-3c — source d’une proposition par les lectures existantes', () => {
  it('instant (pause retirée), passage, pièce et diapositive ; proposition dans une pause : instant inconnu', async () => {
    const { att, rec, during, paused } = await seance();
    await transcribe(rec.id);
    const detail = await app.call('meetings.get', { meetingId });
    const caps = await app.call('recordings.captures', { meetingId });
    const src = await app.call('meetings.minutesSource', { meetingId });
    const windows = caps.map((c) => ({ recordingId: c.recordingId, startedAt: c.startedAt, endedAt: c.endedAt, gaps: c.gaps ?? null }));
    const mpDuring = detail.proposals.find((p) => p.proposal.id === during.proposal.id)!;
    const mpPaused = detail.proposals.find((p) => p.proposal.id === paused.proposal.id)!;

    const instant = proposalInstant(mpDuring.proposal.createdAt, windows);
    expect(instant).toEqual({ kind: 'at', recordingId: rec.id, ms: 4000 });
    expect(proposalInstant(mpPaused.proposal.createdAt, windows)).toMatchObject({ kind: 'in_gap', recordingId: rec.id, gap: { kind: 'pause', from: '2026-12-08T09:00:06.000Z', to: '2026-12-08T09:05:00.000Z' } });

    // Version gardée avec la proposition (B-4) ; sans elle, le journal de séance dit la même pièce et la même diapositive.
    expect(pieceAt(mpDuring.presented, [], mpDuring.proposal.createdAt)).toEqual({ attachmentId: att.id, fileName: 'COPIL-v2.pdf', sha256: att.sha256, slide: 2 });
    expect(pieceAt(null, src.session!.entries, mpDuring.proposal.createdAt)).toEqual({ attachmentId: att.id, fileName: 'COPIL-v2.pdf', sha256: att.sha256, slide: 2 });
    expect(pieceAtMs(src.session!.entries, src.session!.capture!, 1500)?.slide).toBe(1);

    // Passage : la version retenue du texte, passages autour de 0:00:04.
    expect(src.selectedRecordingId).toBe(rec.id);
    const transcript = await app.call('recordings.transcript', { id: src.recordings[0]!.transcriptId });
    const range = passageAround(transcript.segments, 4000)!;
    expect(range.first).toBe(0);
    expect(transcript.segments[range.first]!.startMs).toBeLessThanOrEqual(4000);
    expect(range.endMs).toBeGreaterThanOrEqual(4000);
  });
});

describe('RD-3a (D-300) — rien ne part sans le clic', () => {
  it('clôture d’une réunion enregistrée : aucune transcription, aucun envoi, choix inchangé ; brouillon tiré des notes', async () => {
    const { rec } = await seance();
    await engine();
    const before = await app.call('meetings.minutesSource', { meetingId });
    const m = await app.call('meetings.get', { meetingId });
    at('09:10:00');
    await app.call('items.transition', { id: meetingId, rev: m.meeting.rev, to: 'tenue' });
    const after = await app.call('meetings.get', { meetingId });
    expect(after.category).toBe('done');
    expect(after.minutesDraft).not.toBeNull();
    expect(db().all('SELECT id FROM recording_transcripts')).toEqual([]);
    expect((await app.call('recordings.list', { meetingId })).find((r) => r.id === rec.id)!.transcripts).toEqual([]);
    const src = await app.call('meetings.minutesSource', { meetingId });
    expect(src.chosenMode).toBe(before.chosenMode);
    expect(src.chosenMode).toBeNull();
    expect(src.draftBase).toEqual({ mode: 'notes', spokenIncluded: false });
    expect(await app.call('recordings.transcriptionProgress', { recordingId: rec.id })).toBeNull();
  });

  it('écritures du clic, après la transcription : choix « Le texte parlé » pour la réunion, régénération avec la révision lue, correction gardée', async () => {
    const { rec } = await seance();
    const m = await app.call('meetings.get', { meetingId });
    at('09:10:00');
    await app.call('items.transition', { id: meetingId, rev: m.meeting.rev, to: 'tenue' });
    let draft = (await app.call('meetings.get', { meetingId })).minutesDraft!;
    draft = await app.call('meetings.saveMinutesDraft', { meetingId, rev: draft.rev, sections: [{ key: 'participants', body: 'Claire, Marie Martin (corrigé à la main)' }] });
    await transcribe(rec.id);
    // La chaîne d'un clic : choix pour cette réunion seulement (jamais le choix par défaut), puis régénération.
    const chosen = await app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription', recordingId: rec.id });
    expect(chosen.isDefault).toBe(false);
    expect(chosen.defaultMode).toBeNull();
    const rev = (await app.call('meetings.get', { meetingId })).minutesDraft!.rev;
    const regenerated = await app.call('meetings.generateMinutes', { meetingId, expectedRev: rev });
    expect(regenerated.sections.find((s) => s.key === 'participants')!.body).toBe('Claire, Marie Martin (corrigé à la main)');
    expect(JSON.stringify(regenerated.sections)).toContain('Texte parlé');
    expect((await app.call('meetings.minutesSource', { meetingId })).draftBase).toEqual({ mode: 'transcription', spokenIncluded: true });
  });
});

describe('projet clôturé', () => {
  it('lectures permises (la source reste lisible) ; écritures de la chaîne refusées avec le message commun', async () => {
    const { rec, during } = await seance();
    await transcribe(rec.id);
    const m = await app.call('meetings.get', { meetingId });
    await app.call('items.transition', { id: meetingId, rev: m.meeting.rev, to: 'tenue' });
    const p = await app.call('projects.get', { id: projectId });
    await app.call('projects.close', { id: projectId, rev: p.project.rev, kind: 'approved', comment: 'Fin de l’essai' });
    const detail = await app.call('meetings.get', { meetingId });
    expect(detail.editable.content).toBe(false);
    const caps = await app.call('recordings.captures', { meetingId });
    const windows = caps.map((c) => ({ recordingId: c.recordingId, startedAt: c.startedAt, endedAt: c.endedAt, gaps: c.gaps ?? null }));
    expect(proposalInstant(detail.proposals.find((x) => x.proposal.id === during.proposal.id)!.proposal.createdAt, windows)).toMatchObject({ kind: 'at', ms: 4000 });
    const closed = { code: 'FORBIDDEN', message: 'Ce projet est clôturé ou archivé : il est consultable mais plus modifiable.' };
    await expect(app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription', recordingId: rec.id })).rejects.toMatchObject(closed);
    await expect(app.call('meetings.generateMinutes', { meetingId })).rejects.toMatchObject(closed);
  });
});
