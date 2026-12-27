/** Série de réunions et jours non travaillés (D-680), par l'API réelle : le service lit lui-même les jours de travail du projet. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MeetingRepeat } from '../../src/core/contracts/api/meetings';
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

// 29/03/2027 : lundi de Pâques.
const weekly = (offDays?: MeetingRepeat['offDays'], date = '2027-03-22') =>
  app.call('meetings.schedule', { projectId, title: 'Comité', date, repeat: { unit: 'week', interval: 1, count: 3, ...(offDays ? { offDays } : {}) } });
const meetings = async (meetingId: string) => (await app.call('meetings.get', { meetingId })).series!.meetings;
const dates = async (meetingId: string) => (await meetings(meetingId)).map((m) => m.date);

it('jour férié : date gardée par défaut, reportée ou non créée au choix', async () => {
  expect(await dates((await weekly()).meeting.id)).toEqual(['2027-03-22', '2027-03-29', '2027-04-05']);
  expect(await dates((await weekly('next')).meeting.id)).toEqual(['2027-03-22', '2027-03-30', '2027-04-05']);
  expect(await dates((await weekly('skip')).meeting.id)).toEqual(['2027-03-22', '2027-04-05', '2027-04-12']);
});

it('prolongée depuis la réunion reportée, la série revient au lundi', async () => {
  const first = await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2027-03-22', repeat: { unit: 'week', interval: 1, count: 2, offDays: 'next' } });
  const last = (await meetings(first.meeting.id)).at(-1)!;
  expect(last.date).toBe('2027-03-30');
  await app.call('meetings.repeat', { meetingId: last.id, repeat: { unit: 'week', interval: 1, count: 3 } });
  expect(await dates(last.id)).toEqual(['2027-03-22', '2027-03-30', '2027-04-05', '2027-04-12']);
  const history = await app.call('history.list', { entityId: last.id });
  expect(JSON.stringify(history)).toContain('répétée chaque semaine, le lundi');
});

it('rien n’est créé si toutes les suivantes tombent un jour non travaillé', async () => {
  await expect(weekly('skip', '2027-03-20')).rejects.toMatchObject({ code: 'VALIDATION' });
  expect((await app.call('items.list', { projectId })).filter((i) => i.title === 'Comité')).toEqual([]);
});

it('décalée d’un jour, la série garde son nouveau jour, même prolongée après un lundi férié', async () => {
  const first = await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2027-03-15', repeat: { unit: 'week', interval: 1, count: 3 } });
  await app.call('meetings.updateFollowing', { meetingId: first.meeting.id, shiftDays: 1 });
  const last = (await meetings(first.meeting.id)).at(-1)!;
  expect(last.date).toBe('2027-03-30');
  await app.call('meetings.repeat', { meetingId: last.id, repeat: { unit: 'week', interval: 1, count: 3 } });
  expect(await dates(last.id)).toEqual(['2027-03-15', '2027-03-23', '2027-03-30', '2027-04-06', '2027-04-13']);
});
