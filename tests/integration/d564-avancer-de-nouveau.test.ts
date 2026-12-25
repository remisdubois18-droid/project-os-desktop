/**
 * D-564 — une action qui se répète avance, s'annule et avance de nouveau, sans être perdue ni doublée. La suite de l'écran contre la vraie
 * application, dans le lot de l'écran. Dates fixes.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { offerNextAction } from '../../src/core/domain/status-repeat';
import type { Atomic } from '../../src/renderer/api/atomic';
import { runStatusRepeat, undoStatusRepeat, type StatusCall, type StatusRepeatResult } from '../../src/renderer/features/projects/status-repeat/status-repeat-run';
import { readButtonContext } from '../../src/renderer/features/projects/views/automation-run';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

const RULE = { unit: 'month', every: 1, anchorDay: 10 } as const;
const DUE = '2026-03-10';
let env: TestEnv;
let app: BackendApp;
let atomic: Atomic<StatusCall>;
let projectId: string;
let def: MethodDefinition;
let action: Item;
let series: string;

const direct: StatusCall = (m, p) => (app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);
const get = (id: string) => app.call('items.get', { id });
const state = () => app.call('automation.list', { projectId });
const go = async (id: string, to: string) => app.call('items.transition', { id, rev: (await get(id)).rev, to });
const live = async () => (await app.call('items.list', { projectId })).filter((i) => i.title === action.title && !i.deletedAt).map((i) => i.id);
const advance = async (id = action.id, run: Atomic<StatusCall> = atomic): Promise<StatusRepeatResult> => {
  const ctx = await readButtonContext(direct, { projectId, viewKey: 'kanban', def, me: 'Moi' });
  const item = await get(id);
  return run((c) => runStatusRepeat(c, { ctx, item, series, rule: RULE, today: DUE, station: 'poste-A' }));
};
const undo = async (r: StatusRepeatResult) => {
  const now = await state();
  return atomic((c) => undoStatusRepeat(c, { projectId, run: r.run!, nextId: r.next!.id, nextRev: r.nextRev, state: now }));
};
const offered = async () => {
  const now = await state();
  return offerNextAction({ def, item: await get(action.id), repeat: now.dueRepeats.find((r) => r.cardId === action.id) ?? null, occurrences: now.dueOccurrences, runs: now.runs });
};

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Répétition' });
  projectId = (await app.call('projects.create', { name: 'Essai', methodKey: 'builtin.blank' })).id;
  def = (await app.call('projects.get', { id: projectId })).method.definition as MethodDefinition;
  action = await app.call('items.create', { projectId, typeKey: 'action', title: 'Relevé mensuel', fields: { echeance: DUE } });
  series = (await app.call('automation.setDueRepeat', { projectId, itemId: action.id, rule: RULE })).dueRepeats[0]!.series;
  atomic = await lotOf<StatusCall>(app);
});
afterEach(() => env.cleanup());

describe('terminer, annuler, terminer de nouveau', () => {
  it('chaque tour crée une action suivante, et une seule reste', async () => {
    const seen = new Set<string>();
    for (let turn = 1; turn <= 4; turn += 1) {
      await go(action.id, 'fait');
      const r = await advance();
      expect(r, `tour ${turn}`).toMatchObject({ started: true, status: 'done', nextDue: '2026-04-10', refusal: null });
      seen.add(r.next!.id);
      expect((await live()).sort()).toEqual([action.id, r.next!.id].sort());
      expect((await state()).dueRepeats).toMatchObject([{ series, cardId: r.next!.id }]);
      if (turn === 4) break;
      expect(await undo(r)).toMatchObject({ ok: true });
      await go(action.id, 'a_faire');
      expect(await live()).toEqual([action.id]);
    }
    expect(seen.size).toBe(4);
    // La date reste une date pour les écrans : « Mois précédents », exécutions récentes.
    const end = await state();
    expect(new Set([...end.dueOccurrences.map((o) => o.dueOn), ...end.runs.map((r) => r.occurrenceOn)])).toEqual(new Set([DUE]));
    expect(end.dueOccurrences.filter((o) => !o.undone)).toHaveLength(1);
  });

  it('après « Annuler la suivante », l’action reste terminée et la fiche propose de nouveau « Créer l’action suivante »', async () => {
    await go(action.id, 'fait');
    expect(await offered()).toBe(true);
    const r = await advance();
    expect(await offered()).toBe(false);
    await undo(r);
    expect((await get(action.id)).state).toBe('fait');
    expect(await offered()).toBe(true);
    const again = await advance();
    expect(again.status).toBe('done');
    expect((await live()).sort()).toEqual([action.id, again.next!.id].sort());
    expect(await offered()).toBe(false);
  });

  it('annuler deux fois : la seconde ne fait rien et le dit', async () => {
    await go(action.id, 'fait');
    const r = await advance();
    await undo(r);
    const before = await get(r.next!.id);
    expect(await undo(r)).toEqual({ ok: false, why: 'L’action suivante a déjà été annulée.', trashed: false });
    expect(await get(r.next!.id)).toEqual(before);
    // Même après une nouvelle avance : l'ancienne annulation ne touche pas la nouvelle action suivante.
    const again = await advance();
    expect(await undo(r)).toMatchObject({ ok: false, trashed: false });
    expect((await live()).sort()).toEqual([action.id, again.next!.id].sort());
    expect((await state()).dueRepeats[0]!.cardId).toBe(again.next!.id);
  });

  it('l’action suivante restaurée reprend sa place : elle n’est pas doublée, et « Annuler » la laisse', async () => {
    await go(action.id, 'fait');
    const r = await advance();
    await undo(r);
    const binned = await get(r.next!.id);
    await app.call('items.restore', { id: binned.id, rev: binned.rev });
    const again = await advance();
    expect(again).toMatchObject({ started: true, status: 'done', reused: true, next: { id: r.next!.id } });
    expect((await live()).sort()).toEqual([action.id, r.next!.id].sort());
    expect((await state()).dueRepeats[0]!.cardId).toBe(r.next!.id);
    // La personne l'avait remise elle-même : annuler rend la répétition à l'action terminée, sans la jeter.
    expect(await undo(again)).toEqual({ ok: true, why: null, trashed: false });
    expect((await live()).sort()).toEqual([action.id, r.next!.id].sort());
    expect((await state()).dueRepeats[0]!.cardId).toBe(action.id);
  });

  it('l’action suivante restaurée puis terminée : une autre prend la suite', async () => {
    await go(action.id, 'fait');
    const r = await advance();
    await undo(r);
    const binned = await get(r.next!.id);
    await app.call('items.restore', { id: binned.id, rev: binned.rev });
    await go(binned.id, 'fait');
    const again = await advance();
    expect(again.status).toBe('done');
    expect(again.next!.id).not.toBe(binned.id);
    expect((await get(again.next!.id)).state).toBe('a_faire');
  });

  it('l’action suivante restaurée, puis réglée pour se répéter seule : elle garde sa répétition, une autre prend la suite', async () => {
    await go(action.id, 'fait');
    const r = await advance();
    await undo(r);
    const binned = await get(r.next!.id);
    await app.call('items.restore', { id: binned.id, rev: binned.rev });
    await app.call('automation.setDueRepeat', { projectId, itemId: binned.id, rule: RULE });
    const again = await advance();
    expect(again.status).toBe('done');
    expect(new Set((await state()).dueRepeats.map((x) => x.cardId))).toEqual(new Set([binned.id, again.next!.id]));
  });

  it('l’action suivante effacée pour de bon après l’annulation : une autre se crée', async () => {
    await go(action.id, 'fait');
    const r = await advance();
    await undo(r);
    await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id: r.next!.id }] });
    const again = await advance();
    expect(again).toMatchObject({ status: 'done' });
    expect((await live()).sort()).toEqual([action.id, again.next!.id].sort());
  });

  it('l’action suivante déjà mise à la corbeille à la main : « Annuler » rend la répétition au lieu de la perdre', async () => {
    await go(action.id, 'fait');
    const r = await advance();
    const next = await get(r.next!.id);
    await app.call('items.delete', { id: next.id, rev: next.rev });
    expect(await undo(r)).toEqual({ ok: true, why: null, trashed: true });
    expect((await state()).dueRepeats[0]!.cardId).toBe(action.id);
    expect((await advance()).status).toBe('done');
    expect(await live()).toHaveLength(2);
  });

  it('création refusée en route : rien n’est créé, et l’échéance peut avancer ensuite', async () => {
    await go(action.id, 'fait');
    const stopped = await advance(action.id, await lotOf<StatusCall>(app, { fail: (m) => m === 'items.create' }));
    expect(stopped).toMatchObject({ started: true, status: 'partial', next: null });
    expect(await live()).toEqual([action.id]);
    expect(await offered()).toBe(true);
    expect((await advance()).status).toBe('done');
    expect(await live()).toHaveLength(2);
  });

  it('l’action suivante terminée, ramenée à la même échéance : la série continue', async () => {
    await go(action.id, 'fait');
    const first = await advance();
    const next = await get(first.next!.id);
    await app.call('items.update', { id: next.id, rev: next.rev, fields: { echeance: DUE } });
    await go(next.id, 'fait');
    const second = await advance(next.id);
    expect(second).toMatchObject({ status: 'done', nextDue: '2026-04-10' });
    expect(await live()).toHaveLength(3);
    // L'action d'avant n'avance pas une seconde fois : elle ne porte plus la répétition.
    expect(await advance()).toMatchObject({ started: false });
  });

  it('deux écrans terminent la même action, avant ou après une annulation : une seule action suivante', async () => {
    await go(action.id, 'fait');
    for (let turn = 1; turn <= 2; turn += 1) {
      const both = await Promise.all([advance(), advance()]);
      expect(both.filter((r) => r.started), `tour ${turn}`).toHaveLength(1);
      expect(await live()).toHaveLength(2);
      if (turn === 1) await undo(both.find((r) => r.started)!);
    }
  });

  it('automatismes en pause après une annulation : rien n’avance avant la reprise', async () => {
    await go(action.id, 'fait');
    await undo(await advance());
    await app.call('automation.setPaused', { projectId, paused: true });
    expect(await advance()).toMatchObject({ started: false });
    await app.call('automation.setPaused', { projectId, paused: false });
    expect((await advance()).status).toBe('done');
  });
});
