/**
 * Relecture du module Réunions, constat 14 : le compte rendu exporté dit en tête le projet, le jour et les heures de la réunion, avant la
 * version et son jour de publication. Même tête pour le Word, la page web, la pièce jointe d'un courriel et le dossier du projet.
 * Par l'API réelle, fichiers relus.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { minutesPiece } from '../../src/backend/modules/connectors/minutes-piece';
import { ZipReader } from '../../src/backend/util/zip';
import { folderSourcesOf } from '../../src/backend/workspace/project-folders';
import type { MeetingHours } from '../../src/core/contracts/api/meetings';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let out: string;
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const HEAD = 'Projet « Refonte », réunion du 17/12/2026, 14 h 00 – 15 h 30 — version 1, publiée le 24/12/2026 par ';

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
  out = join(env.root, 'sortie');
  mkdirSync(out);
});
afterEach(() => {
  vi.useRealTimers();
  return env.cleanup();
});

/** Réunion du 17/12, compte rendu publié le 24/12. */
async function published(hours: MeetingHours | null = { start: '14:00', end: '15:30', timeZone: zone }) {
  const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  const { meeting } = await app.call('meetings.schedule', { projectId, title: 'Point d’équipe', date: '2026-12-17', ...(hours ? { hours } : {}) });
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 24, 10, 0, 0) });
  await app.call('meetings.generateMinutes', { meetingId: meeting.id });
  const version = await app.call('meetings.publishMinutes', { meetingId: meeting.id });
  return { projectId, meetingId: meeting.id, minutesId: version.id };
}
const wordText = (docx: Buffer) => {
  const zip = ZipReader.fromBytes(docx);
  const xml = zip.read(zip.entries.find((e) => e.name === 'word/document.xml')!).toString('utf8');
  return xml.replace(/^<\?xml.*\n/, '').replace(/<\/w:p>/g, '\n').split(/<[^>]+>/).join('');
};
let files = 0;
async function exported(meetingId: string, format: 'docx' | 'html'): Promise<Buffer> {
  const targetPath = join(out, `cr-${++files}.${format}`);
  await app.call('meetings.exportMinutes', { meetingId, version: 1, format, targetPath });
  return readFileSync(targetPath);
}

describe('tête du compte rendu exporté', () => {
  it('Word et page web : projet, jour et heures de la réunion avant la version', async () => {
    const { meetingId } = await published();
    const lines = wordText(await exported(meetingId, 'docx')).split('\n');
    expect(lines[0]).toBe('Compte rendu — R-1 — Point d’équipe');
    expect(lines[1]!.startsWith(HEAD), lines[1]).toBe(true);
    expect((await exported(meetingId, 'html')).toString('utf8')).toContain(HEAD);
  });

  it('pièce jointe d’un courriel et dossier du projet : le même fichier que l’export', async () => {
    const { meetingId, minutesId } = await published();
    const docx = await exported(meetingId, 'docx');
    const ports = { meeting: (id: string) => app.call('meetings.get', { meetingId: id }), exportMinutes: (p: Parameters<Parameters<typeof minutesPiece>[0]['exportMinutes']>[0]) => app.call('meetings.exportMinutes', p) };
    expect((await minutesPiece(ports, meetingId, { version: 1, format: 'docx' })).content.equals(docx)).toBe(true);
    expect((await minutesPiece(ports, meetingId, { version: 1, format: 'html' })).content.toString('utf8')).toContain(HEAD);
    expect(folderSourcesOf(app.currentSession!.db).minutesContent!(minutesId).equals(docx)).toBe(true);
  });

  it('sans heures : le jour seul ; heures d’un autre fuseau : il est nommé', async () => {
    const day = await published(null);
    expect(wordText(await exported(day.meetingId, 'docx'))).toContain('Projet « Refonte », réunion du 17/12/2026 — version 1,');
    vi.useRealTimers();
    const far = zone === 'America/Montreal' ? 'Asia/Tokyo' : 'America/Montreal';
    const other = await published({ start: '09:00', end: '10:00', timeZone: far });
    expect(wordText(await exported(other.meetingId, 'docx'))).toContain(`réunion du 17/12/2026, 09 h 00 – 10 h 00 (fuseau ${far}) — version 1,`);
  });
});
