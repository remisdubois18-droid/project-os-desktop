/** Relecture des réunions (reunions-15), par l'API réelle : une série « chaque jour » suit les jours de travail du projet, à la création, prolongée et décalée. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

const closed = (...days: string[]) =>
  app.call('workcal.setTeam', { rhythm: null, closed: days.map((d) => ({ from: d, to: d, part: 'day' as const })), worked: [], alsaceMoselle: false, holidaysOff: [] });
const daily = (date: string, count: number) => app.call('meetings.schedule', { projectId, title: 'Point du jour', date, repeat: { unit: 'day', interval: 1, count } });
const dates = async (meetingId: string) => (await app.call('meetings.get', { meetingId })).series!.meetings.map((m) => m.date);

it('ni samedi, ni dimanche, ni jour fermé de l’équipe', async () => {
  await closed('2027-02-10');
  const first = await daily('2027-02-04', 6);
  expect(await dates(first.meeting.id)).toEqual(['2027-02-04', '2027-02-05', '2027-02-08', '2027-02-09', '2027-02-11', '2027-02-12']);
  const [last] = await app.call('history.list', { entityId: first.meeting.id });
  expect(JSON.stringify(last)).toContain('répétée chaque jour de travail : 5 réunions créées');
});

it('jour férié évité aussi : le lundi de Pâques', async () => {
  const first = await daily('2027-03-26', 3);
  expect(await dates(first.meeting.id)).toEqual(['2027-03-26', '2027-03-30', '2027-03-31']);
});

it('prolongée un vendredi, reprend le lundi ; les dates déjà créées ne bougent pas si l’équipe change ses jours', async () => {
  const first = await daily('2027-02-04', 2);
  const lastId = (await app.call('meetings.get', { meetingId: first.meeting.id })).series!.meetings.at(-1)!.id;
  await closed('2027-02-05', '2027-02-08');
  await app.call('meetings.repeat', { meetingId: lastId, repeat: { unit: 'day', interval: 1, count: 3 } });
  expect(await dates(lastId)).toEqual(['2027-02-04', '2027-02-05', '2027-02-09', '2027-02-10']);
});

it('décalée, compte en jours de travail, vers l’avant comme vers l’arrière', async () => {
  const first = await daily('2027-02-03', 4);
  const meetingId = first.meeting.id;
  await app.call('meetings.updateFollowing', { meetingId, shiftDays: 1 });
  expect(await dates(meetingId)).toEqual(['2027-02-03', '2027-02-05', '2027-02-08', '2027-02-09']);
  await app.call('meetings.updateFollowing', { meetingId, shiftDays: -1 });
  expect(await dates(meetingId)).toEqual(['2027-02-03', '2027-02-04', '2027-02-05', '2027-02-08']);
  await expect(app.call('meetings.updateFollowing', { meetingId, shiftDays: -1 })).rejects.toMatchObject({ code: 'VALIDATION' });
  expect(await dates(meetingId)).toEqual(['2027-02-03', '2027-02-04', '2027-02-05', '2027-02-08']);
});

it('chaque semaine reste chaque semaine, décalage en jours compris', async () => {
  const first = await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2027-02-05', repeat: { unit: 'week', interval: 1, count: 3 } });
  await app.call('meetings.updateFollowing', { meetingId: first.meeting.id, shiftDays: 1 });
  expect(await dates(first.meeting.id)).toEqual(['2027-02-05', '2027-02-13', '2027-02-20']);
});
