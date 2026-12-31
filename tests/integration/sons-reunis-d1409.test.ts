/** D-1409 par l'API réelle : même fichier importé deux fois, sous-titres abîmés, plusieurs enregistrements réunis dans un compte rendu. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { keptContentsOf } from '../../src/backend/workspace/kept-contents';
import { testEnv, type TestEnv } from '../helpers/backend';

const NOTICE = { purpose: 'Rédiger le compte rendu', controller: 'Direction de projet', recipients: 'Participants', contact: 'projet@exemple.invalid', other: '' };
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let meetingId: string;

const meet = async (title: string) => {
  const { meeting } = await app.call('meetings.schedule', { projectId, title, date: '2026-12-10' });
  await app.call('recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
  return meeting.id;
};
const put = (name: string, text: string | Buffer) => {
  const path = join(env.root, name);
  writeFileSync(path, text);
  return path;
};
const vtt = (...cues: [string, string][]) => `WEBVTT\n\n${cues.map(([at, text]) => `00:00:${at}.000 --> 00:00:${at}.900\n${text}`).join('\n\n')}\n`;
const bring = (path: string, id = meetingId) => app.call('recordings.importTranscript', { meetingId: id, sourcePath: path, platform: 'Teams', authorizedBy: 'Hôte' });
const mode = (joined?: string[], over: Record<string, unknown> = {}) => app.call('meetings.setMinutesMode', { meetingId, mode: 'transcription', ...(joined ? { joined } : {}), ...over });
const body = async () => {
  const draft = (await app.call('meetings.get', { meetingId })).minutesDraft;
  const made = await app.call('meetings.generateMinutes', { meetingId, ...(draft ? { expectedRev: draft.rev } : {}) });
  return made.sections.map((s) => s.body).join('\n');
};

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Sons' });
  projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  await app.call('recordings.setNotice', { notice: NOTICE });
  meetingId = await meet('Comité');
});
afterEach(() => env.cleanup());

describe('même fichier deux fois', () => {
  it('le même son est refusé dans la même réunion, accepté dans une autre, et de nouveau après sa suppression', async () => {
    const son = put('comite.wav', Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
    const copie = put('copie.wav', Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(4096, 7)]));
    const first = await app.call('recordings.importAudio', { meetingId, sourcePath: son });
    await expect(app.call('recordings.importAudio', { meetingId, sourcePath: copie })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/déjà dans cette réunion : « comite\.wav »/) });
    expect((await app.call('recordings.meeting', { meetingId })).recordings).toHaveLength(1);
    // Le refus n'emporte pas le contenu déjà gardé, le même.
    expect(keptContentsOf(app.currentSession!.db)!.holds(first.sha256)).toBe(true);
    await app.call('recordings.importAudio', { meetingId: await meet('Atelier'), sourcePath: son });
    app.currentSession!.db.run('UPDATE recordings SET audio_deleted_at = ? WHERE id = ?', '2026-12-11T00:00:00Z', first.id);
    await app.call('recordings.importAudio', { meetingId, sourcePath: son });
  });

  it('la même transcription aussi', async () => {
    const path = put('a.vtt', vtt(['01', 'Bonjour.']));
    await bring(path);
    await expect(bring(path)).rejects.toMatchObject({ code: 'CONFLICT' });
    await bring(put('b.vtt', vtt(['01', 'Bonjour à tous.'])));
  });
});

describe('sous-titres abîmés', () => {
  it('le passage illisible est écarté, dit à la personne et écrit dans l’historique', async () => {
    const done = await bring(put('abime.vtt', `${vtt(['01', 'Bonjour.'], ['05', 'Au revoir.'])}\n00:00:0x.000 --> 00:00:09.000\nPerdu.\n`));
    expect(done.importRemark).toBe('1 passage abîmé, écarté (ligne 9 du fichier).');
    const text = await app.call('recordings.transcript', { id: done.transcripts[0]!.id });
    expect(text.segments.map((s) => s.text)).toEqual(['Bonjour.', 'Au revoir.']);
    const lines = await app.call('history.list', { projectId, limit: 50 } as never);
    expect(JSON.stringify(lines)).toContain('1 passage abîmé, écarté');
    expect(await bring(put('sain.vtt', vtt(['01', 'Tout va bien.'])))).not.toHaveProperty('importRemark');
  });
});

describe('enregistrements réunis', () => {
  it('les textes se suivent dans l’ordre choisi, chacun avec ses repères ; un seul sans cela, comme avant', async () => {
    const matin = await bring(put('matin.vtt', vtt(['01', 'On commence.'], ['05', 'Le budget est tenu.'])));
    const suite = await bring(put('suite.vtt', vtt(['02', 'Encore un mot du budget.'], ['06', 'Prochaine date lundi.'])));
    const budget = await app.call('meetings.addAgendaPoint', { meetingId, title: 'Budget' });
    const dates = await app.call('meetings.addAgendaPoint', { meetingId, title: 'Dates' });
    const mark = (agendaId: string, recordingId: string, startMs: number) => app.call('meetings.setSpokenMark', { meetingId, agendaId, recordingId, startMs });
    await mark(budget.id, matin.id, 5000);
    await mark(dates.id, suite.id, 6000);

    expect(await mode()).not.toHaveProperty('joinedRecordingIds');
    const alone = await body();
    expect(alone).toContain('Prochaine date lundi.');
    expect(alone).not.toContain('Le budget est tenu.');

    const joined = await mode([matin.id, suite.id]);
    expect(joined).toMatchObject({ joinedRecordingIds: [matin.id, suite.id], selectedRecordingId: suite.id });
    expect((await app.call('meetings.get', { meetingId })).minutesDraft).toMatchObject({ sourceChanged: true });
    const both = await body();
    // Le début de la suite, sans repère, continue le point en cours.
    expect(both).toMatch(/Budget[\s\S]*Le budget est tenu\.\s+Encore un mot du budget\.[\s\S]*Dates[\s\S]*Prochaine date lundi\./);
    expect(both).toMatch(/non classé[\s\S]*On commence\./);
    expect(joined.effect!.perPoint.map((p) => p.agendaId)).toEqual([budget.id, dates.id]);

    // Regarder l'autre enregistrement ne change pas ce qui est réuni.
    expect(await mode(undefined, { recordingId: matin.id })).toMatchObject({ joinedRecordingIds: [matin.id, suite.id], selectedRecordingId: matin.id });
    expect((await app.call('meetings.get', { meetingId })).minutesDraft).toMatchObject({ sourceChanged: false });

    await mode([suite.id, matin.id]);
    // Dans l'autre ordre, le début du matin continue le dernier point de la suite.
    expect(await body()).toMatch(/Dates[\s\S]*Prochaine date lundi\.\s+On commence\./);
    expect(await mode([])).not.toHaveProperty('joinedRecordingIds');
    expect(await body()).not.toContain('Prochaine date lundi.');
  });

  it('refuse un enregistrement d’une autre réunion ; un texte supprimé quitte la liste', async () => {
    const a = await bring(put('a.vtt', vtt(['01', 'Un.'])));
    const b = await bring(put('b.vtt', vtt(['01', 'Deux.'])));
    const other = await bring(put('c.vtt', vtt(['01', 'Trois.'])), await meet('Atelier'));
    await expect(mode([a.id, other.id])).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('meetings.minutesSource', { meetingId })).not.toHaveProperty('joinedRecordingIds');
    await mode([a.id, b.id]);
    app.currentSession!.db.run('UPDATE recording_transcripts SET deleted_at = ? WHERE recording_id = ?', '2026-12-11T00:00:00Z', a.id);
    expect(await app.call('meetings.minutesSource', { meetingId })).toMatchObject({ selectedRecordingId: b.id });
    expect(await app.call('meetings.minutesSource', { meetingId })).not.toHaveProperty('joinedRecordingIds');
  });

  it('un seul texte reste sur deux réunis : c’est lui qui sert, jamais un troisième ; choisir l’autre reste possible', async () => {
    const [a, b, c] = [await bring(put('a.vtt', vtt(['01', 'Un.']))), await bring(put('b.vtt', vtt(['01', 'Deux.']))), await bring(put('c.vtt', vtt(['01', 'Trois.'])))];
    await mode([a.id, b.id], { recordingId: b.id });
    app.currentSession!.db.run('UPDATE recording_transcripts SET deleted_at = ? WHERE recording_id = ?', '2026-12-11T00:00:00Z', b.id);
    expect(await app.call('meetings.minutesSource', { meetingId })).toMatchObject({ selectedRecordingId: a.id });
    expect(await body()).not.toContain('Trois.');
    expect(await mode(undefined, { recordingId: c.id })).toMatchObject({ selectedRecordingId: c.id });
    expect(await body()).toContain('Trois.');
  });
});
