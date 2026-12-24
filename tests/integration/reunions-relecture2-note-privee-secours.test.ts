/**
 * Relecture des réunions, coupures-8, par l'API réelle : la saisie pas encore enregistrée d'une note privée est gardée sur ce poste, et
 * nulle part ailleurs (ni Journal, ni réunion, ni recherche, ni fichier de projet, ni export). Données fictives.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { fileContains } from '../fixtures/sondages/fichiers';
import { testEnv, type TestEnv } from '../helpers/backend';

const MARK = 'PRIVE-COUPURES8-7714';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let meetingId: string;
let pointId: string;
const copies = () =>
  app
    .requireSession()
    .db.all<{ copy_key: string; meeting_id: string }>('SELECT copy_key, meeting_id FROM meeting_unsaved_copies ORDER BY copy_key')
    .map((r) => [r.copy_key, r.meeting_id]);

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2027-01-05' })).meeting.id;
  pointId = (await app.call('meetings.addAgendaPoint', { meetingId, title: 'Budget' })).id;
  await app.call('meetings.updateNotes', { meetingId, generalNotes: 'Note publique enregistrée.' });
});
afterEach(() => env.cleanup());

const keep = async () => {
  await app.call('meetings.saveRecovery', { key: `private:${pointId}`, value: `${MARK} point` });
  await app.call('meetings.saveRecovery', { key: `private-general:${meetingId}`, value: `${MARK} générale` });
};

it('gardée puis relue, rattachée à sa réunion ; le Journal, la réunion et la recherche n’en savent rien', async () => {
  const { db } = app.requireSession();
  const before = db.all('SELECT seq FROM events').length;
  await keep();
  expect(copies()).toEqual([
    [`private-general:${meetingId}`, meetingId],
    [`private:${pointId}`, meetingId],
  ]);
  expect(await app.call('meetings.recovery', { key: `private:${pointId}` })).toMatchObject({ value: `${MARK} point` });
  expect(await app.call('meetings.recovery', { key: `private-general:${meetingId}` })).toMatchObject({ value: `${MARK} générale` });
  expect(db.all('SELECT seq FROM events')).toHaveLength(before);
  for (const seen of [await app.call('meetings.get', { meetingId }), await app.call('meetings.generateMinutes', { meetingId }), await app.call('meetings.privateNotes', { meetingId })])
    expect(JSON.stringify(seen)).not.toContain(MARK);
  expect((await app.call('search.run', { query: MARK })).total).toBe(0);
});

it('absente du fichier de projet et des exports, complet et anonymisé', async () => {
  await keep();
  await app.call('projectfile.createSigner', {});
  const file = join(env.root, 'projet.posprojet');
  await app.call('projectfile.build', { projectId, filePath: file, plain: true });
  expect(fileContains(file, 'Note publique enregistrée.')).toBe(true);
  expect(fileContains(file, MARK)).toBe(false);
  for (const [name, privacy] of [
    ['complet.json', {}],
    ['anonyme.json', { privacy: { anonymizeOthers: true } }],
  ] as const) {
    const destination = join(env.root, name);
    await app.call('backup.exportData', { destination, plain: true, ...privacy });
    expect(readFileSync(destination, 'utf8')).not.toContain(MARK);
  }
});

it('point retiré : sa saisie privée part avec lui, celle de la réunion reste ; point inconnu refusé', async () => {
  await keep();
  await app.call('meetings.removeAgendaPoint', { id: pointId });
  expect(copies()).toEqual([[`private-general:${meetingId}`, meetingId]]);
  await expect(app.call('meetings.saveRecovery', { key: 'private:point-inconnu', value: 'x' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
});
