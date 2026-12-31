/** D-1565 : plusieurs heures posées dans un seul lot, tout ou rien. */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
});
afterEach(() => env.cleanup());

const DAY = '2026-12-24';
const starts = async () => (await app.call('myday.get')).entries.map((e) => e.start);

it('une ligne changée entre-temps : aucune ne bouge ; sinon toutes prennent leur heure', async () => {
  const from = { day: DAY, start: null, minutes: 30 };
  const ids: string[] = [];
  for (const title of ['Un', 'Deux']) ids.push((await app.call('myday.addTask', { title, dueOn: null, high: false, minutes: 30, day: DAY })).id);
  const set = (i: number, start: string, batch: string, before: { day: string; start: string | null; minutes: number } = from) => app.invoke('myday.setTime', { kind: 'own', id: ids[i], day: DAY, start, minutes: 30, from: before }, { batch });

  const { id: lost } = await app.call('batch.begin', {});
  expect((await set(0, '09:00', lost)).ok).toBe(true);
  expect(await set(1, '09:30', lost, { ...from, start: '08:00' })).toMatchObject({ ok: false, error: { code: 'CONFLICT' } });
  await app.invoke('batch.abort', { id: lost }, { batch: lost });
  expect(await starts()).toEqual([null, null]);

  const { id: kept } = await app.call('batch.begin', {});
  await set(0, '09:00', kept);
  await set(1, '09:30', kept);
  await app.invoke('batch.commit', { id: kept }, { batch: kept });
  expect(await starts()).toEqual(['09:00', '09:30']);
});
