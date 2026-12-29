/** Charge sous le Gantt (D-1052, UC-18), API réelle : une tâche déplacée dans une variante est comptée comme l'onglet « Charge » la compterait à ces dates. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { readCalendars } from '../../src/backend/modules/workcal/read';
import { workloadDaysResolver } from '../../src/core/finance/workload';
import { loadRows } from '../../src/core/whatif/load';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
});
afterEach(() => env.cleanup());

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
  const days = workloadDaysResolver({ calendars: readCalendars(app.requireSession().db) });
  const shown = loadRows(before, new Map(), days);
  expect(shown.map((r) => [r.label, r.cells.map((c) => [c.period, c.load, c.overload])])).toEqual(before.resources.map((r) => [r.label, r.cells.filter((c) => c.load > 0).map((c) => [c.period, c.load, c.overload])]));
  expect(shown.find((r) => r.label === 'Camille')!.cells.map((c) => c.overload)).toEqual([true]);

  // À cheval sur la semaine du 11 novembre, chômé.
  const to = { start: '2031-11-05', end: '2031-11-14' };
  const tried = loadRows(before, new Map([[two.id, to]]), days);
  await app.call('items.update', { id: two.id, rev: two.rev, fields: { [start]: to.start, [due]: to.end } });
  expect(tried).toEqual(loadRows(await app.call('finance.workload', { projectId }), new Map(), days));
  expect(tried.find((r) => r.label === 'Camille')!.cells).toHaveLength(3);
});
