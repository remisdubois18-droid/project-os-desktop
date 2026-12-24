/**
 * D-564 (mots-5) — l'action suivante est « À faire » : elle ne se range pas dans la colonne du statut terminé, et l'Historique ne le dit pas.
 * Contre la vraie application ; dates fixes.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { runStatusRepeat, type StatusCall } from '../../src/renderer/features/projects/status-repeat/status-repeat-run';
import { readButtonContext } from '../../src/renderer/features/projects/views/automation-run';
import { testEnv, type TestEnv } from '../helpers/backend';

const RULE = { unit: 'month', every: 1, anchorDay: 10 } as const;
let env: TestEnv;
let app: BackendApp;
let projectId: string;
const call: StatusCall = (m, p) => (app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
const board = () => app.call('board.get', { projectId, viewKey: 'kanban' });
const columnOf = async (id: string) => (await board()).placements.find((p) => p.itemId === id)?.columnId ?? null;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Rangement' });
  projectId = (await app.call('projects.create', { name: 'Essai', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

/** Range l'action dans la colonne, la termine, crée la suivante. */
async function advanceFrom(columnId: string): Promise<string> {
  const def = (await app.call('projects.get', { id: projectId })).method.definition as MethodDefinition;
  const item = await app.call('items.create', { projectId, typeKey: 'action', title: 'Relevé', fields: { echeance: '2026-03-10' } });
  const series = (await app.call('automation.setDueRepeat', { projectId, itemId: item.id, rule: RULE })).dueRepeats[0]!.series;
  const done = await app.call('items.transition', { id: item.id, rev: item.rev, to: 'terminee' });
  await app.call('board.placeCard', { itemId: item.id, viewKey: 'kanban', columnId });
  const ctx = await readButtonContext(call, { projectId, viewKey: 'kanban', def, me: 'Moi' });
  const r = await runStatusRepeat(call, { ctx, item: done, series, rule: RULE, today: '2026-03-10', station: 'p' });
  expect(r).toMatchObject({ status: 'done', failures: [], next: { state: 'a_faire' } });
  return r.next!.id;
}
const statusColumn = async (state: string) => (await board()).statusColumns!.find((c) => c.stateKey === state)!.columnId;

for (const follows of [true, false]) {
  it(`terminée dans sa colonne, ${follows ? 'le statut suit la colonne' : 'le tableau est un rangement'} : la suivante va dans la colonne « À faire »`, async () => {
    if (!follows) await app.call('board.setStatusChoice', { projectId, followsStatus: false });
    const next = await advanceFrom(await statusColumn('terminee'));
    expect(await columnOf(next)).toBe(await statusColumn('a_faire'));
    const said = (await app.call('history.list', { projectId, limit: 200 })).filter((e) => e.entityId === next).map((e) => (e.data as { summary?: string } | null)?.summary ?? '');
    expect(said.join(' ')).not.toContain('« Terminée »');
  });
}

it('rangée dans une colonne libre : la suivante la rejoint, sous elle', async () => {
  const free = (await app.call('board.createColumn', { projectId, viewKey: 'kanban', label: 'Entretien', rank: 'zz' })).columns.find((c) => c.label === 'Entretien')!.id;
  expect(await columnOf(await advanceFrom(free))).toBe(free);
});
