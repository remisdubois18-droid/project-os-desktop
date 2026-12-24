/**
 * D-562 — aucune minute perdue sans que la personne l'ait vu : une case d'heures n'écrase pas un temps enregistré depuis, et le minuteur d'un
 * élément supprimé ou d'un projet arrêté reste connu.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;
let me: string;
let other: string;
const THU = '2026-12-24';
const FRI = '2026-12-25';

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
  projectId = (await app.call('projects.create', { name: 'Alpha', methodKey: 'exemple.simple_pilotage' })).id;
  await app.call('people.add', { name: (await app.call('profile.get')).name });
  const people = (await app.call('people.add', { name: 'Paul' })).people;
  me = people.find((p) => p.name !== 'Paul')!.id;
  other = people.find((p) => p.name === 'Paul')!.id;
});
afterEach(() => env.cleanup());

const action = (title: string) => app.call('items.create', { projectId, typeKey: 'action', title, fields: {} });
type Cell = { itemId: string; day: string; quantity: number | null; expected?: number | null; note?: string | null };
const set = (...entries: Cell[]) => app.call('timesheets.set', { projectId, entries, expectedPersonId: me });
const setFor = (...entries: Cell[]) => app.call('timesheets.setFor', { projectId, personId: other, entries });
const cells = async (personId?: string) => (await app.call('timesheets.week', { projectId, weekOf: THU, ...(personId ? { personId } : {}) })).rows.flatMap((r) => r.cells.map((c) => [r.ref, c.day, c.quantity]));
const refused = async (p: Promise<unknown>) => p.then(() => { throw new Error('Un refus était attendu.'); }, (e: unknown) => e as { code: string; message: string });

describe('une case d’heures n’écrase rien (D-562)', () => {
  it('le temps lu à l’ouverture a changé : rien n’est écrit, aucune case, et le message nomme la case', async () => {
    const [a, b] = [await action('Un'), await action('Deux')];
    await set({ itemId: a.id, day: THU, quantity: 0.5, expected: null });
    // Le minuteur ajoute 2 pendant la saisie.
    await set({ itemId: a.id, day: THU, quantity: 2.5 });
    const e = await refused(set({ itemId: b.id, day: THU, quantity: 1, expected: null }, { itemId: a.id, day: THU, quantity: 0.6, expected: 0.5 }));
    expect(e.code).toBe('CONFLICT');
    expect(e.message).toContain(`${a.ref}, jeudi 24 décembre : le temps enregistré est passé à 2,5 j depuis votre saisie`);
    expect(await cells()).toEqual([[a.ref, THU, 2.5]]);
    // La personne garde sa valeur, après avoir vu l'autre.
    expect(await set({ itemId: a.id, day: THU, quantity: 0.6, expected: 2.5 })).toEqual({ written: 1, removed: 0 });
    expect(await cells()).toEqual([[a.ref, THU, 0.6]]);
  });

  it('même garde pour une autre personne ; un temps apparu ou retiré depuis se voit aussi', async () => {
    const a = await action('Un');
    await setFor({ itemId: a.id, day: THU, quantity: 3 });
    expect((await refused(setFor({ itemId: a.id, day: THU, quantity: 1, expected: null }))).code).toBe('CONFLICT');
    expect((await refused(setFor({ itemId: a.id, day: THU, quantity: null, expected: 1 }))).code).toBe('CONFLICT');
    await setFor({ itemId: a.id, day: THU, quantity: null });
    expect((await refused(setFor({ itemId: a.id, day: THU, quantity: 1, expected: 3 }))).message).toContain('le temps enregistré a été retiré depuis votre saisie');
    expect(await cells(other)).toEqual([]);
  });

  it('la même valeur déjà enregistrée n’écrase rien (double envoi) ; sans valeur attendue, l’appel reste une valeur absolue', async () => {
    const a = await action('Un');
    await set({ itemId: a.id, day: THU, quantity: 2, expected: null });
    expect(await set({ itemId: a.id, day: THU, quantity: 2, expected: null })).toEqual({ written: 0, removed: 0 });
    expect(await set({ itemId: a.id, day: FRI, quantity: 0, expected: 0 })).toEqual({ written: 0, removed: 0 });
    expect(await set({ itemId: a.id, day: THU, quantity: 5 })).toEqual({ written: 1, removed: 0 });
  });

  it('une note seule garde le temps lu : elle ne ramène pas l’ancien', async () => {
    const a = await action('Un');
    await set({ itemId: a.id, day: THU, quantity: 1 });
    await set({ itemId: a.id, day: THU, quantity: 4 });
    expect((await refused(set({ itemId: a.id, day: THU, quantity: 1, expected: 1, note: 'Préparé' }))).code).toBe('CONFLICT');
    expect(await cells()).toEqual([[a.ref, THU, 4]]);
  });
});

describe('un minuteur ne s’efface jamais seul (D-562)', () => {
  const timer = async () => (await app.call('myday.get')).timer;
  const purge = (id: string) => app.call('trash.purge', { projectId, targets: [{ kind: 'item', id }] });

  it('élément supprimé : il reste, dit pourquoi, et redevient normal avec l’élément ; effacé pour de bon, il part avec lui', async () => {
    const [a, b] = [await action('Un'), await action('Deux')];
    const started = await app.call('myday.startTimer', { itemId: a.id });
    expect(started.blocked).toBeNull();
    const gone = await app.call('items.delete', { id: a.id, rev: a.rev });
    expect(await timer()).toEqual({ ...started, blocked: 'item-trashed' });
    // Rejouer le geste, ou en démarrer un autre, ne remet pas l'heure de départ à zéro.
    expect(await app.call('myday.startTimer', { itemId: a.id })).toEqual({ ...started, blocked: 'item-trashed' });
    expect((await refused(app.call('myday.startTimer', { itemId: b.id }))).code).toBe('CONFLICT');
    await app.call('items.restore', { id: a.id, rev: gone.rev });
    expect(await timer()).toEqual(started);
    await app.call('items.delete', { id: a.id, rev: (await app.call('items.get', { id: a.id })).rev });
    await purge(a.id);
    expect(await timer()).toBeNull();
    expect((await app.call('myday.startTimer', { itemId: b.id })).itemId).toBe(b.id);
  });

  it('projet supprimé ou clôturé : le minuteur reste, avec le projet comme raison', async () => {
    const a = await action('Un');
    const started = await app.call('myday.startTimer', { itemId: a.id });
    const rev = async () => (await app.call('projects.get', { id: projectId })).project.rev;
    await app.call('projects.delete', { id: projectId, rev: await rev() });
    expect(await timer()).toEqual({ ...started, blocked: 'project-trashed' });
    await app.call('projects.restore', { id: projectId, rev: await rev() });
    expect((await timer())?.blocked).toBeNull();
    await app.call('projects.close', { id: projectId, rev: await rev(), kind: 'approved', comment: 'Bilan' });
    expect((await timer())?.blocked).toBe('project-closed');
    await app.call('projects.archive', { id: projectId, rev: await rev() });
    expect((await timer())?.blocked).toBe('project-closed');
    expect(await app.call('myday.clearTimer', { itemId: a.id })).toEqual({ cleared: true });
    expect(await app.call('myday.clearTimer', { itemId: a.id })).toEqual({ cleared: false });
  });
});
