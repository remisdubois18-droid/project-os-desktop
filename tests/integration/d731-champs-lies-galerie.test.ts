/** D-731, D-732 et D-734 par l'API réelle : contrôles à l'écriture, pièce retirée, duplication, fusion de doublons, images d'une galerie. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { fileLink } from '../../src/core/domain/link-fields';
import { performMerge, readMergeSource, undoMerge } from '../../src/renderer/features/projects/merge/merge-run';
import { runCardCopy } from '../../src/renderer/features/projects/views/card-copy-run';
import type { CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';
import { methodeTotaux } from '../fixtures/totaux';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const methode = (): MethodDefinition => {
  const def = methodeTotaux();
  return { ...def, objectTypes: def.objectTypes.map((t) => (t.key === 'action' ? { ...t, fields: [...t.fields, { key: 'lots', label: 'Lots concernés', type: 'references' as const, refType: 'lot' }, { key: 'photo', label: 'Photo', type: 'file' as const }] } : t)) };
};
let env: TestEnv;
let app: BackendApp;
let projectId: string;
beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: methode() });
  projectId = (await app.call('projects.create', { name: 'P', methodKey: 'essai.totaux' })).id;
});
afterEach(() => env.cleanup());

const make = (title: string, fields: FieldValues = {}, typeKey = 'action') => app.call('items.create', { projectId, typeKey, title, fields });
const get = (i: Pick<Item, 'id'>) => app.call('items.get', { id: i.id });
const set = async (i: Pick<Item, 'id'>, fields: FieldValues) => app.call('items.update', { id: i.id, rev: (await get(i)).rev, fields });
async function attach(i: Pick<Item, 'id'>, name: string, bytes = PNG) {
  const path = join(env.root, name);
  writeFileSync(path, bytes);
  const f = (await app.call('cardfile.add', { itemId: i.id, sourcePath: path })).files.find((x) => x.fileName === name)!;
  return { id: f.id, link: fileLink(f.id, f.fileName) };
}

describe('plusieurs éléments', () => {
  it('garde l’ordre ; refuse un inconnu, un autre type et soi-même ; un ancien supprimé n’empêche pas d’écrire', async () => {
    const [a, b, c] = [await make('Lot A', {}, 'lot'), await make('Lot B', {}, 'lot'), await make('Lot C', {}, 'lot')];
    const x = await make('Action', { lots: [b.id, a.id] });
    expect(x.fields.lots).toEqual([b.id, a.id]);
    const other = await make('Autre');
    for (const bad of ['inconnu', other.id, x.id]) await expect(set(x, { lots: [a.id, bad] })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('items.delete', { id: a.id, rev: (await get(a)).rev });
    expect((await set(x, { lots: [b.id, a.id, c.id] })).fields.lots).toEqual([b.id, a.id, c.id]);
    await expect(set(other, { lots: [a.id] })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await set(x, { lots: [] })).fields.lots).toBeUndefined();
  });
});

describe('un élément désigné est à la corbeille', () => {
  const pair = async () => {
    const [a, b, c] = [await make('Lot A', {}, 'lot'), await make('Lot B', {}, 'lot'), await make('Lot C', {}, 'lot')];
    const x = await make('Action', { lots: [a.id, c.id], lot: a.id });
    await app.call('items.delete', { id: c.id, rev: (await get(c)).rev });
    return { a, b, c, x };
  };
  it('« Annuler » le remet, une écriture ordinaire non', async () => {
    const { a, b, c, x } = await pair();
    await set(x, { lots: [b.id] });
    await expect(set(x, { lots: [a.id, c.id] })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('items.update', { id: x.id, rev: (await get(x)).rev, fields: { lots: [a.id, c.id] }, undo: true })).fields.lots).toEqual([a.id, c.id]);
  });
  it('la carte se copie sans lui', async () => {
    const { a, x } = await pair();
    const type = methode().objectTypes.find((t) => t.key === 'action')!;
    const done = await runCardCopy(app.call.bind(app) as unknown as CopyCall, await get(x), type, null);
    expect(done.failures).toEqual([]);
    expect(done.item!.fields).toMatchObject({ lots: [a.id], lot: a.id });
  });
  it('deux doublons se fusionnent sans lui', async () => {
    const { a, x } = await pair();
    const keep = await make('Action');
    const call = app.call.bind(app) as unknown as CopyCall;
    const atomic = await lotOf<CopyCall>(app);
    const done = await performMerge(call, atomic, await readMergeSource(call, projectId, [keep.id, x.id]), { keepId: keep.id, picks: {} });
    expect((await get(keep)).fields.lots).toEqual([a.id]);
    await undoMerge(call, atomic, done);
    expect((await get(keep)).fields.lots ?? null).toBeNull();
  });
});

describe('fichier ou image', () => {
  it('ne désigne qu’une pièce jointe à cet élément, sous son vrai nom ; la pièce retirée quitte le champ', async () => {
    const x = await make('Action');
    const other = await make('Autre');
    const [plan, vue, ailleurs] = [await attach(x, 'plan.pdf', Buffer.from('%PDF-1.4')), await attach(x, 'vue.png'), await attach(other, 'ailleurs.png')];
    await expect(make('Création', { photo: [plan.link] })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(set(x, { photo: [ailleurs.link] })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(set(x, { photo: [fileLink(plan.id, 'autre-nom.pdf')] })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await set(x, { photo: [plan.link, vue.link] })).fields.photo).toEqual([plan.link, vue.link]);
    // Retirer du champ laisse la pièce ; retirer la pièce la fait quitter le champ, avec une ligne à l'historique.
    await set(x, { photo: [vue.link] });
    expect((await app.call('cardfile.list', { itemId: x.id })).files).toHaveLength(2);
    const { rev } = await get(x);
    await app.call('cardfile.remove', { id: vue.id });
    const now = await get(x);
    expect(now.fields.photo ?? null).toBeNull();
    expect(now.rev).toBeGreaterThan(rev);
    expect((await app.call('history.list', { projectId, limit: 20 })).some((e) => e.entityId === x.id && e.changes.some((c) => c.field === 'fields.photo'))).toBe(true);
    // Une pièce que le champ ne désigne pas s'en va sans toucher l'élément.
    await app.call('cardfile.remove', { id: plan.id });
    expect((await get(x)).rev).toBe(now.rev);
  });
});

describe('fusion de doublons', () => {
  it('le champ suit la pièce copiée, les autres éléments désignent celui qui reste ; « Annuler » remet tout', async () => {
    const def = methode();
    def.key = 'essai.fusion';
    def.objectTypes.find((t) => t.key === 'reserve')!.fields = [{ key: 'actions', label: 'Actions', type: 'references', refType: 'action' }];
    await app.call('methods.importDefinition', { definition: def });
    projectId = (await app.call('projects.create', { name: 'Q', methodKey: 'essai.fusion' })).id;
    const [keep, drop, third] = [await make('Poser les prises'), await make('Poser les prises !'), await make('Peindre')];
    const vue = await attach(drop, 'vue.png');
    await set(drop, { photo: [vue.link] });
    const both = await make('Réserve 1', { actions: [drop.id, third.id, keep.id] }, 'reserve');
    const one = await make('Réserve 2', { actions: [third.id, drop.id] }, 'reserve');
    const call = app.call.bind(app) as unknown as CopyCall;
    const atomic = await lotOf<CopyCall>(app);
    const done = await performMerge(call, atomic, await readMergeSource(call, projectId, [keep.id, drop.id]), { keepId: keep.id, picks: {} });
    const [file] = (await app.call('cardfile.list', { itemId: keep.id })).files;
    expect(file!.id).not.toBe(vue.id);
    expect((await get(keep)).fields.photo).toEqual([fileLink(file!.id, 'vue.png')]);
    expect((await get(both)).fields.actions).toEqual([keep.id, third.id]);
    expect((await get(one)).fields.actions).toEqual([third.id, keep.id]);
    await undoMerge(call, atomic, done);
    expect((await get(keep)).fields.photo ?? null).toBeNull();
    expect((await get(drop)).fields.photo).toEqual([vue.link]);
    expect((await get(both)).fields.actions).toEqual([drop.id, third.id, keep.id]);
    expect((await get(one)).fields.actions).toEqual([third.id, drop.id]);
    expect((await app.call('cardfile.list', { itemId: keep.id })).files).toEqual([]);
  });
});

describe('images de la galerie', () => {
  it('la première image jointe, ou la couverture choisie ; jamais un autre fichier ni un autre projet', async () => {
    const x = await make('Action');
    const sans = await make('Sans image');
    await attach(x, 'note.txt', Buffer.from('texte'));
    await attach(sans, 'note2.txt', Buffer.from('texte'));
    const [un, deux] = [await attach(x, 'un.png'), await attach(x, 'deux.png')];
    expect(await app.call('board.getImages', { projectId })).toEqual({ projectId, images: { [x.id]: un.id }, shown: [un.id, deux.id] });
    await app.call('board.setCover', { itemId: x.id, cover: { fileId: deux.id } });
    expect((await app.call('board.getImages', { projectId })).images).toEqual({ [x.id]: deux.id });
    await app.call('board.setCover', { itemId: x.id, cover: { color: 'rose' } });
    expect((await app.call('board.getImages', { projectId })).images).toEqual({ [x.id]: un.id });
    const vide = await app.call('projects.create', { name: 'Vide', methodKey: 'essai.totaux' });
    expect((await app.call('board.getImages', { projectId: vide.id })).images).toEqual({});
  });
});
