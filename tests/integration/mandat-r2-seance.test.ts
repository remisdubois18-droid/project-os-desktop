/**
 * Mandat D-288, tranche r2-seance — par les appels publics (BackendApp réel, serveur de transcription simulé local,
 * données fictives) :
 * - RD-2c : journal de séance écrit par `meetings.logSession` (heure du service ; nom et empreinte de la pièce relus par le
 *   service), relu après réouverture ; repères de séance calculés (pause retirée, point courant au début de la capture à
 *   0:00, rien au-delà de la fin du texte) ; manuel prioritaire ; repère retiré jamais reproposé ; aucun repère pour une
 *   transcription importée ;
 * - compte rendu : intervenants et « Propos non recueillis » au bon point ; brouillon sans intervalle non déclaré périmé ;
 *   correction gardée à la régénération ;
 * - refus : compte en lecture seule (espace d'équipe simulé), projet clôturé ; fichier du projet construit sans refus.
 */
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { gapSentence, localClock } from '../../src/core/recordings/collection-gaps';
import { startSimulatedAssistantServer, type SimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { SESSION_LOG_MAX_ENTRIES } from '../../src/core/meetings/session-log';
import { call as kitCall, relayKit, type RelayKit } from './f3-montage';

const KEY = 'sk-transcription-SIMULEE-QXZW-0353';
const NOTICE = { purpose: 'Rédiger le compte rendu du comité', controller: 'Direction de projet', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };
const FIX = join(__dirname, '..', 'fixtures', 'mandat-r1-sources');

let server: SimulatedAssistantServer;
let root: string;
let app: BackendApp;
let now: Date;
let wsDir: string;
let projectId: string;
let meetingId: string;
let pdf: string;
let vtt: string;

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
  root = mkdtempSync(join(tmpdir(), 'pos-r2-seance-'));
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
  wsDir = join(root, 'ws', 'espace');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Partenariat', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'COPIL du partenaire', date: '2026-12-08' })).meeting.id;
  mkdirSync(join(root, 'sources'));
  pdf = join(root, 'sources', 'COPIL-v2.pdf');
  writeFileSync(pdf, '%PDF-1.4\n% pièce fictive\n');
  vtt = join(root, 'sources', 'copil-partenaire.vtt');
  copyFileSync(join(FIX, 'copil-partenaire.vtt'), vtt);
});
afterEach(() => {
  app.dispose();
  rmSync(root, { recursive: true, force: true });
});

async function granted() {
  await app.call('recordings.setNotice', { notice: NOTICE });
  await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
}

async function points() {
  const out = [];
  for (const title of ['Accueil', 'Budget', 'Divers', 'Clôture']) out.push(await app.call('meetings.addAgendaPoint', { meetingId, title }));
  return out as { id: string }[];
}

async function engine() {
  let c = await app.call('providers.create', { providerId: 'transcription-external', baseUrl: server.base.openai, model: 'modele-simule-a' });
  c = await app.call('providers.setKey', { id: c.id, key: KEY });
  expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
  c = await app.call('providers.get', { id: c.id });
  return app.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
}

/**
 * La séance de Claire : point « Accueil » ouvert avant la capture, démarrage à 09:00:00, projection de COPIL-v2.pdf,
 * « Budget » à 09:00:03, pause de 09:00:04 à 09:05:00, « Divers » à 09:05:02 (6 s d'enregistrement), retour à
 * « Accueil », « Clôture » à 09:05:06 (10 s : au-delà des 9 s du texte), arrêt et conservation, transcription.
 * Texte simulé : trois phrases de 3 s.
 */
async function seance() {
  await granted();
  const [a, b, c, d] = await points();
  const att = await app.call('meetings.addAttachment', { meetingId, sourcePath: pdf });
  at('08:59:00');
  await call('meetings.logSession', { meetingId, kind: 'point', agendaId: a!.id });
  at('09:00:00');
  const cap = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
  await app.call('recordings.appendCapture', { captureId: cap.id, seq: 0, chunk: webm(500) });
  at('09:00:01');
  await call('meetings.logSession', { meetingId, kind: 'slide', attachmentId: att.id, slide: 1 });
  at('09:00:03');
  await call('meetings.logSession', { meetingId, kind: 'point', agendaId: b!.id });
  at('09:00:04');
  await app.call('recordings.pauseCapture', { captureId: cap.id });
  at('09:05:00');
  await app.call('recordings.resumeCapture', { captureId: cap.id });
  at('09:05:02');
  await call('meetings.logSession', { meetingId, kind: 'point', agendaId: c!.id });
  at('09:05:03');
  await call('meetings.logSession', { meetingId, kind: 'slide', attachmentId: att.id, slide: 2 });
  at('09:05:04');
  await call('meetings.logSession', { meetingId, kind: 'point', agendaId: a!.id });
  at('09:05:06');
  await call('meetings.logSession', { meetingId, kind: 'point', agendaId: d!.id });
  await call('meetings.logSession', { meetingId, kind: 'slides_closed' });
  at('09:05:07');
  const rec = await app.call('recordings.stopCapture', { captureId: cap.id });
  const e = await engine();
  const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id, language: 'fr' });
  await app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, language: 'fr', fingerprint: preview.fingerprint, consent: true });
  return { a: a!, b: b!, c: c!, d: d!, att, rec };
}

describe('RD-2c — journal de séance', () => {
  it('écrit avec l’heure du service, le nom et l’empreinte relus de la pièce ; relu après réouverture ; entrée répétée non récrite', async () => {
    const { a, att } = await seance();
    const src = await app.call('meetings.minutesSource', { meetingId });
    const entries = src.session!.entries;
    expect(entries).toHaveLength(8);
    expect(entries[0]).toEqual({ at: '2026-12-08T08:59:00.000Z', kind: 'point', agendaId: a.id, attachmentId: null, fileName: null, sha256: null, slide: null });
    expect(entries[1]).toEqual({ at: '2026-12-08T09:00:01.000Z', kind: 'slide', agendaId: null, attachmentId: att.id, fileName: 'COPIL-v2.pdf', sha256: att.sha256, slide: 1 });
    expect(entries[7]).toMatchObject({ kind: 'slides_closed', attachmentId: null, slide: null });
    // Entrée identique à la précédente : rien d'écrit.
    expect(await call('meetings.logSession', { meetingId, kind: 'slides_closed' })).toEqual({ written: false });
    // Ni note, ni titre, ni image : seules les colonnes techniques et le nom de la pièce.
    const cols = (db().all<{ name: string }>("SELECT name FROM pragma_table_info('meeting_session_log')")).map((c) => c.name).sort();
    expect(cols).toEqual(['agenda_id', 'at', 'attachment_id', 'file_name', 'kind', 'meeting_id', 'seq', 'sha256', 'slide']);
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    expect((await app.call('meetings.minutesSource', { meetingId })).session!.entries).toEqual(entries);
    // Aucune trace au Journal ni dans les opérations : méthode propre au poste, non captée.
    expect(db().all("SELECT id FROM events WHERE action LIKE 'meetings.logSession%' OR action LIKE '%session_log%'")).toEqual([]);
  });

  it('pièce d’une autre réunion, point inconnu, nature incomplète : refus, rien d’écrit', async () => {
    await granted();
    const [a] = await points();
    const other = (await app.call('meetings.schedule', { projectId, title: 'Revue', date: '2026-12-08' })).meeting.id;
    const foreign = await app.call('meetings.addAttachment', { meetingId: other, sourcePath: pdf });
    const foreignPoint = await app.call('meetings.addAgendaPoint', { meetingId: other, title: 'Ailleurs' });
    await expect(call('meetings.logSession', { meetingId, kind: 'slide', attachmentId: foreign.id, slide: 1 })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(call('meetings.logSession', { meetingId, kind: 'point', agendaId: foreignPoint.id })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(call('meetings.logSession', { meetingId, kind: 'point' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(call('meetings.logSession', { meetingId, kind: 'slide' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(call('meetings.logSession', { meetingId, kind: 'point', agendaId: a!.id, fileName: 'x.pdf' })).rejects.toBeTruthy();
    expect(db().all('SELECT seq FROM meeting_session_log')).toEqual([]);
  });

  it('repères calculés : pause retirée, point courant au début à 0:00, retour au point ignoré, rien au-delà du texte', async () => {
    const { a, b, c, rec } = await seance();
    const src = await app.call('meetings.minutesSource', { meetingId });
    expect(src.selectedRecordingId).toBe(rec.id);
    expect(src.marks).toEqual([
      { agendaId: a.id, startMs: 0, origin: 'session' },
      { agendaId: b.id, startMs: 3000, origin: 'session' },
      { agendaId: c.id, startMs: 6000, origin: 'session' },
    ]);
    expect(src.session!.capture).toEqual({ startedAt: '2026-12-08T09:00:00.000Z', gaps: [{ kind: 'pause', from: '2026-12-08T09:00:04.000Z', to: '2026-12-08T09:05:00.000Z', atMs: 4000 }] });
    expect(src.session!.refused).toEqual([]);
  });

  it('repère manuel prioritaire ; repère retiré jamais reproposé, même après réouverture', async () => {
    const { a, b, c, d, rec } = await seance();
    let src = await app.call('meetings.setSpokenMark', { meetingId, agendaId: b.id, recordingId: rec.id, startMs: 2000 });
    expect(src.marks).toContainEqual({ agendaId: b.id, startMs: 2000 });
    expect(src.marks.filter((m) => m.agendaId === b.id)).toHaveLength(1);
    src = await app.call('meetings.setSpokenMark', { meetingId, agendaId: c.id, recordingId: rec.id, startMs: null });
    expect(src.marks.map((m) => m.agendaId)).toEqual([a.id, b.id]);
    expect(src.session!.refused).toEqual([c.id]);
    // Un manuel posé sur « Clôture » puis retiré : le point reste sans repère.
    await app.call('meetings.setSpokenMark', { meetingId, agendaId: d.id, recordingId: rec.id, startMs: 8000 });
    src = await app.call('meetings.setSpokenMark', { meetingId, agendaId: d.id, recordingId: rec.id, startMs: null });
    expect(src.marks.map((m) => m.agendaId)).toEqual([a.id, b.id]);
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: wsDir });
    src = await app.call('meetings.minutesSource', { meetingId });
    expect(src.marks.map((m) => m.agendaId)).toEqual([a.id, b.id]);
    expect([...src.session!.refused].sort()).toEqual([c.id, d.id].sort());
    // Un repère manuel posé ensuite sur un point refusé est gardé (le choix de la personne prime).
    src = await app.call('meetings.setSpokenMark', { meetingId, agendaId: c.id, recordingId: rec.id, startMs: 7000 });
    expect(src.marks).toContainEqual({ agendaId: c.id, startMs: 7000 });
  });

  it('transcription importée : aucun repère de séance (capture nulle) ; brouillon déjà généré jamais déclaré périmé par le journal', async () => {
    await granted();
    const [a, b] = await points();
    const rec = await call('recordings.importTranscript', { meetingId, sourcePath: vtt, platform: 'Teams', authorizedBy: 'Marie Martin (hôte)', authorizedOn: '2026-12-08' });
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription', recordingId: rec.id });
    await app.call('meetings.setSpokenMark', { meetingId, agendaId: a!.id, recordingId: rec.id, startMs: 0 });
    await app.call('meetings.generateMinutes', { meetingId });
    await call('meetings.logSession', { meetingId, kind: 'point', agendaId: b!.id });
    const src = await app.call('meetings.minutesSource', { meetingId });
    expect(src.marks).toEqual([{ agendaId: a!.id, startMs: 0 }]);
    expect(src.session).toMatchObject({ capture: null, refused: [] });
    expect((await app.call('meetings.get', { meetingId })).minutesDraft!.sourceChanged).toBe(false);
  });
});

describe('Compte rendu — intervenants et propos non recueillis', () => {
  it('VTT : « Nom : » au changement d’intervenant, au point repéré', async () => {
    await granted();
    const [a, b] = await points();
    const rec = await call('recordings.importTranscript', { meetingId, sourcePath: vtt, platform: 'Teams', authorizedBy: 'Marie Martin (hôte)', authorizedOn: '2026-12-08' });
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription', recordingId: rec.id });
    await app.call('meetings.setSpokenMark', { meetingId, agendaId: a!.id, recordingId: rec.id, startMs: 0 });
    await app.call('meetings.setSpokenMark', { meetingId, agendaId: b!.id, recordingId: rec.id, startMs: 5000 });
    const faits = (await app.call('meetings.generateMinutes', { meetingId })).sections.find((s) => s.key === 'faits')!.body;
    expect(faits).toContain('1. Accueil\n   Texte parlé :\n      Marie Martin : Bonjour à tous, nous ouvrons le COPIL du partenaire.');
    expect(faits).toContain('2. Budget\n   Texte parlé :\n      Paul Durand : Le budget révisé est prêt. Je l’enverrai avant vendredi.');
    expect(faits).not.toMatch(/inconnu/i);
  });

  it('capture avec pause : phrase de la règle unique sous le point concerné ; « Mes notes » sans phrase', async () => {
    const { rec } = await seance();
    const draftNotes = await app.call('meetings.generateMinutes', { meetingId });
    expect(JSON.stringify(draftNotes.sections)).not.toMatch(/Propos non recueillis/);
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription', recordingId: rec.id });
    const sentence = gapSentence({ kind: 'pause', from: '2026-12-08T09:00:04.000Z', to: '2026-12-08T09:05:00.000Z', atMs: 4000 }, localClock);
    expect(sentence).toBe(`Propos non recueillis de ${localClock('2026-12-08T09:00:04.000Z')} à ${localClock('2026-12-08T09:05:00.000Z')} (pause)`);
    const draft = await app.call('meetings.generateMinutes', { meetingId });
    const faits = draft.sections.find((s) => s.key === 'faits')!.body;
    expect(faits).toContain(`2. Budget\n   Texte parlé :\n      Alice enverra le compte rendu avant le 5 octobre.\n      \n      ${sentence}`);
    expect(faits).toContain('3. Divers\n   Texte parlé :\n      Bob prépare le budget révisé.');
    expect(faits).toContain('1. Accueil\n   Texte parlé :\n      Bonjour à tous.');
    expect((await app.call('meetings.get', { meetingId })).minutesDraft!.sourceChanged).toBe(false);
  });

  it('correction gardée quand le texte parlé change de forme à la régénération (hors texte parlé, dans « Faits » comme ailleurs)', async () => {
    const { b, c, rec } = await seance();
    await app.call('meetings.updateAgendaPoint', { id: c.id, notes: 'Notes de Claire sur les divers.' });
    await app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription', recordingId: rec.id });
    const draft = await app.call('meetings.generateMinutes', { meetingId });
    const faits = draft.sections.find((s) => s.key === 'faits')!.body;
    expect(faits).toContain('Notes de Claire sur les divers.');
    const saved = await app.call('meetings.saveMinutesDraft', {
      meetingId,
      rev: draft.rev,
      sections: [
        { key: 'participants', body: 'Marie Martin (présente), Paul Durand (excusé)' },
        { key: 'faits', body: faits.replace('Notes de Claire sur les divers.', 'Notes de Claire sur les divers, relues.') },
      ],
    });
    // Le repère de « Budget » est retiré : le texte parlé change de forme (son texte et la phrase de la pause passent à « Accueil »).
    await app.call('meetings.setSpokenMark', { meetingId, agendaId: b.id, recordingId: rec.id, startMs: null });
    expect((await app.call('meetings.get', { meetingId })).minutesDraft!.sourceChanged).toBe(true);
    const again = await app.call('meetings.generateMinutes', { meetingId, expectedRev: saved.rev });
    const after = again.sections.find((s) => s.key === 'faits')!.body;
    expect(again.sections.find((s) => s.key === 'participants')!.body).toBe('Marie Martin (présente), Paul Durand (excusé)');
    expect(after).toContain('Notes de Claire sur les divers, relues.');
    expect(after).not.toContain('2. Budget\n   Texte parlé');
    expect(after).toMatch(/1\. Accueil\n   Texte parlé :\n[^]*Propos non recueillis de \d\d:\d\d à \d\d:\d\d \(pause\)[^]*\n3\. Divers/);
  });
});

describe('Refus et fichier du projet', () => {
  it('projet clôturé : refus avec le message commun', async () => {
    await granted();
    const [a] = await points();
    const p = await app.call('projects.get', { id: projectId });
    await app.call('projects.close', { id: projectId, rev: p.project.rev, kind: 'approved', comment: 'Fin de l’essai' });
    await expect(call('meetings.logSession', { meetingId, kind: 'point', agendaId: a!.id })).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Ce projet est clôturé ou archivé : il est consultable mais plus modifiable.' });
    expect(db().all('SELECT seq FROM meeting_session_log')).toEqual([]);
  });

  it('espace d’équipe simulé : un compte en lecture seule est refusé ; le propriétaire n’écrit rien, sans refus', async () => {
    const [a] = await points();
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const reader = await app.call('access.createAccount', { name: 'Paul Durand' });
    const READS: AccessPermission = { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } };
    const role = await app.call('access.createRole', { name: 'Lecture seule', permissions: [READS] });
    await app.call('access.assign', { accountId: reader.id, roleId: role.id, scope: { kind: 'project', projectId } });
    await app.call('access.selectAccount', { accountId: reader.id });
    await expect(call('meetings.logSession', { meetingId, kind: 'point', agendaId: a!.id })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(db().all('SELECT seq FROM meeting_session_log')).toEqual([]);
    await app.call('access.selectAccount', { accountId: owner.id });
    await expect(call('meetings.logSession', { meetingId, kind: 'point', agendaId: a!.id })).resolves.toEqual({ written: false });
    expect(db().all('SELECT seq FROM meeting_session_log')).toEqual([]);
    // En équipe, rien des enregistrements n'est lu : pas de partie « séance ».
    expect((await app.call('meetings.minutesSource', { meetingId })).session).toBeUndefined();
  });

  it('le fichier du projet se construit avec un journal et des repères retirés (tables propres au poste déclarées)', async () => {
    const { c, rec } = await seance();
    await app.call('meetings.setSpokenMark', { meetingId, agendaId: c.id, recordingId: rec.id, startMs: null });
    await call('projectfile.createSigner', {});
    const built = await call('projectfile.build', { projectId, filePath: join(root, 'partenariat.posprojet'), plain: true });
    expect(built).toBeTruthy();
  });
});

describe('Relance 1', () => {
  it('D1 : Tenue ouverte à 8:00 sur un point, retour à 14:00 sur le même point, enregistrement : le point a son repère à 0:00', async () => {
    await granted();
    const [a, b] = await points();
    at('08:00:00');
    await call('meetings.logSession', { meetingId, kind: 'point', agendaId: a!.id });
    at('11:00:00');
    expect(await call('meetings.logSession', { meetingId, kind: 'point', agendaId: a!.id })).toEqual({ written: false });
    at('14:00:00');
    expect(await call('meetings.logSession', { meetingId, kind: 'point', agendaId: a!.id })).toEqual({ written: true });
    at('14:00:05');
    const cap = await app.call('recordings.startCapture', { meetingId, mimeType: 'audio/webm' });
    await app.call('recordings.appendCapture', { captureId: cap.id, seq: 0, chunk: webm(500) });
    at('14:00:08');
    await call('meetings.logSession', { meetingId, kind: 'point', agendaId: b!.id });
    at('14:00:15');
    const rec = await app.call('recordings.stopCapture', { captureId: cap.id });
    const e = await engine();
    const preview = await app.call('recordings.previewSend', { recordingId: rec.id, configId: e.id, language: 'fr' });
    await app.call('recordings.transcribe', { recordingId: rec.id, configId: e.id, language: 'fr', fingerprint: preview.fingerprint, consent: true });
    const src = await app.call('meetings.minutesSource', { meetingId });
    expect(src.marks).toEqual([
      { agendaId: a!.id, startMs: 0, origin: 'session' },
      { agendaId: b!.id, startMs: 3000, origin: 'session' },
    ]);
    // D5 : seules les entrées utiles à la capture sont rendues (celle de 8:00 n'y est plus).
    expect(src.session!.entries.map((x) => x.at)).toEqual(['2026-12-08T14:00:00.000Z', '2026-12-08T14:00:08.000Z']);
  });

  it('D5 : borne — les entrées les plus récentes restent', async () => {
    await granted();
    const [a, b] = await points();
    const ins = db();
    for (let i = 0; i < SESSION_LOG_MAX_ENTRIES; i++) {
      ins.run("INSERT INTO meeting_session_log (meeting_id, at, kind, agenda_id) VALUES (?, ?, 'point', ?)", meetingId, new Date(Date.parse('2026-12-01T00:00:00Z') + i * 1000).toISOString(), i % 2 ? a!.id : b!.id);
    }
    at('09:00:00');
    expect(await call('meetings.logSession', { meetingId, kind: 'point', agendaId: a!.id })).toEqual({ written: true });
    const rows = ins.all<{ at: string }>('SELECT at FROM meeting_session_log WHERE meeting_id = ? ORDER BY seq', meetingId);
    expect(rows).toHaveLength(SESSION_LOG_MAX_ENTRIES);
    expect(rows[0]!.at).toBe('2026-12-01T00:00:01.000Z');
    expect(rows[rows.length - 1]!.at).toBe('2026-12-08T09:00:00.000Z');
  });

  describe('D2 : projet prêté ou donné', () => {
    let kit: RelayKit;
    afterEach(() => kit?.env.cleanup());
    it('aucune demande de confirmation pour le journal ; une écriture partagée la demande toujours', async () => {
      kit = await relayKit();
      const app2 = kit.paul.app;
      const mId = kit.seed.items.meeting;
      const detail = await kitCall(app2, 'meetings.get', { meetingId: mId });
      const pointId = detail.agenda[0].id as string;
      await kitCall(app2, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
      // Écriture partagée de référence : la garde du prêt demande la confirmation.
      const ref = await kitCall(app2, 'meetings.updateNotes', { meetingId: mId, generalNotes: 'x' }).then(() => null, (err: { details?: { reason?: string } }) => err);
      expect(ref?.details?.reason).toBe('lent_confirmation_required');
      // Le journal : écrit sans aucune demande.
      expect(await kitCall(app2, 'meetings.logSession', { meetingId: mId, kind: 'point', agendaId: pointId })).toEqual({ written: true });
    });
  });

  it('D2 : réunion annulée refusée ; projet clôturé refusé', async () => {
    const [a] = await points();
    const other = (await app.call('meetings.schedule', { projectId, title: 'Revue annulée', date: '2026-12-08' })).meeting;
    const pt = await app.call('meetings.addAgendaPoint', { meetingId: other.id, title: 'Ordre du jour' });
    await app.call('items.transition', { id: other.id, rev: other.rev, to: 'annulee' });
    await expect(call('meetings.logSession', { meetingId: other.id, kind: 'point', agendaId: pt.id })).rejects.toMatchObject({ code: 'IMMUTABLE' });
    const p = await app.call('projects.get', { id: projectId });
    await app.call('projects.close', { id: projectId, rev: p.project.rev, kind: 'approved', comment: 'Fin de l’essai' });
    await expect(call('meetings.logSession', { meetingId, kind: 'point', agendaId: a!.id })).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'Ce projet est clôturé ou archivé : il est consultable mais plus modifiable.' });
  });
});

