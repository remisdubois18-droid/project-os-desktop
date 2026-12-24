/**
 * Relecture des réunions, reuniv-4, par l'API réelle : un participant tapé sous une autre écriture prend le nom de sa fiche, une personne n'est
 * inscrite qu'une fois, et un invité extérieur reste une saisie libre. Données fictives.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let meetingId: string;
const schedule = async (date: string) => (await app.call('meetings.schedule', { projectId, title: 'Comité', date })).meeting.id;
const names = async (id = meetingId) => (await app.call('meetings.get', { meetingId: id })).participants.map((p) => p.name);
const add = (name: string) => app.call('meetings.addParticipant', { meetingId, name });

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
  meetingId = await schedule('2027-01-05');
  await app.call('people.add', { name: 'Jeanne Martin' });
  await app.call('people.merge', { keep: 'Jeanne Martin', absorb: 'J. Martin', confirmed: true });
});
afterEach(() => env.cleanup());

it('une autre écriture prend le nom de la fiche ; la même personne est refusée une seconde fois, sous toutes ses écritures', async () => {
  expect((await add('J. Martin')).name).toBe('Jeanne Martin');
  for (const again of ['Jeanne Martin', 'J. Martin', 'jeanne martin']) await expect(add(again), again).rejects.toMatchObject({ code: 'CONFLICT' });
  await expect(add('J. Martin')).rejects.toThrow('« J. Martin » figure déjà parmi les participants, sous le nom « Jeanne Martin ».');
  expect(await names()).toEqual(['Jeanne Martin']);
});

it('un invité extérieur est gardé tel quel, sans fiche ; renommé sous une autre écriture, il prend le nom de la fiche', async () => {
  const before = (await app.call('people.list')).people.length;
  const guest = await add('Paul Durand');
  expect(guest.name).toBe('Paul Durand');
  expect((await app.call('people.list')).people).toHaveLength(before);
  expect((await app.call('meetings.updateParticipant', { id: guest.id, name: 'J. Martin' })).name).toBe('Jeanne Martin');
  const other = await add('Paul Durand');
  await expect(app.call('meetings.updateParticipant', { id: other.id, name: 'J. Martin' })).rejects.toMatchObject({ code: 'CONFLICT' });
});

it('une ancienne liste qui porte deux écritures se modifie et se répète encore', async () => {
  const a = await add('Jeanne Martin');
  const b = await add('Paul Durand');
  // Liste d'avant cette règle : écrite sans passer par l'inscription.
  app.requireSession().db.run('UPDATE meeting_participants SET name = ? WHERE id = ?', 'J. Martin', b.id);
  expect((await app.call('meetings.updateParticipant', { id: b.id, name: 'J. Martin', attendance: 'present' })).attendance).toBe('present');
  expect((await app.call('meetings.updateParticipant', { id: a.id, attendance: 'excused' })).attendance).toBe('excused');
  await app.call('meetings.repeat', { meetingId, repeat: { unit: 'week', interval: 1, count: 2 } });
  const copies = (await app.call('meetings.list', { projectId })).filter((m) => m.item.id !== meetingId);
  expect(copies.length).toBeGreaterThan(0);
  for (const m of copies) expect(await names(m.item.id)).toEqual(['Jeanne Martin', 'J. Martin']);
});
