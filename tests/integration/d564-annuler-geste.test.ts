/**
 * D-564 — « Annuler » d'un geste qui a terminé une tâche qui se répète (liste, Kanban) : le statut et l'action suivante reviennent ensemble,
 * dans un seul lot, et la tâche peut se terminer de nouveau. Contre la vraie application ; dates fixes.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { Atomic, CallFn } from '../../src/renderer/api/atomic';
import { runStatusRepeat, type StatusCall, type StatusUndoInfo } from '../../src/renderer/features/projects/status-repeat/status-repeat-run';
import { changeStatus, doneTarget, undoGesture, type TaskUndo } from '../../src/renderer/features/projects/tasks/task-gestures';
import { readButtonContext } from '../../src/renderer/features/projects/views/automation-run';
import { undoMove, type DoneMove } from '../../src/renderer/features/projects/views/move-undo';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

// Chemin calculé : ce fichier de l'écran tire les types du DOM, absents du projet node.
const SCREEN = '../../src/renderer/features/projects/status-repeat/status-repeat-screen';
type UndoWithGesture = (inBatch: CallFn, projectId: string, made: readonly (StatusUndoInfo | null)[]) => Promise<string[]>;

const RULE = { unit: 'month', every: 1, anchorDay: 10 } as const;
const DUE = '2026-03-10';
let env: TestEnv;
let app: BackendApp;
let atomic: Atomic<CallFn>;
let undoWithGesture: UndoWithGesture;
let projectId: string;
let def: MethodDefinition;

const direct: StatusCall = (m, p) => (app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
const get = (id: string) => app.call('items.get', { id });
const live = async () => (await app.call('items.list', { projectId })).filter((i) => !i.deletedAt).map((i) => i.id).sort();
const carrier = async (series: string) => (await app.call('automation.list', { projectId })).dueRepeats.find((r) => r.series === series)!.cardId;
const make = async (title: string): Promise<{ item: Item; series: string }> => {
  const item = await app.call('items.create', { projectId, typeKey: 'action', title, fields: { echeance: DUE } });
  const st = await app.call('automation.setDueRepeat', { projectId, itemId: item.id, rule: RULE });
  return { item, series: st.dueRepeats.find((r) => r.cardId === item.id)!.series };
};
/** Ce que fait l'écran quand le statut terminé est atteint. */
const advance = async (id: string, series: string): Promise<StatusUndoInfo> => {
  const ctx = await readButtonContext(direct, { projectId, viewKey: 'kanban', def, me: 'Moi' });
  const item = await get(id);
  const r = await atomic((c) => runStatusRepeat(c as unknown as StatusCall, { ctx, item, series, rule: RULE, today: DUE, station: 'poste-A' }));
  return { run: r.run!, nextId: r.next!.id, nextRef: r.next!.ref, nextRev: r.nextRev };
};
const check = async (items: Item[]): Promise<TaskUndo> => {
  const r = await changeStatus(atomic, def, items, (i, options) => doneTarget(def, i, options, true));
  if ('waiting' in r) throw new Error('motif demandé');
  return r.undo!;
};

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Répétition' });
  projectId = (await app.call('projects.create', { name: 'Essai', methodKey: 'builtin.simple' })).id;
  def = (await app.call('projects.get', { id: projectId })).method.definition as MethodDefinition;
  atomic = await lotOf<CallFn>(app);
  undoWithGesture = ((await import(SCREEN)) as { undoWithGesture: UndoWithGesture }).undoWithGesture;
});
afterEach(() => env.cleanup());

describe('liste', () => {
  const undo = (u: TaskUndo, made: ReadonlyMap<string, StatusUndoInfo>) =>
    atomic(async (c) => {
      const r = await undoGesture((fn) => fn(c), u);
      return { ...r, said: await undoWithGesture(c, projectId, r.restoredIds.map((id) => made.get(id) ?? null)) };
    });

  it('cocher, annuler, recocher : une action suivante et une seule, à chaque tour', async () => {
    const { item, series } = await make('Relevé');
    for (let turn = 1; turn <= 3; turn += 1) {
      const u = await check([await get(item.id)]);
      const made = await advance(item.id, series);
      expect(await live(), `tour ${turn}`).toEqual([item.id, made.nextId].sort());
      if (turn === 3) break;
      expect(await undo(u, new Map([[item.id, made]]))).toMatchObject({ restored: 1, said: [`L’action suivante ${made.nextRef} est dans la corbeille.`] });
      expect(await live()).toEqual([item.id]);
      expect(await get(item.id)).toMatchObject({ state: item.state });
      expect(await carrier(series)).toBe(item.id);
    }
  });

  it('plusieurs tâches d’un coup : une phrase pour toutes ; celle qui a changé depuis garde la sienne', async () => {
    const all = [await make('Un'), await make('Deux'), await make('Trois')];
    const u = await check(all.map((x) => x.item));
    const made = new Map<string, StatusUndoInfo>();
    for (const x of all) made.set(x.item.id, await advance(x.item.id, x.series));
    const next = await get(made.get(all[0]!.item.id)!.nextId);
    await app.call('items.update', { id: next.id, rev: next.rev, title: 'Un, en avance' });
    const r = await undo(u, made);
    expect(r.restored).toBe(3);
    expect(r.said).toHaveLength(2);
    expect(r.said[0]).toMatch(/^Les 2 actions suivantes sont dans la corbeille : [\w-]+, [\w-]+\.$/);
    expect(r.said[1]).toMatch(/^L’action suivante a été modifiée depuis sa création/);
    expect(await live()).toEqual([...all.map((x) => x.item.id), next.id].sort());
  });

  it('le statut ne revient pas (tâche rouverte puis reprise ailleurs) : l’action suivante reste', async () => {
    const { item, series } = await make('Relevé');
    const u = await check([item]);
    const made = await advance(item.id, series);
    const now = await get(item.id);
    await app.call('items.transition', { id: item.id, rev: now.rev, to: 'en_cours' });
    expect(await undo(u, new Map([[item.id, made]]))).toMatchObject({ restored: 0, said: [] });
    expect(await live()).toEqual([item.id, made.nextId].sort());
    expect(await carrier(series)).toBe(made.nextId);
  });
});

describe('Kanban', () => {
  it('terminer, Ctrl + Z, terminer de nouveau : l’action suivante part et revient avec le statut', async () => {
    const { item, series } = await make('Relevé');
    const { columns } = await app.call('board.get', { projectId, viewKey: 'kanban' });
    const at = (label: string) => columns.find((c) => c.label === label)!;
    for (let turn = 1; turn <= 2; turn += 1) {
      const before = await get(item.id);
      const done = await app.call('items.transition', { id: item.id, rev: before.rev, to: 'terminee' });
      await app.call('board.placeCard', { itemId: item.id, viewKey: 'kanban', columnId: at('Terminée').id });
      const made = await advance(item.id, series);
      const move: DoneMove = { viewKey: 'kanban', item: before, rawColumn: null, fromColumn: { key: at('À faire').id, label: 'À faire' }, toColumn: at('Terminée').id, rank: null, state: done.state, changes: [] };
      const said = await atomic(async (c) => ((await undoMove(move, (fn) => fn(c))) ? undoWithGesture(c, projectId, [made]) : null));
      expect(said, `tour ${turn}`).toEqual([`L’action suivante ${made.nextRef} est dans la corbeille.`]);
      expect(await live()).toEqual([item.id]);
      expect((await get(item.id)).state).toBe(before.state);
      expect(await carrier(series)).toBe(item.id);
    }
  });
});
