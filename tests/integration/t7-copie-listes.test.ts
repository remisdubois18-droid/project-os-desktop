/**
 * T7a, étape 5 (UC-16 partiel, UC-42) : la copie d'une carte garde les listes à cocher (titres, textes, ordre ; cases décochées,
 * l'original intact) ; sans le droit d'ajouter une liste, les cases vont à la suite dans une seule liste ; le modèle de carte garde les
 * cases à la suite dans une seule liste « Liste à cocher » (P8). Suite sans React (`card-copy-run.ts`) contre le vrai module.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { runCardCopy, runTemplateCard, type CopyCall, type CopyRights } from '../../src/renderer/features/projects/views/card-copy-run';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const ALL: CopyRights = { readLabels: true, readChecklist: true, attachLabels: true, addEntries: true, addLists: true, placeCard: true, reorder: true };
const callOf = (app: BackendApp): CopyCall => (m, p) => (app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const project = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const type = ((await app.call('projects.get', { id: project.id })).method.definition as MethodDefinition).objectTypes.find((t) => t.key === 'action') as ObjectTypeDef;
  const original = (await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Carte à copier' }))!;
  const avant = (await app.call('checklist.addList', { itemId: original.id, title: 'Avant' })).lists[0]!;
  const apres = (await app.call('checklist.addList', { itemId: original.id, title: 'Après' })).lists[1]!;
  await app.call('checklist.addList', { itemId: original.id, title: 'Vide' });
  await app.call('checklist.add', { itemId: original.id, text: 'Écrire', listId: avant.id });
  const two = await app.call('checklist.add', { itemId: original.id, text: 'Relire', listId: avant.id });
  await app.call('checklist.add', { itemId: original.id, text: 'Envoyer', listId: apres.id });
  await app.call('checklist.toggle', { id: two.lists[0]!.entries[1]!.id, done: true });
  return { app, project, type, original };
}
const shape = (c: Awaited<ReturnType<BackendApp['call']>> & { lists: { title: string; entries: { text: string; done: boolean }[] }[] }) => c.lists.map((l) => [l.title, l.entries.map((e) => [e.text, e.done])]);

describe('T7a : copie de carte avec plusieurs listes', () => {
  it('trois listes : mêmes titres, mêmes textes, même ordre, toutes décochées ; la carte d’origine est intacte', async () => {
    const { app, project, type, original } = await setup();
    const before = await app.call('checklist.list', { itemId: original.id });
    const r = await runCardCopy(callOf(app), original as Item, type, null, ALL);
    expect(r.failures).toEqual([]);
    expect(r.entriesTotal).toBe(3);
    expect(r.entriesDone).toBe(3);
    const copy = await app.call('checklist.list', { itemId: r.item!.id });
    expect(shape(copy as never)).toEqual([['Avant', [['Écrire', false], ['Relire', false]]], ['Après', [['Envoyer', false]]], ['Vide', []]]);
    expect(copy).toMatchObject({ done: 0, total: 3 });
    expect(await app.call('checklist.list', { itemId: original.id })).toEqual(before);
    expect(before.done).toBe(1);
    // +1 carte et rien d'autre : l'étape de la carte d'origine ne change pas.
    expect((await app.call('items.get', { id: original.id }))!.state).toBe(original.state);
    expect((await app.call('items.list', { projectId: project.id })).length).toBe(2);
  });

  it('sans le droit d’ajouter une liste : les cases vont à la suite dans une seule liste « Liste à cocher »', async () => {
    const { app, type, original } = await setup();
    const r = await runCardCopy(callOf(app), original as Item, type, null, { ...ALL, addLists: false });
    expect(r.failures).toEqual([]);
    const copy = await app.call('checklist.list', { itemId: r.item!.id });
    expect(shape(copy as never)).toEqual([['Liste à cocher', [['Écrire', false], ['Relire', false], ['Envoyer', false]]]]);
  });

  it('droit de lecture ou d’ajout partiel : la copie dit ce qu’elle n’a pas pu faire, la carte est créée', async () => {
    const { app, type, original } = await setup();
    const noRead = await runCardCopy(callOf(app), original as Item, type, null, { ...ALL, readChecklist: false });
    expect(noRead.item).not.toBeNull();
    expect(noRead.entriesTotal).toBe(0);
    expect((await app.call('checklist.list', { itemId: noRead.item!.id })).lists).toEqual([]);
    const noAdd = await runCardCopy(callOf(app), original as Item, type, null, { ...ALL, addEntries: false });
    expect(noAdd.failures.map((f) => [f.stage, f.message])).toEqual([['entries', 'Vous ne pouvez pas ajouter de case à la liste.']]);
  });

  it('échec au milieu : la suite s’arrête, ce qui est écrit reste, la phrase de l’écran le dit par le nombre de cases reprises', async () => {
    const { app, type, original } = await setup();
    let n = 0;
    const flaky: CopyCall = async (m, p) => {
      if (m === 'checklist.add' && (n += 1) === 2) throw Object.assign(new Error('Refus simulé'), { code: 'FORBIDDEN' });
      return callOf(app)(m, p);
    };
    const r = await runCardCopy(flaky, original as Item, type, null, ALL);
    expect(r.failures.map((f) => f.stage)).toEqual(['entries']);
    expect(r.entriesDone).toBe(1);
    expect(r.entriesTotal).toBe(3);
    expect((await app.call('checklist.list', { itemId: r.item!.id })).total).toBe(1);
  });
});

describe('T7a : modèle de carte (P8)', () => {
  it('une carte créée depuis un modèle reçoit ses cases à la suite dans une seule liste « Liste à cocher » (les titres de listes ne sont pas gardés)', async () => {
    const { app, project } = await setup();
    const made = await runTemplateCard(callOf(app), project.id, { typeKey: 'action', fields: {}, labelNames: [], entries: ['Un', 'Deux', 'Trois'] }, 'Depuis le modèle', null, { readLabels: true, attachLabels: true, addEntries: true, placeCard: true });
    expect(made.failures).toEqual([]);
    const list = await app.call('checklist.list', { itemId: made.item!.id });
    expect(shape(list as never)).toEqual([['Liste à cocher', [['Un', false], ['Deux', false], ['Trois', false]]]]);
  });
  it('enregistrer une carte à trois listes en modèle garde les cases à la suite (aucune migration de `boards`)', async () => {
    const { app, project, original } = await setup();
    await app.call('board.saveTemplate', { projectId: project.id, typeKey: 'action', title: 'Modèle', fields: {}, labelNames: [], entries: (await app.call('checklist.list', { itemId: original.id })).entries.map((e) => e.text) } as never);
    const rows = app.requireSession().db.all<{ text: string }>('SELECT text FROM board_card_template_entries ORDER BY position');
    expect(rows.map((r) => r.text)).toEqual(['Écrire', 'Relire', 'Envoyer']);
  });
});
