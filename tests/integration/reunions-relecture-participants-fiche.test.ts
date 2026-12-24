/** Relecture des réunions (reunions-13), par l'API réelle : le compte rendu reprend les participants notés dans la fiche tant que la liste est vide. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let meetingId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: METHOD_LIBRARY.find((e) => e.definition.key === 'pret.services')!.definition });
  const projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'pret.services' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2027-01-05' })).meeting.id;
});
afterEach(() => env.cleanup());

const note = async (participants: string | null) => {
  const { rev } = await app.call('items.get', { id: meetingId });
  await app.call('items.update', { id: meetingId, rev, fields: { participants } });
};
const people = async () => (await app.call('meetings.generateMinutes', { meetingId })).sections.find((s) => s.kind === 'participants')!.body;
const stale = async () => (await app.call('meetings.get', { meetingId })).minutesDraft!.sourceChanged ?? false;

it('texte de la fiche repris, sans présence inventée ; la liste, dès qu’elle a quelqu’un, le remplace', async () => {
  expect(await people()).toBe('Aucun élément.');
  await note('- Nadia Benali\n- Thomas Girard');
  expect(await stale()).toBe(true);
  expect(await people()).toBe('Présence non renseignée : Nadia Benali, Thomas Girard');
  expect(await stale()).toBe(false);
  await app.call('meetings.addParticipant', { meetingId, name: 'Nadia Benali', attendance: 'present' });
  expect(await people()).toBe('Présents : Nadia Benali');
  // Le texte de la fiche ne compte plus : le changer ne périme pas le brouillon.
  await note('Personne');
  expect(await stale()).toBe(false);
});
