/** D-1391 — l'heure d'une ligne du plan du jour : posée, déplacée, annulée, suivie d'un jour à l'autre ; propre au poste, sans trace au Journal. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { DayPlace } from '../../src/core/contracts/api/myday';
import { addDays } from '../../src/core/domain/dates';
import { dayView } from '../../src/core/domain/day-plan';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
const THU = '2026-12-24';
const FRI = '2026-12-25';
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
});
afterEach(() => env.cleanup());

const own = (title: string, more: Partial<{ dueOn: string; minutes: number; day: string; start: string }> = {}) => app.call('myday.addTask', { title, dueOn: null, high: false, minutes: null, day: null, ...more });
const day = () => app.call('myday.get');
const place = async (id: string): Promise<DayPlace | undefined> => {
  const e = (await day()).entries.find((x) => x.id === id);
  return e && { day: e.day, start: e.start, minutes: e.minutes };
};
const refused = (p: Promise<unknown>) => p.then(() => 'accepté', (e: { code: string }) => e.code);

describe('D-1391 — l’heure dans le plan', () => {
  it('se pose, se déplace, s’allonge ; « Annuler » rend la place d’avant, sauf si elle a changé depuis', async () => {
    const t = await own('Relire', { day: THU, minutes: 45 });
    const ref = { kind: 'own' as const, id: t.id };
    const first = await app.call('myday.setTime', { ...ref, day: THU, start: '14:00' });
    expect(first).toEqual({ was: { day: THU, start: null, minutes: 45 }, now: { day: THU, start: '14:00', minutes: 45 } });
    const second = await app.call('myday.setTime', { ...ref, day: THU, start: '09:15', minutes: 90, from: first.now });
    expect(await place(t.id)).toEqual({ day: THU, start: '09:15', minutes: 90 });
    // Le premier geste ne se défait plus par-dessus le second.
    expect(await refused(app.call('myday.setTime', { ...ref, ...first.was, from: first.now }))).toBe('CONFLICT');
    await app.call('myday.setTime', { ...ref, ...second.was, from: second.now });
    await app.call('myday.setTime', { ...ref, ...first.was, from: first.now });
    expect(await place(t.id)).toEqual({ day: THU, start: null, minutes: 45 });
  });

  it('vaut aussi pour un élément de projet, qui n’est pas modifié ; rien au Journal', async () => {
    const i = await app.call('items.create', { projectId, typeKey: 'action', title: 'Un', fields: {} });
    const events = () => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    const before = events();
    await app.call('myday.setTime', { kind: 'item', id: i.id, day: THU, start: '10:00', minutes: 30 });
    expect(await place(i.id)).toEqual({ day: THU, start: '10:00', minutes: 30 });
    expect([events(), (await app.call('items.get', { id: i.id })).rev]).toEqual([before, i.rev]);
    expect(await refused(app.call('myday.setTime', { kind: 'item', id: '00000000-0000-4000-8000-000000000000', day: THU, start: '10:00' }))).toBe('NOT_FOUND');
  });

  it('suit la tâche reportée au lendemain, et celle que personne n’a faite', async () => {
    const t = await own('Appeler', { day: THU, start: '14:00' });
    await app.call('myday.plan', { day: FRI, targets: [{ kind: 'own', id: t.id }] });
    expect(await place(t.id)).toEqual({ day: FRI, start: '14:00', minutes: null });
    // Trois jours plus tard, toujours à faire : elle se montre encore à son heure.
    expect(dayView(await day(), '2026-12-28').today.map((l) => [l.title, l.start])).toEqual([['Appeler', '14:00']]);
  });

  it('attend l’échéance d’une tâche à venir, et part quand la ligne quitte le plan', async () => {
    const later = await own('Payer', { dueOn: FRI, start: '09:00' });
    expect((await day()).entries).toEqual([]);
    expect(dayView(await day(), FRI).today.map((l) => [l.title, l.start])).toEqual([['Payer', '09:00']]);
    expect((await day()).tasks.find((x) => x.id === later.id)?.start).toBe('09:00');
    const t = await own('Relire', { day: THU, start: '14:00', minutes: 45 });
    await app.call('myday.unplan', { kind: 'own', id: t.id });
    await app.call('myday.plan', { day: THU, targets: [{ kind: 'own', id: t.id }] });
    expect(await place(t.id)).toEqual({ day: THU, start: null, minutes: 45 });
  });

  it('retirée d’une ligne sans jour ni durée, elle ne laisse rien', async () => {
    const t = await own('Payer', { dueOn: FRI, start: '09:00' });
    await app.call('myday.setTime', { kind: 'own', id: t.id, day: null, start: null });
    expect(app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM myday_plan')!.n).toBe(0);
  });

  it('une tâche qui se répète garde son heure ; décochée, la suivante intacte s’en va', async () => {
    const today = app.requireSession().today();
    const t = await app.call('myday.addTask', { title: 'Point', dueOn: today, high: false, minutes: null, day: null, start: '09:00', repeat: { unit: 'day', every: 1, anchorDay: Number(today.slice(8)) } });
    await app.call('myday.setTaskDone', { id: t.id, done: true });
    const open = async () => (await day()).tasks.filter((x) => x.doneAt === null);
    expect(await open()).toMatchObject([{ title: 'Point', dueOn: addDays(today, 1), start: '09:00' }]);
    await app.call('myday.setTaskDone', { id: t.id, done: false });
    expect((await open()).map((x) => x.id)).toEqual([t.id]);
    // L'heure de la suivante a été changée : elle reste.
    await app.call('myday.setTaskDone', { id: t.id, done: true });
    const [next] = await open();
    await app.call('myday.setTime', { kind: 'own', id: next!.id, day: null, start: '10:00' });
    await app.call('myday.setTaskDone', { id: t.id, done: false });
    expect((await open()).map((x) => x.id).sort()).toEqual([t.id, next!.id].sort());
  });

  it('terminée, retirée du plan puis décochée, elle ne laisse pas de double', async () => {
    const today = app.requireSession().today();
    for (const minutes of [null, 45]) {
      const t = await app.call('myday.addTask', { title: 'Point', dueOn: today, high: false, minutes, day: today, start: '09:00', repeat: { unit: 'day', every: 1, anchorDay: Number(today.slice(8)) } });
      await app.call('myday.setTaskDone', { id: t.id, done: true });
      await app.call('myday.unplan', { kind: 'own', id: t.id });
      await app.call('myday.setTaskDone', { id: t.id, done: false });
      expect((await day()).tasks.filter((x) => x.doneAt === null)).toMatchObject([{ id: t.id, start: '09:00', minutes }]);
      await app.call('myday.removeTask', { id: t.id });
    }
  });

  it('refuse une heure illisible, et garde l’heure après une réouverture', async () => {
    const t = await own('Relire', { day: THU });
    for (const start of ['24:00', '9:00', '14 h']) expect(await refused(app.call('myday.setTime', { kind: 'own', id: t.id, day: THU, start }))).toBe('VALIDATION');
    await app.call('myday.setTime', { kind: 'own', id: t.id, day: THU, start: '14:00' });
    await app.call('workspace.close');
    await app.call('workspace.open', { directory: join(env.workspacesDir, 'ws') });
    expect(await place(t.id)).toEqual({ day: THU, start: '14:00', minutes: null });
  });
});
