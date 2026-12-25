/** Relecture des réunions (reunions-3), par l'API réelle : retirer un point efface aussi, sur ce poste, sa note privée et sa saisie pas encore enregistrée. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

it('la confirmation dit vrai : plus de note privée ni de copie de secours du point ; celles des autres points restent', async () => {
  const projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
  const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2027-01-05' })).meeting.id;
  const ids: string[] = [];
  for (const title of ['Budget', 'Planning']) ids.push((await app.call('meetings.addAgendaPoint', { meetingId, title })).id);
  for (const id of ids) {
    await app.call('meetings.savePrivateNotes', { meetingId, agendaId: id, text: `privé ${id}` });
    await app.call('meetings.saveRecovery', { key: `notes:${id}`, value: `saisie ${id}` });
  }
  await app.call('meetings.savePrivateNotes', { meetingId, agendaId: null, text: 'générale' });
  await app.call('meetings.removeAgendaPoint', { id: ids[0]! });

  const { db } = app.requireSession();
  expect(db.all<{ agenda_id: string }>('SELECT agenda_id FROM meeting_private_notes ORDER BY agenda_id').map((r) => r.agenda_id)).toEqual(['', ids[1]]);
  expect(db.all<{ copy_key: string }>('SELECT copy_key FROM meeting_unsaved_copies').map((r) => r.copy_key)).toEqual([`notes:${ids[1]}`]);
});
