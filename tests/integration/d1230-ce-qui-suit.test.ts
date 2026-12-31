/** D-1230 (FO-06, FO-07) : le partage entre les personnes, « Suivre », le plan du jour et les rappels suivent un élément déplacé, fusionné ou répété. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { Atomic } from '../../src/renderer/api/atomic';
import { performMerge, readMergeSource, undoMerge } from '../../src/renderer/features/projects/merge/merge-run';
import type { CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { runStatusRepeat, undoStatusRepeat } from '../../src/renderer/features/projects/status-repeat/status-repeat-run';
import { performTransfer, readTransferSource, transferPlan, undoTransfer } from '../../src/renderer/features/projects/transfer/transfer-run';
import { readButtonContext } from '../../src/renderer/features/projects/views/automation-run';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

let env: TestEnv;
let app: BackendApp;
let call: CopyCall;
let atomic: Atomic<CopyCall>;
let projectId: string;
let ids: Record<'Claire' | 'Paul', string>;
const DAY = '2099-03-02';
const EVE = { kind: 'due', daysBefore: 1, time: '09:00' } as const;

const make = (title: string, fields: Record<string, string | number> = {}, to = projectId) => app.call('items.create', { projectId: to, typeKey: 'action', title, fields });
/** Partagée 50/50, suivie, prévue dans la journée entre deux autres lignes, avec deux rappels. */
async function marked(title: string) {
  const item = await make(title, { echeance: '2099-03-10', responsable: 'Claire', charge: 4 });
  await app.call('resources.assign', { projectId, itemId: item.id, parts: [{ personId: ids.Claire, percent: 50 }, { personId: ids.Paul, percent: 50 }] });
  await app.call('myday.follow', { itemId: item.id, on: true });
  await app.call('reminder.create', { itemId: item.id, when: EVE, note: 'Prévenir' });
  await app.call('reminder.create', { itemId: item.id, when: { kind: 'at', at: '2099-01-01T08:00:00.000Z' }, note: '' });
  return item;
}
async function inTheDay(id: string) {
  const [first, last] = [await make('Avant'), await make('Après')];
  await app.call('myday.plan', { day: DAY, targets: [first.id, id, last.id].map((x) => ({ kind: 'item' as const, id: x })) });
  await app.call('myday.setMinutes', { kind: 'item', id, minutes: 45 });
}
const partsOf = async (itemId: string, project = projectId) => ((await app.call('resources.project', { projectId: project, cancelled: true })).items.find((i) => i.itemId === itemId)?.parts ?? []).map((p) => `${p.name} ${p.percent}`).sort();
const day = async () => {
  const d = await app.call('myday.get', undefined);
  return { follows: d.follows.map((f) => f.id), plan: d.entries.filter((e) => e.day === DAY).map((e) => [e.item!.title, e.minutes]) };
};
const remindersOf = async (itemId: string) => (await app.call('reminder.list', { itemId })).map((r) => [r.note, r.when.kind]).sort();
const BOTH = ['Claire 50', 'Paul 50'];
const TWO = [['', 'at'], ['Prévenir', 'due']];

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Suite' });
  projectId = (await app.call('projects.create', { name: 'Ici', methodKey: 'builtin.simple' })).id;
  for (const name of ['Claire', 'Paul']) await app.call('people.add', { name });
  const { people } = await app.call('people.list', undefined);
  ids = Object.fromEntries(people.map((p) => [p.name, p.id])) as typeof ids;
  call = app.call.bind(app) as unknown as CopyCall;
  atomic = await lotOf<CopyCall>(app);
});
afterEach(() => env.cleanup());

describe('déplacer vers un autre projet', () => {
  const send = async (id: string, methodKey: string, mode: 'move' | 'copy' = 'move', to = 'action') => {
    const target = (await app.call('projects.create', { name: 'Là-bas', methodKey })).id;
    const request = { mode, itemIds: [id], types: { action: to } };
    const source = await readTransferSource(call, projectId);
    const planned = transferPlan(source, await app.call('projects.get', { id: target }), request);
    if (!planned.ok) throw new Error(planned.message);
    return { target, said: [planned.transfer.plan.skipped.linksOutside, planned.transfer.sharesLeft], done: await performTransfer(call, atomic, projectId, target, request) };
  };

  it('partage, suivi, place et durée dans la journée, rappels : tout est là ; « Annuler » les rend à l’élément d’ici', async () => {
    const item = await marked('Migration');
    await inTheDay(item.id);
    const { target, said, done } = await send(item.id, 'builtin.phases');
    const made = done.made[0]!;
    expect(said).toEqual([0, 0]);
    expect(done.marksLeft).toBe(0);
    expect(await partsOf(made.id, target)).toEqual(BOTH);
    expect(await day()).toEqual({ follows: [made.id], plan: [['Avant', null], ['Migration', 45], ['Après', null]] });
    expect(await remindersOf(made.id)).toEqual(TWO);
    expect(await app.call('reminder.list')).toHaveLength(2);
    await undoTransfer(atomic, done);
    expect(await partsOf(item.id)).toEqual(BOTH);
    expect(await day()).toEqual({ follows: [item.id], plan: [['Avant', null], ['Migration', 45], ['Après', null]] });
    expect(await remindersOf(item.id)).toEqual(TWO);
    expect(await app.call('reminder.list')).toHaveLength(2);
  });
  it('l’heure choisie dans la journée suit aussi (D-1391)', async () => {
    const item = await marked('Migration');
    await inTheDay(item.id);
    await app.call('myday.setTime', { kind: 'item', id: item.id, day: DAY, start: '14:00' });
    const { done } = await send(item.id, 'builtin.phases');
    const at = async (id: string) => (await app.call('myday.get', undefined)).entries.filter((e) => e.id === id).map((e) => [e.day, e.start, e.minutes]);
    expect(await at(done.made[0]!.id)).toEqual([[DAY, '14:00', 45]]);
    await undoTransfer(atomic, done);
    expect([await at(done.made[0]!.id), await at(item.id)]).toEqual([[], [[DAY, '14:00', 45]]]);
  });
  it('une copie garde le partage, pas les repères de la personne', async () => {
    const item = await marked('Migration');
    const { target, done } = await send(item.id, 'builtin.phases', 'copy');
    expect(await partsOf(done.made[0]!.id, target)).toEqual(BOTH);
    expect((await day()).follows).toEqual([item.id]);
    expect(await remindersOf(done.made[0]!.id)).toEqual([]);
  });
  it('sans suivi de la charge là-bas, le partage ne part pas, et c’est dit avant', async () => {
    const item = await marked('Migration');
    const { said, done } = await send(item.id, 'builtin.board', 'move', 'carte');
    expect(said).toEqual([0, 1]);
    expect(done.made).toHaveLength(1);
  });
  it('une action annulée garde aussi son partage', async () => {
    const item = await marked('Migration');
    await app.call('items.transition', { id: item.id, rev: item.rev, to: 'annulee', comment: 'Sans objet' });
    expect((await app.call('resources.project', { projectId })).items.map((i) => i.itemId)).not.toContain(item.id);
    const { target, done } = await send(item.id, 'builtin.phases');
    expect(await partsOf(done.made[0]!.id, target)).toEqual(BOTH);
  });
  it('100 fiches suivies : la place de celle qui part sert à celle qui arrive', async () => {
    const item = await marked('Migration');
    for (let i = 0; i < 99; i += 1) await app.call('myday.follow', { itemId: (await make(`F${i}`)).id, on: true });
    const { done } = await send(item.id, 'builtin.phases');
    expect(done.marksLeft).toBe(0);
    expect((await day()).follows).toContain(done.made[0]!.id);
  });
  it('ne compte que les dépendances de l’élément qui part (FO-06)', async () => {
    const [a, b, c, alone] = [await make('A'), await make('B'), await make('C'), await make('Seule')];
    await app.call('links.create', { projectId, fromId: b.id, toId: a.id, kind: 'depends_on' });
    await app.call('links.create', { projectId, fromId: c.id, toId: b.id, kind: 'depends_on' });
    expect((await send(alone.id, 'builtin.phases')).said).toEqual([0, 0]);
    expect((await send(b.id, 'builtin.phases')).said).toEqual([2, 0]);
  });
});

describe('fusionner deux doublons', () => {
  const merge = async (keepId: string, dropId: string) => performMerge(call, atomic, await readMergeSource(call, projectId, [keepId, dropId]), { keepId, picks: {} });

  it('l’élément gardé reçoit le suivi, la place dans la journée et les rappels ; « Annuler » les retire', async () => {
    const [keep, drop] = [await make('Commander', { echeance: '2099-04-01' }), await marked('Commander !')];
    await inTheDay(drop.id);
    const done = await merge(keep.id, drop.id);
    expect([done.marksLeft, done.plan.marks.reminders.length]).toEqual([0, 2]);
    expect(await partsOf(keep.id)).toEqual(BOTH);
    expect(await day()).toEqual({ follows: [keep.id], plan: [['Avant', null], ['Commander', 45], ['Après', null]] });
    expect(await remindersOf(keep.id)).toEqual(TWO);
    // Un rappel fait entre-temps n'empêche pas d'annuler.
    const [first] = await app.call('reminder.list', { itemId: keep.id });
    await app.call('reminder.remove', { id: first!.id, rev: first!.rev });
    await undoMerge(call, atomic, done);
    expect(await day()).toEqual({ follows: [drop.id], plan: [['Avant', null], ['Commander !', 45], ['Après', null]] });
    expect([await remindersOf(keep.id), await remindersOf(drop.id), await partsOf(keep.id), await partsOf(drop.id)]).toEqual([[], TWO, [], BOTH]);
  });
  it('l’élément gardé conserve les siens, et rien ne se pose deux fois', async () => {
    const [keep, drop] = [await marked('Commander'), await marked('Commander !')];
    await app.call('myday.plan', { day: '2099-03-05', targets: [{ kind: 'item', id: keep.id }] });
    await inTheDay(drop.id);
    const done = await merge(keep.id, drop.id);
    expect(await remindersOf(keep.id)).toEqual(TWO);
    expect((await app.call('myday.get', undefined)).entries.find((e) => e.id === keep.id)).toMatchObject({ day: '2099-03-05', minutes: null });
    await undoMerge(call, atomic, done);
    expect((await day()).follows.sort()).toEqual([keep.id, drop.id].sort());
    expect(await remindersOf(keep.id)).toEqual(TWO);
  });
});

describe('fusionner : ce qui était déjà là', () => {
  const merge = async (keepId: string, dropId: string) => performMerge(call, atomic, await readMergeSource(call, projectId, [keepId, dropId]), { keepId, picks: {} });

  it('un rappel déjà signalé sonne de nouveau pour l’échéance de l’élément gardé, si elle est à venir', async () => {
    const [keep, drop] = [await make('Commander', { echeance: '2099-04-01' }), await make('Commander !', { echeance: '2026-01-10' })];
    await app.call('reminder.restore', { itemId: drop.id, note: 'Prévenir', when: EVE, notified: true });
    await app.call('reminder.restore', { itemId: drop.id, note: 'Appeler', when: { kind: 'at', at: '2026-01-05T08:00:00.000Z' }, notified: true });
    expect((await app.call('reminder.list', { itemId: drop.id })).map((r) => r.notified)).toEqual([true, true]);
    await merge(keep.id, drop.id);
    expect((await app.call('reminder.list', { itemId: keep.id })).map((r) => [r.note, r.notified])).toEqual([['Appeler', true], ['Prévenir', false]]);
  });
  it('« Annuler » rend la durée prévue que l’élément gardé avait sans jour', async () => {
    const [keep, drop] = [await make('Commander'), await marked('Commander !')];
    const target = { kind: 'item' as const, id: keep.id };
    await app.call('myday.setMinutes', { ...target, minutes: 90 });
    await inTheDay(drop.id);
    const done = await merge(keep.id, drop.id);
    expect((await day()).plan).toContainEqual(['Commander', 45]);
    await undoMerge(call, atomic, done);
    await app.call('myday.plan', { day: DAY, targets: [target] });
    expect((await day()).plan).toContainEqual(['Commander', 90]);
  });
});

describe('répéter une action', () => {
  it.each([false, true])('la suivante garde le partage et le suivi, pas les rappels ; « Annuler » rend le suivi à l’action terminée (suivante déjà à la corbeille : %s)', async (isTrashed) => {
    const item = await marked('Relevé mensuel');
    const rule = { unit: 'month', every: 1, anchorDay: 10 } as const;
    const { series } = (await app.call('automation.setDueRepeat', { projectId, itemId: item.id, rule })).dueRepeats[0]!;
    const def = (await app.call('projects.get', { id: projectId })).method.definition as MethodDefinition;
    const viewKey = (await app.call('automation.list', { projectId })).dueRepeats[0]!.viewKey;
    const flow = def.workflows.find((w) => w.key === def.objectTypes.find((t) => t.key === 'action')!.workflow)!;
    const doneKey = flow.states.find((s) => s.category === 'done')!.key;
    for (let guard = 0; guard < 5; guard += 1) {
      const now = await app.call('items.get', { id: item.id });
      if (now.state === doneKey) break;
      const options = (await app.call('items.availableTransitions', { id: item.id })).filter((o) => o.allowed);
      await app.call('items.transition', { id: item.id, rev: now.rev, to: (options.find((o) => o.to === doneKey) ?? options[0]!).to });
    }
    const r = await runStatusRepeat(call, { ctx: await readButtonContext(call, { projectId, viewKey, def, me: 'Moi' }), item: await app.call('items.get', { id: item.id }), series, rule, today: '2099-03-10', station: 'poste' });
    expect([r.status, r.failures]).toEqual(['done', []]);
    expect(await partsOf(r.next!.id)).toEqual(BOTH);
    expect((await day()).follows).toEqual([r.next!.id]);
    expect(await remindersOf(r.next!.id)).toEqual([]);
    if (isTrashed) await app.call('items.delete', { id: r.next!.id, rev: (await app.call('items.get', { id: r.next!.id })).rev });
    expect(await undoStatusRepeat(call, { projectId, run: r.run!, nextId: r.next!.id, nextRev: r.nextRev, state: await app.call('automation.list', { projectId }) })).toMatchObject({ ok: true, trashed: true });
    expect((await day()).follows).toEqual([item.id]);
  });
});
