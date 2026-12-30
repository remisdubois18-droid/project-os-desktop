/** D-562, D-563 — « Ma journée » : plan du jour, tâches personnelles, minuteur ; propres au poste, sans trace au Journal. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
const THU = '2026-12-24';
const FRI = '2026-12-25';

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
});
afterEach(() => env.cleanup());

const action = (title: string, fields: Record<string, string> = {}) => app.call('items.create', { projectId, typeKey: 'action', title, fields });
const own = (title: string, more: Partial<{ dueOn: string; high: boolean; minutes: number; day: string }> = {}) => app.call('myday.addTask', { title, dueOn: null, high: false, minutes: null, day: null, ...more });
const day = () => app.call('myday.get');
const lines = async (d = THU) => (await day()).entries.filter((e) => e.day === d).map((e) => e.item?.title ?? e.id);
const events = () => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM events')!.n;

describe('D-563 — plan du jour', () => {
  it('une ligne est prévue un seul jour, avec son ordre et sa durée ; l’élément n’est pas modifié', async () => {
    const a = await action('Un', { echeance: FRI });
    const b = await action('Deux');
    const c = await action('Trois');
    const before = events();
    const t = (i: { id: string }) => ({ kind: 'item' as const, id: i.id });
    await app.call('myday.plan', { day: THU, targets: [t(a), t(b), t(c)] });
    expect(await lines()).toEqual(['Un', 'Deux', 'Trois']);
    await app.call('myday.order', { targets: [t(c), t(a)] });
    expect(await lines()).toEqual(['Trois', 'Deux', 'Un']);
    await app.call('myday.setMinutes', { ...t(b), minutes: 45 });
    await app.call('myday.plan', { day: FRI, targets: [t(b)] });
    expect([await lines(), await lines(FRI)]).toEqual([['Trois', 'Un'], ['Deux']]);
    expect((await day()).entries.find((e) => e.id === b.id)).toMatchObject({ day: FRI, minutes: 45 });
    // Retirée puis remise : la durée prévue est encore connue.
    expect(await app.call('myday.unplan', t(b))).toEqual({ removed: true });
    expect(await lines(FRI)).toEqual([]);
    await app.call('myday.plan', { day: THU, targets: [t(b)] });
    const back = (await day()).entries.find((e) => e.id === b.id)!;
    expect(back).toMatchObject({ day: THU, minutes: 45, item: { projectName: 'Alpha', closed: false, dueOn: null } });
    expect((await day()).entries.find((e) => e.id === a.id)!.item!.dueOn).toBe(FRI);
    expect(events()).toBe(before);
    expect((await app.call('items.get', { id: a.id })).rev).toBe(a.rev);
  });

  it('un élément terminé le dit ; supprimé, inconnu ou d’un projet clos, il sort du plan', async () => {
    const a = await action('Un');
    await app.call('myday.plan', { day: THU, targets: [{ kind: 'item', id: a.id }] });
    const steps = await app.call('items.availableTransitions', { id: a.id });
    expect(steps.length).toBeGreaterThan(0);
    const item = await app.call('items.get', { id: a.id });
    await app.call('items.delete', { id: a.id, rev: item.rev });
    expect(await lines()).toEqual([]);
    await expect(app.call('myday.plan', { day: THU, targets: [{ kind: 'item', id: a.id }] })).rejects.toThrow(/projet actif/);
    await expect(app.call('myday.plan', { day: THU, targets: [{ kind: 'own', id: a.id }] })).rejects.toThrow(/n’existe plus/);
    await expect(app.call('myday.plan', { day: '2026-02-31', targets: [{ kind: 'item', id: a.id }] })).rejects.toThrow();
    // Suppression définitive : la ligne part avec l'élément.
    await app.call('trash.purge', { projectId, targets: [{ kind: 'item', id: a.id }] });
    expect(app.requireSession().db.all('SELECT * FROM myday_plan')).toEqual([]);
  });
});

describe('D-563 — carte d’un tableau libre', () => {
  it('marquée « Terminé », elle est faite dans le plan ; décochée, elle ne l’est plus', async () => {
    const board = await app.call('projects.create', { name: 'Idées', methodKey: 'builtin.board' });
    const card = await app.call('items.create', { projectId: board.id, typeKey: 'carte', title: 'Choisir un lieu', fields: {} });
    await app.call('myday.plan', { day: THU, targets: [{ kind: 'item', id: card.id }] });
    const closed = async () => (await day()).entries.find((e) => e.id === card.id)?.item?.closed;
    expect(await closed()).toBe(false);
    for (const done of [true, true, false]) {
      await app.call('board.setDone', { itemId: card.id, done });
      expect(await closed()).toBe(done);
    }
  });

  it('une marque restée d’avant ne vaut rien sur un élément qui suit des statuts', async () => {
    const a = await action('Un');
    await app.call('myday.plan', { day: THU, targets: [{ kind: 'item', id: a.id }] });
    await expect(app.call('board.setDone', { itemId: a.id, done: true })).rejects.toThrow(/changeant de statut/);
    app.requireSession().db.run('INSERT INTO board_done (item_id, project_id, created_at, created_by) VALUES (?, ?, ?, ?)', a.id, projectId, THU, 'Paul');
    expect((await day()).entries[0]?.item?.closed).toBe(false);
  });
});

describe('D-563 — tâches personnelles', () => {
  it('ajout, changement, fin, retour, suppression', async () => {
    const before = events();
    const t = await own('Appeler le garage', { dueOn: FRI, minutes: 10, high: true, day: THU });
    expect(t).toMatchObject({ title: 'Appeler le garage', dueOn: FRI, minutes: 10, high: true, doneAt: null });
    expect(await lines()).toEqual([t.id]);
    expect(await app.call('myday.updateTask', { id: t.id, title: 'Appeler Paul', dueOn: null })).toMatchObject({ title: 'Appeler Paul', dueOn: null, high: true, minutes: 10 });
    expect((await app.call('myday.setTaskDone', { id: t.id, done: true })).doneAt).not.toBeNull();
    expect((await app.call('myday.setTaskDone', { id: t.id, done: false })).doneAt).toBeNull();
    await app.call('myday.removeTask', { id: t.id });
    expect(await day()).toEqual({ entries: [], tasks: [], timer: null, follows: [] });
    await expect(app.call('myday.setTaskDone', { id: t.id, done: true })).rejects.toThrow(/n’existe plus/);
    await expect(own('   ')).rejects.toThrow();
    expect(events()).toBe(before);
  });

  it('les ouvertes d’abord, par échéance ; sans échéance à la fin', async () => {
    await own('sans date');
    await own('vendredi', { dueOn: FRI });
    await own('jeudi', { dueOn: THU });
    const done = await own('finie');
    await app.call('myday.setTaskDone', { id: done.id, done: true });
    expect((await day()).tasks.map((t) => t.title)).toEqual(['jeudi', 'vendredi', 'sans date', 'finie']);
  });
});

describe('D-562 — minuteur', () => {
  it('un seul à la fois, gardé d’une ouverture à l’autre, même élément supprimé', async () => {
    const a = await action('Un');
    const b = await action('Deux');
    const started = await app.call('myday.startTimer', { itemId: a.id });
    expect(started).toMatchObject({ itemId: a.id, projectId, title: 'Un', ref: a.ref });
    expect(await app.call('myday.startTimer', { itemId: a.id })).toEqual(started);
    await expect(app.call('myday.startTimer', { itemId: b.id })).rejects.toThrow(/tourne déjà pour « Un »/);
    expect(await app.call('myday.clearTimer', { itemId: b.id })).toEqual({ cleared: false });
    expect((await day()).timer).toEqual(started);
    await app.call('items.delete', { id: a.id, rev: a.rev });
    // Son temps n'est pas effacé par un autre minuteur : la personne l'arrête d'abord.
    expect((await day()).timer).toEqual({ ...started, blocked: 'item-trashed' });
    await expect(app.call('myday.startTimer', { itemId: b.id })).rejects.toThrow(/tourne déjà pour « Un »/);
    expect(await app.call('myday.clearTimer', { itemId: a.id })).toEqual({ cleared: true });
    expect(await app.call('myday.startTimer', { itemId: b.id })).toMatchObject({ title: 'Deux', blocked: null });
  });
});
