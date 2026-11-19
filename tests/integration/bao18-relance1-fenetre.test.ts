/**
 * BAO-18, relance 1 — « Annuler » depuis la fenêtre « Automatisations… » sur une action à statuts, contre le vrai module. Preuves : après la suite, l'action
 * suivante est encore à la version de création (`CREATED_REV`) ; l'exécution est reconnue comme celle d'une action à statuts (`isStatusRun`), une carte sans
 * statuts ne l'est pas ; l'annulation avec `CREATED_REV` met l'action suivante à la corbeille, jamais aux archives ; refusée si l'action a changé.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { readButtonContext, type RunCall } from '../../src/renderer/features/projects/views/automation-run';
import { createdNextOf, CREATED_REV, isStatusRun, runStatusRepeat, undoStatusRepeat, type StatusRepeatRights } from '../../src/renderer/features/projects/status-repeat/status-repeat-run';
import { testEnv, type TestEnv } from '../helpers/backend';

const RULE = { unit: 'month', every: 1, anchorDay: 10 } as const;
const RIGHTS: StatusRepeatRights = { readLabels: true, readChecklist: true, attachLabels: true, addEntries: true, addLists: true, placeCard: true, reorder: true, create: true, press: true };
const READ = { labels: true, done: true, templates: false };
let env: TestEnv;
afterEach(() => env?.cleanup());
const callOf = (app: BackendApp): RunCall => (m, p) => (app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);

async function advanced() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const projectId = (await app.call('projects.create', { name: 'Actions', methodKey: 'builtin.blank' })).id;
  const action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Relevé mensuel', fields: { echeance: '2026-03-10' } });
  const label = (await app.call('label.create', { projectId, name: 'Mensuel', color: 'bleu' })).labels.find((l) => l.name === 'Mensuel')!;
  await app.call('label.attach', { itemId: action.id, labelId: label.id });
  await app.call('checklist.add', { itemId: action.id, text: 'Relever les compteurs' });
  const series = (await app.call('automation.setDueRepeat', { projectId, itemId: action.id, rule: RULE })).dueRepeats[0]!.series;
  const def = (await app.call('projects.get', { id: projectId })).method.definition as MethodDefinition;
  const it0 = await app.call('items.get', { id: action.id });
  await app.call('items.transition', { id: action.id, rev: it0.rev, to: 'fait' });
  const ctx = await readButtonContext(callOf(app), { projectId, viewKey: 'kanban', def, me: 'Moi', read: READ });
  const r = await runStatusRepeat(callOf(app), { ctx, item: await app.call('items.get', { id: action.id }), series, rule: RULE, today: '2026-03-10', station: 'poste-A', rights: RIGHTS });
  const run = (await app.call('automation.list', { projectId })).runs[0]!;
  return { app, projectId, action, def, r, run };
}

describe('BAO-18 relance 1 : « Annuler » depuis la fenêtre « Automatisations… »', () => {
  it('l’action suivante est à la version de création après la suite ; l’exécution est reconnue ; la corbeille, jamais les archives', async () => {
    const { app, projectId, action, def, r, run } = await advanced();
    expect(r.status).toBe('done');
    expect(r.nextRev).toBe(CREATED_REV);
    expect(createdNextOf(run)).toBe(r.next!.id);
    const items = await app.call('items.list', { projectId });
    expect(isStatusRun(def, items, run)).toBe(true);
    // Une exécution dont la carte n'est pas lisible n'est pas prise pour une action à statuts sur une supposition.
    expect(isStatusRun(def, [], run)).toBe(false);
    const out = await undoStatusRepeat(callOf(app), { projectId, run, nextId: createdNextOf(run)!, nextRev: CREATED_REV, state: await app.call('automation.list', { projectId }), rights: { trash: true, press: true } });
    expect(out).toMatchObject({ ok: true, trashed: true });
    expect((await app.call('items.get', { id: r.next!.id })).deletedAt).not.toBeNull();
    expect((await app.call('board.getArchive', { projectId, viewKey: 'kanban' })).cards).toEqual([]);
    expect((await app.call('items.get', { id: action.id })).state).toBe('fait');
    expect((await app.call('automation.list', { projectId })).runs[0]!.status).toBe('undone');
  });

  it('l’action suivante a changé depuis sa création : refusé, rien n’est écrit', async () => {
    const { app, projectId, r, run } = await advanced();
    const n = await app.call('items.get', { id: r.next!.id });
    await app.call('items.update', { id: n.id, rev: n.rev, title: 'Relevé de mars' });
    const out = await undoStatusRepeat(callOf(app), { projectId, run, nextId: n.id, nextRev: CREATED_REV, state: await app.call('automation.list', { projectId }), rights: { trash: true, press: true } });
    expect(out.ok).toBe(false);
    expect((await app.call('items.get', { id: n.id })).deletedAt).toBeNull();
    expect((await app.call('automation.list', { projectId })).runs[0]!.status).toBe('done');
  });

  it('une carte sans statuts (Tableau libre) n’est pas une action à statuts : la fenêtre garde l’annulation de T11b', async () => {
    const { def, run } = await advanced();
    const free = structuredClone(def);
    for (const t of free.objectTypes) delete (t as { workflow?: unknown }).workflow;
    expect(isStatusRun(free, [{ id: run.cardId!, typeKey: 'action' }], run)).toBe(false);
    expect(isStatusRun(def, [{ id: run.cardId!, typeKey: 'action' }], { ...run, sourceKind: 'button' })).toBe(false);
  });
});
