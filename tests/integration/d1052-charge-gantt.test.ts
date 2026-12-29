/** Charge sous le Gantt (D-1052, UC-18), API réelle : une tâche déplacée dans une variante est comptée comme l'onglet « Charge » la compterait à ces dates. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { loadRows } from '../../src/core/whatif/load';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
});
afterEach(() => {
  vi.useRealTimers();
  env.cleanup();
});

it('même charge que l’onglet « Charge », avant et après l’écriture des dates', async () => {
  const projectId = (await app.call('projects.create', { name: 'Un', methodKey: 'builtin.simple' })).id;
  const { roles } = (await app.call('projects.get', { id: projectId })).method.definition.objectTypes.find((t) => t.key === 'action')!;
  const [start, due, who] = [roles!.start!, roles!.due!, roles!.assignee!];
  const add = (title: string, a: string, b: string, name: string | null, charge: number) =>
    app.call('items.create', { projectId, typeKey: 'action', title, fields: { [start]: a, [due]: b, ...(name ? { [who]: name } : {}), charge } });
  const person = (await app.call('people.add', { name: 'Camille' })).people.find((p) => p.name === 'Camille')!;
  await app.call('resources.setCapacity', { personId: person.id, unit: 'j', period: 'week', capacity: 5 });
  await add('Un', '2031-10-13', '2031-10-17', 'Camille', 4);
  const two = await add('Deux', '2031-10-13', '2031-10-17', 'Camille', 3);
  await add('Trois', '2031-10-15', '2031-10-22', null, 2);
  const before = await app.call('finance.workload', { projectId });
  const shown = loadRows(before);
  expect(shown.map((r) => [r.label, r.cells.map((c) => [c.period, c.load, c.overload])])).toEqual(before.resources.map((r) => [r.label, r.cells.filter((c) => c.load > 0).map((c) => [c.period, c.load, c.overload])]));
  expect(shown.find((r) => r.label === 'Camille')!.cells.map((c) => c.overload)).toEqual([true]);

  // À cheval sur la semaine du 11 novembre, chômé.
  const fields = { [start]: '2031-11-05', [due]: '2031-11-14' };
  const tried = await app.call('finance.workload', { projectId, tried: { [two.id]: fields } });
  expect(await app.call('finance.workload', { projectId })).toEqual(before);
  await app.call('items.update', { id: two.id, rev: two.rev, fields });
  expect(tried).toEqual(await app.call('finance.workload', { projectId }));
  expect(loadRows(tried).find((r) => r.label === 'Camille')!.cells).toHaveLength(3);
});

it('le reste part d’aujourd’hui, et une tâche en retard ramenée plus tard est de nouveau comptée', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2031-10-20T10:00:00'));
  const projectId = (await app.call('projects.create', { name: 'Un', methodKey: 'builtin.simple' })).id;
  const { roles } = (await app.call('projects.get', { id: projectId })).method.definition.objectTypes.find((t) => t.key === 'action')!;
  const add = (title: string, a: string, b: string) => app.call('items.create', { projectId, typeKey: 'action', title, fields: { [roles!.start!]: a, [roles!.due!]: b, [roles!.assignee!]: 'Camille', charge: 5 } });
  const load = async (tried: Record<string, Record<string, string>>) => loadRows(await app.call('finance.workload', { projectId, tried })).flatMap((r) => r.cells.map((c) => [c.start, c.load]));
  const begun = await add('En cours', '2031-10-06', '2031-10-24');
  await app.call('timesheets.setRemaining', { projectId, itemId: begun.id, remaining: 5 });
  expect(await load({})).toEqual([['2031-10-20', 5]]);
  expect(await load({ [begun.id]: { [roles!.due!]: '2031-10-31' } })).toEqual([['2031-10-20', 2.5], ['2031-10-27', 2.5]]);
  const late = await add('En retard', '2031-10-06', '2031-10-10');
  expect(await load({})).toEqual([['2031-10-20', 5]]);
  expect(await load({ [late.id]: { [roles!.start!]: '2031-10-27', [roles!.due!]: '2031-10-31' } })).toEqual([['2031-10-20', 5], ['2031-10-27', 5]]);
});
