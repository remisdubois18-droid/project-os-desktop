/** D-595, D-596 depuis une liste : champs demandés par un statut, choix dépendants vidés, « Annuler » qui remet tout. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { MethodDefinitionSchema, type MethodDefinition } from '../../src/core/contracts/method';
import type { Atomic, CallFn } from '../../src/renderer/api/atomic';
import { cellEditable, fieldPatch } from '../../src/renderer/features/projects/tasks/list-edit';
import { changeStatus, changeValues, undoGesture, type GestureResult } from '../../src/renderer/features/projects/tasks/task-gestures';
import { methodeIncident } from '../fixtures/champs-sous-condition';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

const def: MethodDefinition = MethodDefinitionSchema.parse(methodeIncident());
let env: TestEnv;
let app: BackendApp;
let atomic: Atomic<CallFn>;
let projectId: string;
const create = (fields: Record<string, string | number | boolean> = {}) => app.call('items.create', { projectId, typeKey: 'incident', title: 'Écran noir', fields });
const get = (i: Item) => app.call('items.get', { id: i.id });
const solve = (items: Item[], answers?: Parameters<typeof changeStatus>[4]) => changeStatus(atomic, def, items, () => 'resolu', answers);

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Gestes' });
  await app.call('methods.importDefinition', { definition: methodeIncident() });
  projectId = (await app.call('projects.create', { name: 'P', methodKey: 'essai.incidents' })).id;
  atomic = (await lotOf<CallFn>(app)) as never;
});
afterEach(() => env.cleanup());

describe('statut changé depuis une liste', () => {
  it('un seul élément : les champs sont demandés, rien n’est écrit avant la réponse ; « Annuler » remet le statut et les champs', async () => {
    const item = await create({ domaine: 'logiciel', urgent: true, motif_urgence: 'Accueil fermé', clos_par: 'Zoé' });
    expect(await solve([item])).toMatchObject({ waiting: [item.ref], one: { item: { id: item.id }, option: { to: 'resolu' } } });
    expect(await get(item)).toMatchObject({ state: 'ouvert', rev: item.rev });

    const r = (await solve([item], { fields: { solution: 'Version corrigée' } })) as GestureResult;
    expect(r.changed[0]).toMatchObject({ state: 'resolu', fields: { solution: 'Version corrigée' } });
    expect(await undoGesture(atomic, r.undo!)).toMatchObject({ restored: 1, skipped: [] });
    const back = await get(item);
    expect(back.state).toBe('ouvert');
    // Réponses et mises à jour automatiques (« Clos le », « Clos par », « Urgent ») : tout revient.
    expect(back.fields).toEqual(item.fields);
  });

  it('un choix vidé par une réponse revient avec elle', async () => {
    const m = methodeIncident();
    m.version = '1.1.0';
    m.workflows[0]!.transitions![0]!.ask = [{ field: 'solution', required: true }, { field: 'domaine' }];
    await app.call('methods.importDefinition', { definition: m });
    projectId = (await app.call('projects.create', { name: 'P2', methodKey: m.key, methodVersion: '1.1.0' })).id;
    const item = await create({ domaine: 'materiel', cause: 'panne' });
    const r = (await solve([item], { fields: { solution: 'ok', domaine: 'logiciel' } })) as GestureResult;
    expect(r.changed[0]!.fields.cause).toBeUndefined();
    await undoGesture(atomic, r.undo!);
    expect((await get(item)).fields).toEqual({ domaine: 'materiel', cause: 'panne' });
  });

  it('statut remis mais champ devenu obligatoire : le dire, et compter l’élément comme remis', async () => {
    const m = methodeIncident();
    m.version = '1.2.0';
    m.objectTypes[0]!.fields.find((f) => f.key === 'solution')!.requiredWhen = { op: 'eq', field: 'domaine', value: 'logiciel' };
    await app.call('methods.importDefinition', { definition: m });
    projectId = (await app.call('projects.create', { name: 'P3', methodKey: m.key, methodVersion: '1.2.0' })).id;
    const item = await create();
    const r = (await solve([item], { fields: { solution: 'ok' } })) as GestureResult;
    const now = await get(item);
    await app.call('items.update', { id: item.id, rev: now.rev, fields: { domaine: 'logiciel' } });
    const u = await undoGesture(atomic, r.undo!);
    expect(u).toMatchObject({ restored: 1, restoredIds: [item.id], skipped: [{ why: expect.stringContaining('son statut est remis') }] });
    expect(await get(item)).toMatchObject({ state: 'ouvert', fields: { solution: 'ok' } });
  });

  it('une réponse corrigée depuis n’est pas effacée par « Annuler »', async () => {
    const item = await create({ domaine: 'logiciel' });
    const r = (await solve([item], { fields: { solution: 'Provisoire' } })) as GestureResult;
    const now = await get(item);
    await app.call('items.update', { id: item.id, rev: now.rev, fields: { solution: 'Définitive' } });
    await undoGesture(atomic, r.undo!);
    expect(await get(item)).toMatchObject({ state: 'ouvert', fields: { solution: 'Définitive' } });
  });

  it('plusieurs éléments : ceux qui demandent un champ vide sont laissés de côté, avec son nom', async () => {
    const [a, b] = [await create({}), await create({})];
    expect(await solve([a, b])).toMatchObject({ changed: [], skipped: [{ ref: a.ref, why: expect.stringContaining('« Solution »') }, { ref: b.ref }] });
    const filled = await create({ solution: 'Câble changé' });
    expect(await solve([a, filled])).toMatchObject({ changed: [{ id: filled.id, state: 'resolu' }], skipped: [{ ref: a.ref }] });
  });
});

describe('case changée depuis une liste', () => {
  it('le choix qui dépendait de la valeur part avec elle ; « Annuler » remet les deux', async () => {
    const item = await create({ domaine: 'materiel', cause: 'panne' });
    const r = await changeValues(atomic, [item], fieldPatch(def, 'domaine', 'logiciel'), def);
    expect((await get(item)).fields).toEqual({ domaine: 'logiciel' });
    await undoGesture(atomic, r.undo!);
    expect((await get(item)).fields).toEqual({ domaine: 'materiel', cause: 'panne' });
  });

  it('une information que la situation ne demande pas ne s’ouvre pas dans sa case', () => {
    const at = (fields: Item['fields']) => cellEditable(def, { typeKey: 'incident', title: 'x', state: 'ouvert', fields }, 'motif_urgence');
    expect([at({}), at({ urgent: true })]).toEqual([false, true]);
  });
});
