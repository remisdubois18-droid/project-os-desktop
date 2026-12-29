/** Lissage entre projets (D-1052, UC-18, UC-21), API réelle : les reports proposés tiennent dans la capacité, gardent la fin des projets, et rien n'est écrit. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
});
afterEach(() => env.cleanup());

const project = async (name: string) => (await app.call('projects.create', { name, methodKey: 'builtin.simple' })).id;
const add = (projectId: string, title: string, start: string, due: string, charge: number, extra: Record<string, unknown> = {}) =>
  app.call('items.create', { projectId, typeKey: 'action', title, fields: { ...FIELDS(start, due, charge), ...extra } as never }) as Promise<Item>;
const fiveDays = async (name: string) => {
  const person = (await app.call('people.add', { name })).people.find((p) => p.name === name)!;
  await app.call('resources.setCapacity', { personId: person.id, unit: 'j', period: 'week', capacity: 5 });
};
let FIELDS: (start: string, due: string, charge: number) => Record<string, unknown>;

describe('lissage entre projets', () => {
  it('reporte dans la marge d’un projet, puis au-delà, et la simulation le confirme', async () => {
    const [p1, p2] = [await project('Un'), await project('Deux')];
    const def = (await app.call('projects.get', { id: p1 })).method.definition;
    const roles = def.objectTypes.find((t) => t.key === 'action')!.roles!;
    FIELDS = (start, due, charge) => ({ [roles.start!]: start, [roles.due!]: due, [roles.assignee!]: 'Camille', charge });
    await fiveDays('Camille');
    await add(p1, 'Livrer', '2031-10-13', '2031-10-17', 5);
    const free = await add(p2, 'Relire', '2031-10-13', '2031-10-17', 5);
    await add(p2, 'Finir plus tard', '2031-11-24', '2031-11-28', 1);
    const before = [await app.call('items.list', { projectId: p1 }), await app.call('items.list', { projectId: p2 })];
    const { leveling } = await app.call('portfolio.workload', { period: 'week', level: { resource: 'Camille', unit: 'j' } });
    expect(leveling).toEqual({ within: [{ kind: 'postpone', itemId: free.id, workdays: 5 }], beyond: [], overloads: { before: 1, left: 0 } });
    const sim = (await app.call('portfolio.workload', { period: 'week', scenario: { resource: 'Camille', unit: 'j', options: [{ changes: leveling!.within }] } })).scenario!;
    expect([sim.alerts, sim.options[0]!.alerts]).toEqual([1, 0]);
    expect([await app.call('items.list', { projectId: p1 }), await app.call('items.list', { projectId: p2 })]).toEqual(before);
  });

  it('dit à part ce qui repousse la fin d’un projet, même si un autre projet finit bien plus tard', async () => {
    const [p1, p2] = [await project('Un'), await project('Deux')];
    const roles = (await app.call('projects.get', { id: p1 })).method.definition.objectTypes.find((t) => t.key === 'action')!.roles!;
    FIELDS = (start, due, charge) => ({ [roles.start!]: start, [roles.due!]: due, [roles.assignee!]: 'Camille', charge });
    await fiveDays('Camille');
    await add(p1, 'Livrer', '2031-10-13', '2031-10-17', 5);
    await add(p2, 'Relire', '2031-10-13', '2031-10-17', 5);
    await add(await project('Long'), 'Loin', '2032-10-11', '2032-10-15', 1);
    const { leveling } = await app.call('portfolio.workload', { period: 'week', level: { resource: 'Camille', unit: 'j' } });
    expect(leveling!.within).toEqual([]);
    expect(leveling!.beyond).toHaveLength(1);
    expect(leveling!.overloads).toEqual({ before: 1, left: 0 });
    expect((await app.call('portfolio.workload', { period: 'week', level: { resource: 'Personne', unit: 'j' } })).leveling!.overloads.before).toBe(0);
  });
});
