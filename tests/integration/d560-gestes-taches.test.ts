/** D-560, D-561 — gestes sur les tâches avec la vraie application : tout ou rien, éléments laissés de côté, motif demandé, « Annuler ». */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin';
import type { Atomic, CallFn } from '../../src/renderer/api/atomic';
import { cellPatch, dueShifted, fieldPatch, rolePatch, shiftDue } from '../../src/renderer/features/projects/tasks/list-edit';
import { changeParent, changeStatus, changeValues, deleteItems, doneTarget, setLabel, stateByLabel, undoGesture, type GestureResult } from '../../src/renderer/features/projects/tasks/task-gestures';
import { planNextAction } from '../../src/core/domain/status-repeat';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

// Chemin calculé : le client de l'écran tire les types du DOM, absents du projet node.
const CLIENT = '../../src/renderer/api/client';
const def = simpleMethod as MethodDefinition;
let env: TestEnv;
let app: BackendApp;
let atomic: Atomic<CallFn>;
let projectId: string;
const make = (title: string, fields: Record<string, string> = {}) => app.call('items.create', { projectId, typeKey: 'action', title, fields });
const get = (i: Item) => app.call('items.get', { id: i.id });
const ok = (r: Awaited<ReturnType<typeof changeStatus>>): GestureResult => {
  if ('waiting' in r) throw new Error('motif demandé');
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
    expect(back).toMatchObject({ restored: 1, skipped: [{ ref: c.ref, why: 'a changé depuis' }] });
    expect([(await get(a)).fields.echeance, (await get(c)).fields.echeance]).toEqual(['2026-12-30', '2027-02-01']);
  });
  it('coupé au milieu : rien n’est écrit', async () => {
    const [a, b] = [await make('A'), await make('B')];
    const failing = (await lotOf<CallFn>(app, { cut: true })) as never as Atomic<CallFn>;
    await expect(changeValues(failing, [a, b], rolePatch(def, 'due', '2027-01-01'))).rejects.toBeTruthy();
    expect([(await get(a)).fields.echeance ?? null, (await get(b)).fields.echeance ?? null]).toEqual([null, null]);
  });
  it('même valeur : rien à faire, rien à annuler', async () => {
    const a = await make('A', { echeance: '2027-01-01' });
    expect(await changeValues(atomic, [a], fieldPatch(def, 'echeance', '2027-01-01'))).toMatchObject({ changed: [], undo: null });
    expect(await changeValues(atomic, [a], fieldPatch(def, 'inconnu', 'x'))).toMatchObject({ skipped: [{ why: 'n’a pas cette information' }] });
  });
});

describe('relecture : rien de perdu, rien d’écrasé', () => {
  it('une case ouverte avant un autre changement ne l’écrase pas', async () => {
    const a = await make('A', { echeance: '2027-01-01' });
    const typed = cellPatch(def, 'echeance', '2027-01-09', '2027-01-01');
    await app.call('items.update', { id: a.id, rev: a.rev, fields: { echeance: '2027-03-01' } });
    expect(await changeValues(atomic, [a], typed)).toMatchObject({ changed: [], skipped: [{ why: 'a changé depuis' }], undo: null });
    expect((await get(a)).fields.echeance).toBe('2027-03-01');
  });
  it('« Annuler » compare à ce qui est gardé, pas à ce qui a été tapé', async () => {
    const a = await make('A', { responsable: 'Camille' });
    const r = await changeValues(atomic, [a], fieldPatch(def, 'responsable', '  Dominique  '));
    expect(await undoGesture(atomic, r.undo!)).toMatchObject({ restored: 1, skipped: [] });
    expect((await get(a)).fields.responsable).toBe('Camille');
  });
  it('un élément refusé est laissé de côté, les autres sont faits', async () => {
    const [a, b, c] = [await make('A'), await make('B'), await make('C')];
    await app.call('items.setParent', { id: b.id, parentId: a.id });
    // Ranger A sous B ferait une boucle ; C, lui, peut y aller.
    const r = await changeParent(atomic, [a, c], b.id);
    expect(r.changed.map((i) => i.id)).toEqual([c.id]);
    expect(r.skipped.map((s) => s.ref)).toEqual([a.ref]);
    expect((await get(a)).parentId ?? null).toBeNull();
  });
  it('échéance avant le début : la vraie raison, champ par champ, et les autres sont décalés', async () => {
    const [a, b] = [await make('A', { debut: '2026-12-28', echeance: '2026-12-30' }), await make('B', { echeance: '2026-12-30' })];
    // L'erreur telle que l'écran la reçoit : la classe du client, qui lit le détail.
    const { ApiError } = (await import(CLIENT)) as { ApiError: new (code: string, message: string, details?: unknown) => Error };
    const asScreen: Atomic<CallFn> = (fn) =>
      atomic((c) =>
        fn(((m: never, p: never) =>
          (c as (m: never, p: never) => Promise<unknown>)(m, p).catch((e: { code: string; message: string; details?: unknown }) => {
            throw new ApiError(e.code, e.message, e.details);
          })) as unknown as CallFn),
      );
    const r = await changeValues(asScreen, [a, b], shiftDue(def, -6));
    expect(r.changed.map((i) => i.id)).toEqual([b.id]);
    expect(r.skipped).toEqual([{ ref: a.ref, why: expect.stringMatching(/début/i) }]);
    expect(dueShifted(-6)).toBe('échéance avancée de 6 jours');
    expect(dueShifted(1)).toBe('échéance repoussée de 1 jour');
  });
  it('un statut changé ailleurs n’est pas écrasé par la case restée ouverte', async () => {
    const a = await make('A');
    const label = (key: string | null | undefined) => def.workflows.flatMap((w) => w.states).find((s) => s.key === key)!.label;
    const moved = await app.call('items.transition', { id: a.id, rev: a.rev, to: 'en_cours' });
    const r = await changeStatus(atomic, def, [a], stateByLabel(def, label('terminee'), label(a.state)));
    expect(r).toMatchObject({ changed: [], skipped: [{ why: 'a changé depuis' }] });
    expect((await get(a)).state).toBe(moved.state);
  });
  it('« Annuler » : un ancien parent disparu ne retient pas les autres', async () => {
    const [p, q, a, b] = [await make('P'), await make('Q'), await make('A'), await make('B')];
    await app.call('items.setParent', { id: a.id, parentId: p.id });
    const r = await changeParent(atomic, [a, b], q.id);
    const old = await get(p);
    await app.call('items.delete', { id: p.id, rev: old.rev });
    const back = await undoGesture(atomic, r.undo!);
    expect(back).toMatchObject({ restored: 1, skipped: [{ ref: a.ref }] });
    expect((await get(b)).parentId ?? null).toBeNull();
  });
  it('étiqueter 501 éléments passe en deux poses du même lot', async () => {
    const sizes: number[] = [];
    const call = (async (_m: string, p: { itemIds: string[] }) => (sizes.push(p.itemIds.length), { changedIds: p.itemIds })) as unknown as CallFn;
    const ids = Array.from({ length: 501 }, (_, i) => `i${i}`);
    expect(await setLabel(call, projectId, 'l', ids, true)).toHaveLength(501);
    expect(sizes).toEqual([500, 1]);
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
    expect(await changeParent(atomic, [a], b.id)).toMatchObject({ changed: [], undo: null, skipped: [{ ref: a.ref }] });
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

describe('cadences fines (D-564)', () => {
  it('« toutes les semaines, le lundi et le jeudi » se règle, se relit et se change sans changer de façon de compter', async () => {
    const a = await make('Point', { echeance: '2026-12-24' });
    const set = (rule: { unit: 'weekdays' | 'monthday' | 'year' | 'week'; every: number; anchorDay: number }) => app.call('automation.setDueRepeat', { projectId, itemId: a.id, rule });
    expect((await set({ unit: 'weekdays', every: 1, anchorDay: 0b1001 })).dueRepeats).toMatchObject([{ unit: 'weekdays', every: 1, anchorDay: 9, paused: false }]);
    expect((await set({ unit: 'monthday', every: 1, anchorDay: 22 })).dueRepeats).toMatchObject([{ unit: 'monthday', anchorDay: 22 }]);
    expect((await set({ unit: 'year', every: 1, anchorDay: 24 })).dueRepeats).toMatchObject([{ unit: 'year', anchorDay: 24 }]);
    await expect(set({ unit: 'week', every: 1, anchorDay: 99 })).rejects.toThrow('Le jour du mois va de 1 à 31.');
    await expect(set({ unit: 'monthday', every: 1, anchorDay: 60 })).rejects.toThrow('Choisissez un rang');
    // Terminer crée l'action suivante à la bonne date : même calcul que l'écran.
    await set({ unit: 'weekdays', every: 1, anchorDay: 0b1001 });
    const { dueRepeats } = await app.call('automation.list', { projectId });
    expect(planNextAction(def, a, dueRepeats[0]!, '2026-12-24')).toMatchObject({ ok: true, due: '2026-12-28', skipped: 0 });
  });
});
