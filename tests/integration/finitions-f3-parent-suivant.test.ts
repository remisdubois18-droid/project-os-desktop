/**
 * FINITIONS-D280 F3, point 1 (BAO-18-D4 ; UC-16, UC-36) — l'action suivante d'une action à statuts reprend l'élément parent de l'action terminée
 * (sous-tâches de BAO-2). Parent supprimé entre-temps : `items.create` est refusé en `VALIDATION` sur `parentId` ; un seul second `items.create`, sans
 * parent, crée l'action à la racine, et le résultat le dit (`parentDropped`). La suite est rejouée contre le vrai module. Dates fixes.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { readButtonContext, type RunCall } from '../../src/renderer/features/projects/views/automation-run';
import { runStatusRepeat, type StatusRepeatRights } from '../../src/renderer/features/projects/status-repeat/status-repeat-run';
import { testEnv, type TestEnv } from '../helpers/backend';

const RULE = { unit: 'month', every: 1, anchorDay: 10 } as const;
const RIGHTS: StatusRepeatRights = { readLabels: true, readChecklist: true, attachLabels: true, addEntries: true, addLists: true, placeCard: true, reorder: true, create: true, press: true };
const READ = { labels: true, done: true, templates: false };
let env: TestEnv;
afterEach(() => env?.cleanup());

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const projectId = (await app.call('projects.create', { name: 'Actions', methodKey: 'builtin.blank' })).id;
  const parent = await app.call('items.create', { projectId, typeKey: 'action', title: 'Lot compteurs' });
  const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Relevé mensuel', fields: { echeance: '2026-03-10' }, parentId: parent.id });
  const series = (await app.call('automation.setDueRepeat', { projectId, itemId: action.id, rule: RULE })).dueRepeats[0]!.series;
  const def = (await app.call('projects.get', { id: projectId })).method.definition as MethodDefinition;
  const done = await app.call('items.get', { id: action.id });
  await app.call('items.transition', { id: done.id, rev: done.rev, to: 'fait' });
  return { app, projectId, parent, action, series, def };
}

/** Appel du vrai module, avec le relevé des `items.create` (paramètres envoyés). */
const recorder = (app: BackendApp) => {
  const creates: Record<string, unknown>[] = [];
  const call: RunCall = (m, p) => {
    if (m === 'items.create') creates.push({ ...(p as Record<string, unknown>) });
    return (app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
  };
  return { call, creates };
};

const advance = async (app: BackendApp, call: RunCall, projectId: string, def: MethodDefinition, id: string, series: string) =>
  runStatusRepeat(call, { ctx: await readButtonContext(call, { projectId, viewKey: 'kanban', def, me: 'Moi', read: READ }), item: await app.call('items.get', { id }), series, rule: RULE, today: '2026-03-10', station: 'poste-A', rights: RIGHTS });

describe('F3 point 1 : l’action suivante reprend l’élément parent', () => {
  it('sous-tâche terminée : l’action suivante est une sous-tâche du même parent, en un seul items.create', async () => {
    const { app, projectId, parent, action, series, def } = await setup();
    const { call, creates } = recorder(app);
    const r = await advance(app, call, projectId, def, action.id, series);
    expect(r).toMatchObject({ started: true, status: 'done', parentDropped: false, failures: [] });
    expect(creates.map((c) => c.parentId)).toEqual([parent.id]);
    expect((await app.call('items.get', { id: r.next!.id })).parentId).toBe(parent.id);
  });

  it('parent supprimé entre-temps : refus VALIDATION sur parentId, un seul second items.create sans parent, action à la racine, et le résultat le dit', async () => {
    const { app, projectId, parent, action, series, def } = await setup();
    const p = await app.call('items.get', { id: parent.id });
    await app.call('items.delete', { id: p.id, rev: p.rev });
    const { call, creates } = recorder(app);
    const r = await advance(app, call, projectId, def, action.id, series);
    expect(r).toMatchObject({ started: true, status: 'done', parentDropped: true, failures: [] });
    expect(creates.map((c) => c.parentId)).toEqual([parent.id, undefined]);
    expect(creates.map((c) => 'parentId' in c)).toEqual([true, false]);
    const next = await app.call('items.get', { id: r.next!.id });
    expect(next.parentId).toBeUndefined();
    expect(next.fields.echeance).toBe('2026-04-10');
  });

  it('action sans parent : aucun parentId envoyé, rien ne change', async () => {
    const { app, projectId, action, series, def } = await setup();
    const a = await app.call('items.get', { id: action.id });
    await app.call('items.setParent', { id: a.id, parentId: null });
    const { call, creates } = recorder(app);
    const r = await advance(app, call, projectId, def, action.id, series);
    expect(r).toMatchObject({ started: true, status: 'done', parentDropped: false });
    expect(creates.map((c) => 'parentId' in c)).toEqual([false]);
  });
});
