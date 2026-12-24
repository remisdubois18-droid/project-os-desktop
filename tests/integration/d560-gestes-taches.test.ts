/** D-560, D-561 — gestes sur les tâches avec la vraie application : tout ou rien, éléments laissés de côté, motif demandé, « Annuler ». */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin';
import type { Atomic, CallFn } from '../../src/renderer/api/atomic';
import { fieldPatch, rolePatch, shiftDue } from '../../src/renderer/features/projects/tasks/list-edit';
import { changeParent, changeStatus, changeValues, deleteItems, doneTarget, stateByLabel, undoGesture, type GestureResult } from '../../src/renderer/features/projects/tasks/task-gestures';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

const def = simpleMethod as MethodDefinition;
let env: TestEnv;
let app: BackendApp;
let atomic: Atomic<CallFn>;
let projectId: string;
const make = (title: string, fields: Record<string, string> = {}) => app.call('items.create', { projectId, typeKey: 'action', title, fields });
const get = (i: Item) => app.call('items.get', { id: i.id });
const ok = (r: Awaited<ReturnType<typeof changeStatus>>): GestureResult => {
  if ('needsComment' in r) throw new Error('motif demandé');
  return r;
};

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Gestes' });
  projectId = (await app.call('projects.create', { name: 'Essai', methodKey: def.key })).id;
  atomic = (await lotOf<CallFn>(app)) as never;
});
afterEach(() => env.cleanup());

describe('valeurs', () => {
  it('décaler les échéances : celle qui n’en a pas est laissée de côté, « Annuler » remet les autres', async () => {
    const [a, b, c] = [await make('A', { echeance: '2026-12-30' }), await make('B'), await make('C', { echeance: '2027-01-04' })];
    const r = await changeValues(atomic, [a, b, c], shiftDue(def, 3));
    expect(r.changed.map((i) => i.fields.echeance)).toEqual(['2027-01-02', '2027-01-07']);
    expect(r.skipped).toEqual([{ ref: b.ref, why: 'n’a pas d’échéance' }]);
    // Une valeur changée depuis n'est pas écrasée.
    const now = await get(c);
    await app.call('items.update', { id: c.id, rev: now.rev, fields: { echeance: '2027-02-01' } });
    const back = await undoGesture(atomic, r.undo!);
    expect(back).toEqual({ restored: 1, skipped: [{ ref: c.ref, why: 'a changé depuis' }] });
    expect([(await get(a)).fields.echeance, (await get(c)).fields.echeance]).toEqual(['2026-12-30', '2027-02-01']);
  });
  it('coupé au milieu : rien n’est écrit', async () => {
    const [a, b] = [await make('A'), await make('B')];
    let n = 0;
    const failing = (await lotOf<CallFn>(app, { fail: (m) => m === 'items.update' && ++n === 2 })) as never as Atomic<CallFn>;
    await expect(changeValues(failing, [a, b], rolePatch(def, 'due', '2027-01-01'))).rejects.toBeTruthy();
    expect([(await get(a)).fields.echeance ?? null, (await get(b)).fields.echeance ?? null]).toEqual([null, null]);
  });
  it('même valeur : rien à faire, rien à annuler', async () => {
    const a = await make('A', { echeance: '2027-01-01' });
    expect(await changeValues(atomic, [a], fieldPatch(def, 'echeance', '2027-01-01'))).toMatchObject({ changed: [], undo: null });
    expect(await changeValues(atomic, [a], fieldPatch(def, 'inconnu', 'x'))).toMatchObject({ skipped: [{ why: 'n’a pas cette information' }] });
  });
});

describe('statut', () => {
  it('cocher termine, « Annuler » rend le statut d’avant, décocher rend le statut de départ', async () => {
    const a = await make('A');
    const done = ok(await changeStatus(atomic, def, [a], (i, o) => doneTarget(def, i, o, true)));
    expect(def.workflows.flatMap((w) => w.states).find((s) => s.key === done.changed[0]!.state)?.category).toBe('done');
    await undoGesture(atomic, done.undo!);
    expect((await get(a)).state).toBe(a.state);
    await changeStatus(atomic, def, [a], (i, o) => doneTarget(def, i, o, true));
    expect(ok(await changeStatus(atomic, def, [a], (i, o) => doneTarget(def, i, o, false))).changed[0]!.state).toBe(a.state);
  });
  it('mot inconnu du type : laissé de côté', async () => {
    const a = await make('A');
    expect(ok(await changeStatus(atomic, def, [a], stateByLabel(def, 'Inexistant'))).skipped).toHaveLength(1);
  });
});

describe('parent et corbeille', () => {
  it('ranger sous, annuler ; une boucle est refusée et rien n’est écrit', async () => {
    const [a, b, c] = [await make('A'), await make('B'), await make('C')];
    const r = await changeParent(atomic, [b, c], a.id);
    expect([(await get(b)).parentId, (await get(c)).parentId]).toEqual([a.id, a.id]);
    await expect(changeParent(atomic, [a], b.id)).rejects.toBeTruthy();
    await undoGesture(atomic, r.undo!);
    expect([(await get(b)).parentId ?? null, (await get(c)).parentId ?? null]).toEqual([null, null]);
  });
  it('supprimer puis restaurer', async () => {
    const [a, b] = [await make('A'), await make('B')];
    const r = await deleteItems(atomic, [a, b]);
    expect((await app.call('items.list', { projectId })).length).toBe(0);
    expect((await undoGesture(atomic, r.undo!)).restored).toBe(2);
    expect((await app.call('items.list', { projectId })).length).toBe(2);
  });
});
