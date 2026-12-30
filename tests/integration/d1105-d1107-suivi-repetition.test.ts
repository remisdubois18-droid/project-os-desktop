/** D-1105, D-1107 — fiches suivies et tâche personnelle qui se répète : propres au poste, sans trace au Journal. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { weekdayMask } from '../../src/core/domain/automation-dates';
import { addDays, toIsoDate } from '../../src/core/domain/dates';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
});
afterEach(() => env.cleanup());
const action = (title: string) => app.call('items.create', { projectId, typeKey: 'action', title, fields: {} });
const open = async () => (await app.call('myday.get')).tasks.filter((t) => t.doneAt === null);

describe('D-1107 — tâche personnelle qui se répète', () => {
  const week = { unit: 'weekdays' as const, every: 1, anchorDay: weekdayMask([0, 1, 2, 3, 4, 5, 6]) };
  const add = (dueOn: string | null, repeat = week) => app.call('myday.addTask', { title: 'Arroser', dueOn, high: true, minutes: 15, day: null, repeat });

  it('terminée, la suivante arrive avec la même durée ; en retard, les dates passées sont sautées', async () => {
    const today = app.requireSession().today();
    const t = await add(addDays(today, -10));
    await app.call('myday.setTaskDone', { id: t.id, done: true });
    expect(await open()).toMatchObject([{ title: 'Arroser', high: true, minutes: 15, dueOn: today, repeat: week }]);
  });
  it('décochée, la suivante intacte s’en va ; touchée, elle reste et n’est pas créée deux fois', async () => {
    const today = app.requireSession().today();
    const t = await add(today);
    await app.call('myday.setTaskDone', { id: t.id, done: true });
    await app.call('myday.setTaskDone', { id: t.id, done: false });
    expect((await open()).map((x) => x.id)).toEqual([t.id]);
    await app.call('myday.setTaskDone', { id: t.id, done: true });
    const [next] = await open();
    await app.call('myday.plan', { day: addDays(today, 1), targets: [{ kind: 'own', id: next!.id }] });
    await app.call('myday.setTaskDone', { id: t.id, done: false });
    await app.call('myday.setTaskDone', { id: t.id, done: true });
    expect((await open()).map((x) => x.id)).toEqual([next!.id]);
  });
  it('suivante supprimée : la tâche recochée en crée une autre ; durée changée sur la suivante : elle reste', async () => {
    const t = await add(app.requireSession().today());
    await app.call('myday.setTaskDone', { id: t.id, done: true });
    await app.call('myday.removeTask', { id: (await open())[0]!.id });
    await app.call('myday.setTaskDone', { id: t.id, done: false });
    await app.call('myday.setTaskDone', { id: t.id, done: true });
    const [next] = await open();
    await app.call('myday.setMinutes', { kind: 'own', id: next!.id, minutes: 90 });
    await app.call('myday.setTaskDone', { id: t.id, done: false });
    expect((await open()).map((x) => [x.id, x.minutes])).toContainEqual([next!.id, 90]);
  });
  it('sans échéance ou mal formée, elle est refusée ; retirée, la tâche ne revient plus', async () => {
    await expect(add(null)).rejects.toThrow(/échéance/);
    await expect(add('2026-12-28', { ...week, anchorDay: 0 })).rejects.toThrow();
    const t = await add(toIsoDate(new Date()));
    await expect(app.call('myday.updateTask', { id: t.id, dueOn: null })).rejects.toThrow(/échéance/);
    expect((await app.call('myday.updateTask', { id: t.id, repeat: null })).repeat).toBeNull();
    await app.call('myday.setTaskDone', { id: t.id, done: true });
    expect(await open()).toEqual([]);
  });
});

describe('D-1105 — fiches suivies', () => {
  const follows = async () => (await app.call('myday.get')).follows.map((f) => [f.title, f.news?.count ?? 0, f.news?.by ?? null]);

  it('un changement fait par quelqu’un d’autre se signale, jamais le sien ; ouvrir la fiche l’efface', async () => {
    const [a, b] = [await action('Un'), await action('Deux')];
    const s = app.requireSession();
    const before = s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;
    for (const i of [a, b]) await app.call('myday.follow', { itemId: i.id, on: true });
    expect(s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n).toBe(before);
    await app.call('items.update', { id: b.id, rev: b.rev, title: 'Deux bis' });
    expect(await follows()).toEqual([['Un', 0, null], ['Deux bis', 0, null]]);
    const me = s.actor;
    s.actor = { ...me, id: 'une-autre', name: 'Claire' };
    await app.call('items.update', { id: b.id, rev: b.rev + 1, title: 'Deux ter' });
    s.actor = me;
    expect(await follows()).toEqual([['Deux ter', 1, 'Claire'], ['Un', 0, null]]);
    expect(await app.call('myday.seen', { itemId: b.id })).toEqual({ seen: true });
    expect(await follows()).toEqual([['Un', 0, null], ['Deux ter', 0, null]]);
    await app.call('myday.follow', { itemId: a.id, on: false });
    expect(await follows()).toEqual([['Deux ter', 0, null]]);
  });
  it('à la corbeille, elle ne se montre plus et revient avec l’élément ; un élément inconnu est refusé', async () => {
    const a = await action('Un');
    await app.call('myday.follow', { itemId: a.id, on: true });
    await app.call('items.delete', { id: a.id, rev: a.rev });
    expect(await follows()).toEqual([]);
    await app.call('items.restore', { id: a.id, rev: a.rev + 1 });
    expect((await follows()).length).toBe(1);
    await expect(app.call('myday.follow', { itemId: '00000000-0000-7000-8000-000000000000', on: true })).rejects.toThrow(/projet actif/);
  });
});
