/** Jalons qui glissent, sans référence (D-1394, UC-16, UC-19) : l'historique réel, relu par l'API, horloge avancée de jour en jour. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { HistoryEvent, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { dateTrails, trailItems } from '../../src/core/whatif/trend-history';
import { performProjectCopy, type CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { ROADMAP_METHOD_KEY, roadmapMethod } from '../fixtures/bao17/methods';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

let env: TestEnv;
let app: BackendApp;
let def: MethodDefinition;
let projectId: string;
const on = (day: string, hour = '10') => vi.setSystemTime(new Date(`${day}T${hour}:00:00`));
const make = (typeKey: string, title: string, fields: Record<string, string>) => app.call('items.create', { projectId, typeKey, title, fields });
const move = async (item: Item, date: string) => app.call('items.update', { id: item.id, rev: (await app.call('items.get', { id: item.id })).rev, fields: { date_jalon: date } });
const plan = (plannedEnd: string, previousPlannedEnd: string | null) => app.call('phases.plan', { projectId, phaseKey: 'cadrage', plannedEnd, previousPlannedEnd });

async function trails(of = projectId) {
  const items = await app.call('items.list', { projectId: of });
  const read = (kind: 'item' | 'project', entityIds: string[]): Promise<HistoryEvent[]> => app.call('history.list', { projectId: of, entityIds, kinds: [kind], limit: 1000 });
  const phases = (await app.call('phases.overview', { projectId: of })).phases;
  return dateTrails(def, items, await read('item', trailItems(def, items).map((i) => i.id)), phases, await read('project', [of]));
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  on('2026-03-02');
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  await app.call('methods.importDefinition', { definition: roadmapMethod() });
  projectId = (await app.call('projects.create', { name: 'Travaux', methodKey: ROADMAP_METHOD_KEY })).id;
  def = (await app.call('projects.get', { id: projectId })).method.definition;
});
afterEach(() => {
  vi.useRealTimers();
  env.cleanup();
});

it('le glissement d’un jalon et d’une étape se lit sans aucune référence', async () => {
  const j = await make('jalon', 'Réception', { date_jalon: '2026-06-01' });
  const held = await make('jalon', 'Ouverture', { date_jalon: '2026-05-04' });
  await plan('2026-04-15', null);
  on('2026-03-10');
  await move(j, '2026-06-11');
  // Un essai annulé le jour même.
  await move(held, '2026-09-01');
  on('2026-03-10', '11');
  await move(held, '2026-05-04');
  on('2026-03-20');
  await move(j, '2026-06-08');
  await plan('2026-04-30', '2026-04-15');
  on('2026-04-02');
  await move(j, '2026-06-15');
  expect(await app.call('baselines.list', { projectId })).toEqual([]);
  const read = await trails();
  expect(read.map((t) => [t.key, t.steps[0]!.date, t.now, t.slip, t.reports, t.changedOn])).toEqual([
    ['phase:cadrage', '2026-04-15', '2026-04-30', 15, 1, '2026-03-20'],
    [j.id, '2026-06-01', '2026-06-15', 14, 2, '2026-03-10'],
    [held.id, '2026-05-04', '2026-05-04', 0, 0, null],
  ]);
});

it('une copie du projet repart de ses propres dates : le passé de l’original ne la suit pas', async () => {
  const j = await make('jalon', 'Réception', { date_jalon: '2026-06-01' });
  on('2026-03-10');
  await move(j, '2026-07-01');
  on('2026-04-01');
  const { refusal, result } = await performProjectCopy(app.call.bind(app) as unknown as CopyCall, { sourceId: projectId, name: 'Travaux bis', typeKeys: ['jalon'], dates: { mode: 'shift', days: 30 } }, await lotOf<CopyCall>(app));
  expect(refusal).toBeNull();
  const copied = await trails(result!.project!.id);
  expect(copied).toHaveLength(1);
  expect(copied[0]).toMatchObject({ slip: 0, reports: 0, changedOn: null, steps: [{ day: '2026-04-01' }] });
  expect((await trails())[0]).toMatchObject({ slip: 30, reports: 1 });
});
