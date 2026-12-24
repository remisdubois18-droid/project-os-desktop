/**
 * Dernière relecture des réunions, par l'API réelle : décaler une série ne pose jamais deux réunions le même jour, et une personne déjà
 * inscrite sous une ancienne écriture ne l'est pas une seconde fois. Données fictives.
 */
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

it('une série qui contient un samedi et un dimanche ne se décale pas en empilant deux réunions ; rien ne bouge', async () => {
  const first = await app.call('meetings.schedule', { projectId, title: 'Point du jour', date: '2027-02-04', repeat: { unit: 'day', interval: 1, count: 4 } });
  const list = async () => (await app.call('meetings.get', { meetingId: first.meeting.id })).series!.meetings;
  // Série d'avant la règle des jours de travail : jeudi, vendredi, samedi, dimanche.
  const days = ['2027-02-04', '2027-02-05', '2027-02-06', '2027-02-07'];
  for (const [i, m] of (await list()).entries()) await moveTo(m.id, days[i]!);
  expect((await list()).map((m) => m.date)).toEqual(days);
  await expect(app.call('meetings.updateFollowing', { meetingId: first.meeting.id, shiftDays: 1 })).rejects.toThrow('placerait deux réunions le même jour');
  expect((await list()).map((m) => m.date)).toEqual(days);
});

async function moveTo(meetingId: string, date: string) {
  const { meeting } = await app.call('meetings.get', { meetingId });
  const field = Object.entries(meeting.fields).find(([, v]) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v))![0];
  await app.call('items.update', { id: meetingId, rev: meeting.rev, fields: { [field]: date } });
}

it('ancienne écriture déjà dans la liste, tapée de nouveau à l’identique : refusée, sans second inscrit', async () => {
  const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2027-01-05' })).meeting.id;
  await app.call('meetings.addParticipant', { meetingId, name: 'J. Martin' });
  await app.call('people.add', { name: 'Jeanne Martin' });
  await app.call('people.merge', { keep: 'Jeanne Martin', absorb: 'J. Martin', confirmed: true });
  // Liste d'avant la fusion des deux fiches.
  app.requireSession().db.run('UPDATE meeting_participants SET name = ? WHERE meeting_id = ?', 'J. Martin', meetingId);
  await expect(app.call('meetings.addParticipant', { meetingId, name: 'J. Martin' })).rejects.toThrow('« J. Martin » figure déjà parmi les participants.');
  expect((await app.call('meetings.get', { meetingId })).participants).toHaveLength(1);
});
