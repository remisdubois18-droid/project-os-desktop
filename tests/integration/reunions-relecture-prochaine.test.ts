/** Relecture des réunions par l'API réelle : même prochaine réunion partout (reunions-4), réunion précédente et série (reunions-11). */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fakePrinter, type FakePrinter } from '../helpers/print';

const DAY = '2031-02-10';
const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const plan = async (title: string, start: string | null, end = '23:59', date = DAY) =>
  (await app.call('meetings.schedule', { projectId, title, date, ...(start ? { hours: { start, end, timeZone } } : {}) })).meeting;
const postponed = async (meetingId: string, title: string) => {
  const p = await app.call('meetings.addAgendaPoint', { meetingId, title });
  await app.call('meetings.updateAgendaPoint', { id: p.id, outcome: 'postponed' });
};
const preparation = (meetingId: string) => app.call('meetings.preparation', { meetingId });
const exportDashboard = async (today: string) => {
  await app.call('documents.exportDashboard', { projectId, today, sections: [], format: 'pdf', targetPath: join(env.root, `${printer.calls.length}.pdf`) } as never);
  const html = printer.calls.at(-1)!.html;
  return html.slice(html.indexOf('<h2>Prochaine réunion')).split('</table>')[0]!;
};
const point = async (reportDate: string) => (await app.call('report.create', { projectId, reportDate, weather: 'good', weatherNote: '' } as never)).frozen!.nextMeeting;

describe('reunions-4', () => {
  it('heures du projet lues en une fois, sans les réunions qui durent la journée', async () => {
    const a = await plan('Atelier de 16 h', '16:00', '17:00');
    await plan('Journée', null);
    expect(await app.call('meetings.hours', { projectId })).toEqual({ [a.id]: { start: '16:00', end: '17:00', timeZone } });
    const other = (await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' })).id;
    expect(await app.call('meetings.hours', { projectId: other })).toEqual({});
  });

  it('liste, export du tableau de bord et point d’avancement donnent la même prochaine réunion', async () => {
    await plan('Atelier de 16 h', '16:00', '17:00');
    await plan('Atelier de 9 h', '09:00', '10:00');
    expect((await app.call('meetings.list', { projectId })).map((m) => m.item.title)).toEqual(['Atelier de 9 h', 'Atelier de 16 h']);
    const card = await exportDashboard('2031-02-01');
    expect(card).toContain('Atelier de 9 h');
    expect(card).toContain('10/02/2031, 09 h 00 – 10 h 00');
    expect(card).not.toContain('Atelier de 16 h');
    const frozen = await point('2031-02-01');
    expect(frozen).toMatchObject({ title: 'Atelier de 9 h', date: DAY });
    expect(frozen).not.toHaveProperty('hours');
  });

  it('dans la liste, une journée entière passe devant ; à la même heure, la référence décide', async () => {
    await plan('B', '09:00', '10:00');
    await plan('C', '09:00', '11:00');
    await plan('Journée', null);
    expect((await app.call('meetings.list', { projectId })).map((m) => m.item.title)).toEqual(['Journée', 'B', 'C']);
  });

  it('une réunion du jour déjà finie n’est plus la prochaine, sauf dans un point daté d’un jour passé', async () => {
    const today = toIsoDate(new Date());
    // Finie à 00:01 : seule la première minute du jour ferait mentir l'essai.
    await plan('Finie', '00:00', '00:01', today);
    await plan('Demain', '09:00', '10:00', addDays(today, 1));
    expect(await exportDashboard(today)).toContain('Demain');
    expect(await point(today)).toMatchObject({ title: 'Demain' });
    expect(await point(addDays(today, -1))).toMatchObject({ title: 'Finie' });
  });
});

describe('reunions-11', () => {
  it('le même jour, la réunion de 16 h reprend le point laissé à 9 h, jamais l’inverse', async () => {
    const soir = await plan('Bilan de l’après-midi', '16:00', '17:00');
    const matin = await plan('Bilan du matin', '09:00', '10:00');
    await postponed(soir.id, 'Laissé à 16 h');
    await postponed(matin.id, 'Laissé à 9 h');
    expect(await preparation(soir.id)).toMatchObject({ previousMeeting: { id: matin.id }, carry: { meeting: { id: matin.id }, points: [{ title: 'Laissé à 9 h' }] } });
    expect(await preparation(matin.id)).toMatchObject({ previousMeeting: null, carry: null });
  });

  it('dans une série, deux réunions du même jour se suivent par l’heure', async () => {
    const first = await app.call('meetings.schedule', { projectId, title: 'Point', date: DAY, hours: { start: '16:00', end: '17:00', timeZone }, repeat: { unit: 'week', interval: 1, count: 2 } });
    const [a, b] = first.series!.meetings.map((m) => m.id) as [string, string];
    const second = (await app.call('meetings.get', { meetingId: b })).meeting;
    await app.call('items.update', { id: b, rev: second.rev, fields: { date_reunion: DAY } });
    await app.call('meetings.setAccess', { meetingId: b, hours: { start: '09:00', end: '10:00', timeZone } });
    await postponed(b, 'Laissé à 9 h');
    expect((await app.call('meetings.get', { meetingId: a })).series!.meetings.map((m) => m.id)).toEqual([b, a]);
    expect((await preparation(a)).carry).toMatchObject({ meeting: { id: b } });
    expect((await preparation(b)).carry).toBeNull();
    // « Les suivantes » de la réunion du matin : celle de l'après-midi.
    expect(await app.call('meetings.updateFollowing', { meetingId: b, title: true })).toEqual({ updated: 1 });
  });
});
