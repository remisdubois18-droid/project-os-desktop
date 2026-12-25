/**
 * Réunions : participants et intervenants suivent le renommage et la fusion d'une personne. Une réunion à venir empêche son retrait ; une réunion
 * tenue, non. Un compte rendu validé garde le nom du jour, et son brouillon n'est pas dit « à régénérer » pour autant.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
  for (const name of ['Nadia Benali', 'Thomas Girard']) await app.call('people.add', { name });
});
afterEach(() => env.cleanup());

const idOf = async (name: string) => (await app.call('people.list')).people.find((p) => p.name === name)!.id;
const rename = async (from: string, to: string) => app.call('people.rename', { id: await idOf(from), name: to });
const meeting = async (title = 'Comité', date = '2031-02-03') => (await app.call('meetings.schedule', { projectId, title, date })).meeting;
const read = (id: string) => app.call('meetings.get', { meetingId: id });
const hold = async (id: string, to = 'tenue') => app.call('items.transition', { id, rev: (await read(id)).meeting.rev, to });

describe('réunions : une personne suit sa fiche', () => {
  it('renommée : participante et intervenante sous son nouveau nom, dans toutes les réunions de la série', async () => {
    const m = await meeting();
    await app.call('meetings.addParticipant', { meetingId: m.id, name: 'Nadia Benali', role: 'Pilote' });
    await app.call('meetings.addAgendaPoint', { meetingId: m.id, title: 'Budget', presenter: 'Nadia Benali' });
    await app.call('meetings.repeat', { meetingId: m.id, repeat: { unit: 'week', interval: 1, count: 3 } });
    await rename('Nadia Benali', 'Nadia Roussel');
    const all = await app.call('meetings.list', { projectId });
    expect(all).toHaveLength(3);
    for (const x of all) expect((await read(x.item.id)).participants.map((p) => [p.name, p.role])).toEqual([['Nadia Roussel', 'Pilote']]);
    expect((await read(m.id)).agenda.map((p) => p.presenter)).toEqual(['Nadia Roussel']);
    const session = app.requireSession();
    const left = session.db.get<{ n: number }>("SELECT (SELECT count(*) FROM meeting_participants WHERE name LIKE '%Benali%') + (SELECT count(*) FROM meeting_agenda WHERE presenter LIKE '%Benali%') AS n")!;
    expect(Number(left.n)).toBe(0);
  });

  it('fusionnée : une seule ligne par réunion, avec ce que l’autre était seule à dire', async () => {
    const m = await meeting();
    await app.call('meetings.addParticipant', { meetingId: m.id, name: 'Thomas Girard' });
    await app.call('meetings.addParticipant', { meetingId: m.id, name: 'Nadia Benali', role: 'Pilote', attendance: 'present' });
    await app.call('people.merge', { keep: 'Thomas Girard', absorb: 'Nadia Benali', confirmed: true });
    expect((await read(m.id)).participants.map((p) => [p.name, p.role, p.attendance])).toEqual([['Thomas Girard', 'Pilote', 'present']]);
  });

  it('retrait refusé pour une réunion à venir, permis quand elle est tenue ou annulée', async () => {
    const [a, b] = [await meeting('Une'), await meeting('Deux')];
    await app.call('meetings.addParticipant', { meetingId: a.id, name: 'Nadia Benali', attendance: 'present' });
    await app.call('meetings.addAgendaPoint', { meetingId: b.id, title: 'Budget', presenter: 'Nadia Benali' });
    const id = await idOf('Nadia Benali');
    await expect(app.call('people.remove', { id })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('2 réunions à venir') });
    await hold(a.id);
    await expect(app.call('people.remove', { id })).rejects.toMatchObject({ message: expect.stringContaining('1 réunion à venir') });
    await app.call('meetings.removeAgendaPoint', { id: (await read(b.id)).agenda[0]!.id });
    await app.call('people.remove', { id });
    expect((await read(a.id)).participants.map((p) => p.name)).toEqual(['Nadia Benali']);
  });

  it('compte rendu validé : il garde le nom du jour, sans demander une nouvelle version', async () => {
    const m = await meeting();
    await app.call('meetings.addParticipant', { meetingId: m.id, name: 'Nadia Benali', attendance: 'present' });
    await hold(m.id);
    await app.call('meetings.generateMinutes', { meetingId: m.id });
    await app.call('meetings.publishMinutes', { meetingId: m.id });
    await rename('Nadia Benali', 'Nadia Roussel');
    const after = await read(m.id);
    expect(after.participants.map((p) => p.name)).toEqual(['Nadia Roussel']);
    expect(after.minutesVersions).toHaveLength(1);
    expect(JSON.stringify(after.minutesVersions)).toContain('Nadia Benali');
    expect(after.minutesDraft?.sourceChanged ?? false).toBe(false);
  });

  it('brouillon pas encore validé : il est dit à régénérer', async () => {
    const m = await meeting();
    await app.call('meetings.addParticipant', { meetingId: m.id, name: 'Nadia Benali', attendance: 'present' });
    await hold(m.id);
    await app.call('meetings.generateMinutes', { meetingId: m.id });
    expect((await read(m.id)).minutesDraft?.sourceChanged).toBe(false);
    await rename('Nadia Benali', 'Nadia Roussel');
    expect((await read(m.id)).minutesDraft?.sourceChanged).toBe(true);
  });
});
