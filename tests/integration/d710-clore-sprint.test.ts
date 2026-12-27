/** D-708 à D-710 — ranger, clore et annuler avec la vraie application : tout ou rien, liste changée refusée, « Annuler » complet, historique relu. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { carriedOver } from '../../src/core/agile/carried';
import { resolveAgileConfig } from '../../src/core/agile/config';
import { computeSprints } from '../../src/core/agile/sprints';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { iterationsCourtes_2_5_0 } from '../../src/core/methods/library';
import type { Atomic, CallFn } from '../../src/renderer/api/atomic';
import { closeSprint, moveToSprint, SPRINT_CHANGED, undoClose, type CloseRequest, type Destination } from '../../src/renderer/features/agile/sprint-run';
import { cellPatch, fieldPatch } from '../../src/renderer/features/projects/tasks/list-edit';
import { changeValues, undoGesture } from '../../src/renderer/features/projects/tasks/task-gestures';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

let env: TestEnv;
let app: BackendApp;
let atomic: Atomic<CallFn>;
let projectId: string;
let def: MethodDefinition;
let s1: Item;
let s2: Item;
let done: Item;
let left: Item;
let other: Item;
const config = () => resolveAgileConfig(def).config!;
const make = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => app.call('items.create', { projectId, typeKey, title, fields: fields as Item['fields'] });
const get = (id: string) => app.call('items.get', { id });
const list = () => app.call('items.list', { projectId });
const move = async (i: Item, ...states: string[]) => {
  let now = await get(i.id);
  for (const to of states) now = await app.call('items.transition', { id: i.id, rev: now.rev, to });
  return now;
};
const request = (destination: Destination, over: Partial<CloseRequest> = {}): CloseRequest => ({ projectId, sprintId: s1.id, shownIds: [left.id, other.id], to: 'termine', answers: { fields: { bilan: 'Revue tenue.' } } as never, destination, ...over });

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Sprints' });
  await app.call('methods.importDefinition', { definition: iterationsCourtes_2_5_0 });
  projectId = (await app.call('projects.create', { name: 'Essai', methodKey: 'pret.iterations_courtes' })).id;
  def = iterationsCourtes_2_5_0;
  atomic = (await lotOf<CallFn>(app)) as never;
  s1 = await make('sprint', 'Sprint 1', { objectif_sprint: 'Se connecter', debut: '2027-01-04', fin: '2027-01-15' });
  s2 = await make('sprint', 'Sprint 2');
  done = await make('histoire', 'Faite', { estimation: 5, criteres_acceptation: 'Tenus.', sprint: s1.id });
  left = await make('histoire', 'Restante', { estimation: 3, sprint: s1.id });
  other = await make('histoire', 'Autre reste', { estimation: 2, sprint: s1.id });
  s1 = await move(s1, 'en_cours');
  done = await move(done, 'prete', 'en_cours', 'terminee');
});
afterEach(() => env.cleanup());

describe('clore', () => {
  it('vers un sprint prévu : statut et éléments en un geste ; « Annuler » remet tout', async () => {
    const r = await closeSprint(atomic, def, config(), request({ kind: 'sprint', id: s2.id }));
    expect(r.sprint).toMatchObject({ state: 'termine', fields: { bilan: 'Revue tenue.' } });
    expect((await list()).filter((i) => i.fields.sprint === s2.id).map((i) => i.title).sort()).toEqual(['Autre reste', 'Restante']);
    expect((await get(done.id)).fields.sprint).toBe(s1.id);
    // L'historique vrai suffit à retrouver l'engagement du sprint.
    const events = await app.call('history.list', { projectId, kinds: ['item'], limit: 1000 });
    const items = await list();
    const totals = computeSprints(def, config(), items, carriedOver(def, config(), items, events)).sprints.find((s) => s.id === s1.id);
    expect(totals).toMatchObject({ committed: 10, completed: 5 });
    const back = await undoClose(atomic, config(), projectId, r.undo);
    expect(back.skipped).toEqual([]);
    expect((await get(s1.id)).state).toBe('en_cours');
    expect([(await get(left.id)).fields.sprint, (await get(other.id)).fields.sprint]).toEqual([s1.id, s1.id]);
    const after = await list();
    const again = await app.call('history.list', { projectId, kinds: ['item'], limit: 1000 });
    expect(carriedOver(def, config(), after, again).size).toBe(0);
  });
  it('vers un nouveau sprint : créé dans le même geste, retiré par « Annuler » s’il est resté vide', async () => {
    const r = await closeSprint(atomic, def, config(), request({ kind: 'new', title: 'Sprint 3', fields: { debut: '2027-01-18', fin: '2027-01-29' } }));
    expect((await get(left.id)).fields.sprint).toBe(r.created!.id);
    await undoClose(atomic, config(), projectId, r.undo);
    expect((await list()).some((i) => i.title === 'Sprint 3')).toBe(false);
    expect((await get(left.id)).fields.sprint).toBe(s1.id);
  });
  it('« Annuler » garde le nouveau sprint si autre chose y a été rangé', async () => {
    const r = await closeSprint(atomic, def, config(), request({ kind: 'new', title: 'Sprint 3', fields: {} }));
    await make('histoire', 'Venue après', { sprint: r.created!.id });
    const back = await undoClose(atomic, config(), projectId, r.undo);
    expect(back.skipped).toEqual([{ ref: r.created!.ref, why: 'garde des éléments' }]);
    expect((await get(r.created!.id)).title).toBe('Sprint 3');
  });
  it('vers le carnet : le champ sprint est vidé', async () => {
    await closeSprint(atomic, def, config(), request({ kind: 'backlog' }));
    expect((await get(left.id)).fields.sprint ?? null).toBeNull();
  });
  it('coupé au milieu, ou refusé : rien n’est écrit', async () => {
    const before = (await list()).map((i) => `${i.id} ${i.rev}`);
    const cut = (await lotOf<CallFn>(app, { cut: true })) as never as Atomic<CallFn>;
    await expect(closeSprint(cut, def, config(), request({ kind: 'new', title: 'Sprint 3', fields: {} }))).rejects.toBeTruthy();
    // Sans bilan : la méthode refuse la fin du sprint, et rien n'est reporté.
    await expect(closeSprint(atomic, def, config(), request({ kind: 'backlog' }, { answers: {} }))).rejects.toBeTruthy();
    expect((await list()).map((i) => `${i.id} ${i.rev}`)).toEqual(before);
  });
  it('liste changée depuis l’ouverture, ou sprint choisi fermé entre-temps : refus dit, rien n’est écrit', async () => {
    await expect(closeSprint(atomic, def, config(), request({ kind: 'backlog' }, { shownIds: [left.id] }))).rejects.toThrow(SPRINT_CHANGED);
    const now = await get(s2.id);
    await app.call('items.transition', { id: s2.id, rev: now.rev, to: 'annule', comment: 'Plus utile' } as never);
    await expect(closeSprint(atomic, def, config(), request({ kind: 'sprint', id: s2.id }))).rejects.toThrow('n’est plus ouvert');
    expect((await get(s1.id)).state).toBe('en_cours');
  });
  it('un seul élément qui ne peut pas partir : rien n’est écrit, et il est nommé', async () => {
    const before = (await list()).map((i) => `${i.id} ${i.rev}`);
    const refusing = (await lotOf<CallFn>(app, { fail: (m, p) => m.startsWith('items.') && m !== 'items.list' && m !== 'items.get' && JSON.stringify(p).includes(other.id) })) as never as Atomic<CallFn>;
    await expect(closeSprint(refusing, def, config(), request({ kind: 'new', title: 'Sprint 3', fields: {} }))).rejects.toThrow(`${other.ref} ne peut pas être reporté`);
    expect((await list()).map((i) => `${i.id} ${i.rev}`)).toEqual(before);
  });
  it('sprint modifié depuis la clôture : « Annuler » ne remet rien à moitié', async () => {
    const r = await closeSprint(atomic, def, config(), request({ kind: 'sprint', id: s2.id }));
    await app.call('items.update', { id: s1.id, rev: (await get(s1.id)).rev, fields: { bilan: 'Revue corrigée.' } });
    await expect(undoClose(atomic, config(), projectId, r.undo)).rejects.toThrow('a changé depuis sa clôture');
    expect([(await get(s1.id)).state, (await get(left.id)).fields.sprint]).toEqual(['termine', s2.id]);
  });
  it('reporter sans clore : le sprint garde son statut', async () => {
    const r = await closeSprint(atomic, def, config(), request({ kind: 'sprint', id: s2.id }, { to: null }));
    expect([r.sprint.state, r.moved.length]).toEqual(['en_cours', 2]);
  });
});

describe('ranger (D-708, D-709)', () => {
  it('plusieurs à la fois ; un élément déjà rangé ailleurs est laissé de côté ; « Annuler » remet', async () => {
    const free = await make('histoire', 'Au carnet');
    const r = await changeValues(atomic, [free, left], moveToSprint(config(), s2.id, null), def);
    expect(r.changed.map((i) => i.id)).toEqual([free.id]);
    expect(r.skipped).toEqual([{ ref: left.ref, why: 'a changé depuis' }]);
    await undoGesture(atomic, r.undo!);
    expect((await get(free.id)).fields.sprint ?? null).toBeNull();
  });
  it('le champ « lien » se change dans une case de liste et en lot ; un élément ne se désigne pas lui-même', async () => {
    await changeValues(atomic, [left], cellPatch(def, 'sprint', s2.id, s1.id), def);
    expect((await get(left.id)).fields.sprint).toBe(s2.id);
    const r = await changeValues(atomic, [left, other, s1], fieldPatch(def, 'sprint', null), def);
    expect(r.changed).toHaveLength(2);
    expect(r.skipped).toEqual([{ ref: s1.ref, why: 'n’a pas cette information' }]);
  });
});
