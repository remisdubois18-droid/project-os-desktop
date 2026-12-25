/**
 * Relecture des réunions, par l'API réelle : « Arrêter la série » garde une réunion où une décision a été prise et retire celle dont la
 * seule trace était la note privée d'un point retiré (reuniv-5) ; la réunion suivante cite les décisions prises à la précédente
 * (reunions-8). Données fictives.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let meetingId: string;
const following = async () => (await app.call('meetings.list', { projectId })).map((m) => m.item.id).filter((id) => id !== meetingId);
const decisionTakenAt = async (id: string) => {
  const decision = await app.call('items.create', { projectId, typeKey: 'decision', title: 'Choisir le prestataire' });
  await app.call('links.create', { projectId, fromId: decision.id, toId: id, kind: 'decided_in' });
  return decision;
};

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2027-01-05' })).meeting.id;
  await app.call('meetings.repeat', { meetingId, repeat: { unit: 'week', interval: 1, count: 3 } });
});
afterEach(() => env.cleanup());

it('arrêter la série : la réunion où une décision a été prise est gardée', async () => {
  const [first] = await following();
  await decisionTakenAt(first!);
  expect(await app.call('meetings.removeFollowing', { meetingId })).toEqual({ removed: 1, kept: 1 });
  expect(await following()).toEqual([first]);
});

it('arrêter la série : une note privée partie avec son point ne garde pas une réunion vide', async () => {
  const [first] = await following();
  const point = await app.call('meetings.addAgendaPoint', { meetingId: first!, title: 'Budget' });
  await app.call('meetings.savePrivateNotes', { meetingId: first!, agendaId: point.id, text: 'Pour moi.' });
  await app.call('meetings.removeAgendaPoint', { id: point.id });
  expect(await app.call('meetings.removeFollowing', { meetingId })).toEqual({ removed: 2, kept: 0 });
});

it('la préparation de la réunion suivante cite la décision prise à la précédente', async () => {
  const [first] = await following();
  const decision = await decisionTakenAt(meetingId);
  const prep = await app.call('meetings.preparation', { meetingId: first! });
  expect(prep.sections.find((s) => s.key === 'previous_outputs')?.entries.map((e) => e.itemId)).toEqual([decision.id]);
});
