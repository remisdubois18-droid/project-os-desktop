/** D-635 : une date changée dans une liste, une fiche ou une carte dit quelles suivantes ne tiennent plus, et peut les repousser. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { calendarFor } from '../../src/core/domain/workcal-resolve';
import { calendarsOf } from '../../src/core/domain/workcal-resolve';
import { simpleMethod } from '../../src/core/methods/builtin';
import type { Atomic, CallFn } from '../../src/renderer/api/atomic';
import { undoChange, type GanttCall } from '../../src/renderer/features/projects/gantt/gantt-write';
import { lateSuccessors, pushSuccessors, touchesDates, type LateReads } from '../../src/renderer/features/projects/tasks/late-successors';
import { dueDaysFrom } from '../../src/renderer/features/projects/views/automation-run';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

const def = simpleMethod as MethodDefinition;
let env: TestEnv;
let app: BackendApp;
let atomic: Atomic<CallFn>;
let reads: LateReads;
let projectId: string;
const make = (title: string, echeance: string | null, more: Partial<{ parentId: string }> = {}) => app.call('items.create', { projectId, typeKey: 'action', title, fields: echeance ? { echeance } : {}, ...more });
const due = async (i: Item) => (await app.call('items.get', { id: i.id })).fields.echeance;
const move = async (i: Item, echeance: string) => app.call('items.update', { id: i.id, rev: (await app.call('items.get', { id: i.id })).rev, fields: { echeance } });
/** `succ` attend `pred`. */
const waits = (succ: Item, pred: Item) => app.call('links.create', { projectId, fromId: succ.id, toId: pred.id, kind: 'depends_on' });
const late = (...items: Item[]) => lateSuccessors(reads, projectId, def, items.map((i) => i.id));
const push = (...items: Item[]) => pushSuccessors(reads, atomic, projectId, def, items.map((i) => i.id));

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Suites' });
  projectId = (await app.call('projects.create', { name: 'P', methodKey: def.key })).id;
  atomic = (await lotOf<CallFn>(app)) as never;
  const calendars = calendarsOf(await app.call('workcal.get'));
  reads = { call: app.call.bind(app) as unknown as CallFn, dueDays: async () => dueDaysFrom(calendars, '2027-01-04'), team: async () => calendarFor(null, calendars) };
});
afterEach(() => env.cleanup());

describe('suivantes d’une date changée hors du planning (D-635)', () => {
  it('seules les dates du planning comptent', () => {
    expect(touchesDates(def, 'action', ['echeance'])).toBe(true);
    expect(touchesDates(def, 'action', ['responsable', 'priorite'])).toBe(false);
  });

  it('un lien tenu, ou aucun lien : rien à dire', async () => {
    const a = await make('A', '2027-01-05');
    const b = await make('B', '2027-01-08');
    expect(await late(a)).toEqual({ refs: [], why: null });
    await waits(b, a);
    expect(await late(a)).toEqual({ refs: [], why: null });
    expect(await late(b)).toEqual({ refs: [], why: null });
    expect(await push(a)).toMatchObject({ steps: [], failed: false });
  });

  it('dit la chaîne qui ne tient plus, la repousse en jours de travail, puis « Annuler » la remet', async () => {
    const [a, b, c] = [await make('A', '2027-01-05'), await make('B', '2027-01-06'), await make('C', '2027-01-07')];
    await waits(b, a);
    await waits(c, b);
    // Vendredi : la suivante passe au lundi, puis au mardi.
    await move(a, '2027-01-08');
    expect(await late(a)).toEqual({ refs: [b.ref, c.ref], why: null });
    expect([await due(b), await due(c)]).toEqual(['2027-01-06', '2027-01-07']);
    const r = await push(a);
    expect(r.failed).toBe(false);
    expect(r.text).toContain('2 éléments repoussés');
    expect([await due(b), await due(c)]).toEqual(['2027-01-11', '2027-01-12']);
    expect(await late(a)).toEqual({ refs: [], why: null });
    await undoChange(app.call.bind(app) as unknown as GanttCall, { kind: 'shift', steps: r.steps });
    expect([await due(a), await due(b), await due(c)]).toEqual(['2027-01-08', '2027-01-06', '2027-01-07']);
  });

  it('plusieurs éléments changés d’un coup : une suivante commune n’est repoussée qu’autant qu’il faut', async () => {
    const [a, b, c] = [await make('A', '2027-01-05'), await make('B', '2027-01-05'), await make('C', '2027-01-06')];
    await waits(c, a);
    await waits(c, b);
    await move(a, '2027-01-12');
    await move(b, '2027-01-13');
    expect((await late(a, b)).refs).toEqual([c.ref]);
    await push(a, b);
    expect(await due(c)).toBe('2027-01-14');
  });

  it('un lien posé sur un parent vaut pour son sous-élément', async () => {
    const parent = await make('Parent', '2027-01-05');
    const child = await make('Enfant', '2027-01-05', { parentId: parent.id });
    const next = await make('Suite', '2027-01-06');
    await waits(next, parent);
    await move(child, '2027-01-07');
    expect((await late(child)).refs).toEqual([next.ref]);
  });

  it('un refus en route n’écrit rien', async () => {
    const [a, b, c] = [await make('A', '2027-01-05'), await make('B', '2027-01-06'), await make('C', '2027-01-07')];
    await waits(b, a);
    await waits(c, b);
    await move(a, '2027-01-08');
    const refusing: Atomic<CallFn> = (fn) => atomic((inner) => fn(((method: string, params: { id?: string }) => (method === 'items.update' && params.id === c.id ? Promise.reject(new Error('refusé')) : (inner as never as (m: string, p: unknown) => Promise<unknown>)(method, params))) as never));
    const r = await pushSuccessors(reads, refusing, projectId, def, [a.id]);
    expect(r).toMatchObject({ failed: true, steps: [] });
    expect([await due(b), await due(c)]).toEqual(['2027-01-06', '2027-01-07']);
  });
});
