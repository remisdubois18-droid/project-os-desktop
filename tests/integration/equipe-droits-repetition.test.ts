/** D-535 et D-279 : la tâche répétée avance et s'annule avec la Modification des tâches, car le geste part en un seul lot. */
import { afterEach, describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { runDueRepeat, undoDueRun, type DueCall } from '../../src/renderer/features/projects/views/automation-due';
import type { TestEnv } from '../helpers/backend';
import { TeamStory } from '../helpers/equipe-essai';
import { lotOf } from '../helpers/lot-ecran';
import { callOf, context, setup, VIEW } from './t11-exec-montage';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

async function world() {
  const w = await setup(2);
  env = w.env;
  const card = w.items[0] as Item;
  await w.app.call('items.update', { id: card.id, rev: card.rev, fields: { echeance: '2026-03-10' } });
  await w.app.call('board.placeCard', { itemId: card.id, viewKey: VIEW, columnId: w.doing });
  await w.app.call('automation.setDueRepeat', { projectId: w.projectId, itemId: card.id, rule: { unit: 'month', every: 1, anchorDay: 10 } });
  const team = new TeamStory(w.app.requireSession());
  team.share(w.projectId, { taches: 'edit' });
  team.guard();
  await w.app.call('board.setDone', { itemId: card.id, done: true });
  const state = await w.app.call('automation.list', { projectId: w.projectId });
  const repeat = state.dueRepeats[0]!;
  const run = async (call: DueCall) =>
    runDueRepeat(call, { ctx: await context(w.app, w.projectId), item: await w.app.call('items.get', { id: card.id }), series: repeat.series, rule: { unit: repeat.unit, every: repeat.every, anchorDay: repeat.anchorDay }, today: '2026-03-10', station: 'poste-essai' });
  const archived = async () => (await w.app.call('board.getArchive', { projectId: w.projectId, viewKey: VIEW })).cards.map((c) => c.itemId);
  return { ...w, card, run, archived };
}

describe('tâche répétée', () => {
  it('en un seul lot : l’action terminée est rangée, la suivante créée, et l’annulation passe aussi', async () => {
    const w = await world();
    const atomic = await lotOf<DueCall>(w.app);
    // Le contexte se lit hors du lot, comme à l'écran.
    const ctx = await context(w.app, w.projectId);
    const item = await w.app.call('items.get', { id: w.card.id });
    const repeat = (await w.app.call('automation.list', { projectId: w.projectId })).dueRepeats[0]!;
    const out = await atomic((c) => runDueRepeat(c, { ctx, item, series: repeat.series, rule: { unit: repeat.unit, every: repeat.every, anchorDay: repeat.anchorDay }, today: '2026-03-10', station: 'poste-essai' }));
    expect(out).toMatchObject({ status: 'done', archived: true, failures: [] });
    expect(await w.archived()).toEqual([w.card.id]);
    const state = await w.app.call('automation.list', { projectId: w.projectId });
    const after = await context(w.app, w.projectId);
    const back = await atomic((c) => undoDueRun(c, { ctx: after, run: state.runs.find((r) => r.id === out.run!.id)!, state }));
    expect(back.failure ?? null).toBeNull();
    expect(await w.archived()).not.toContain(w.card.id);
  }, 60_000);
  it('étape par étape, ranger l’action terminée serait refusé', async () => {
    const w = await world();
    const out = await w.run(callOf(w.app));
    expect(out.status).not.toBe('done');
    expect(out.failures.map((f) => f.message).join(' ')).toMatch(/Suppression/);
    expect(await w.archived()).toEqual([]);
  }, 60_000);
});
