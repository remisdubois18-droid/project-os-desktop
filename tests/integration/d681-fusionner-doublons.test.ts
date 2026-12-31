/** D-681 : fusionner deux éléments en double, puis « Annuler ». Par l'API réelle et le lot de l'écran. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { Item } from '../../src/core/contracts/entities';
import { halvesOf } from '../../src/core/domain/day-halves';
import type { MergePick } from '../../src/core/merge/item-merge';
import type { Atomic } from '../../src/renderer/api/atomic';
import { performMerge, readMergeSource, undoMerge, type MergeDone } from '../../src/renderer/features/projects/merge/merge-run';
import type { CopyCall } from '../../src/renderer/features/projects/project-copy/project-copy-run';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

let env: TestEnv;
let app: BackendApp;
let call: CopyCall;
let atomic: Atomic<CopyCall>;
let projectId: string;
const make = (title: string, fields: Record<string, string> = {}, more: { parentId?: string } = {}) => app.call('items.create', { projectId, typeKey: 'action', title, fields, ...more });
const get = (i: Item) => app.call('items.get', { id: i.id });
const merge = async (keep: Item, drop: Item, picks: Record<string, MergePick> = {}, lot = atomic): Promise<MergeDone> =>
  performMerge(call, lot, await readMergeSource(call, projectId, [keep.id, drop.id]), { keepId: keep.id, picks });

/** Tout ce que l'on voit d'un élément, sans les dates ni les versions. */
const seen = async (i: Item) => {
  const { title, fields, phase, parentId, deletedAt, state, deadline } = await get(i);
  const lists = (await app.call('checklist.list', { itemId: i.id })).lists.map((l) => [l.title, l.entries.map((e) => [e.text, e.done, e.assignee])]);
  const comments = (await app.call('comment.list', { itemId: i.id })).comments.filter((c) => !c.deletedAt).map((c) => c.text);
  const files = (await app.call('cardfile.list', { itemId: i.id })).files.map((f) => [f.fileName, f.state]);
  const labels = (await app.call('label.get', { projectId })).assignments.filter((a) => a.itemId === i.id).length;
  const links = (await app.call('links.list', { projectId, itemId: i.id })).map((l) => [l.fromId, l.toId, l.kind, l.lagDays ?? 0]);
  return { title, fields, phase, parentId, deleted: deletedAt !== null, state, deadline, lists, comments, files, labels, links };
};

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Fusion' });
  projectId = (await app.call('projects.create', { name: 'Projet', methodKey: 'builtin.simple' })).id;
  call = app.call.bind(app) as unknown as CopyCall;
  atomic = await lotOf<CopyCall>(app);
});
afterEach(() => env.cleanup());

async function richPair() {
  const keep = await make('Commander les écrans', { echeance: '2027-02-01' });
  const drop = await make('Commander les écrans !', { echeance: '2027-02-10', responsable: 'Jeanne Martin' });
  const child = await make('Demander un devis', {}, { parentId: drop.id });
  const before = await make('Choisir le modèle');
  await app.call('links.create', { projectId, fromId: drop.id, toId: before.id, kind: 'depends_on', lagDays: 2 });
  await app.call('links.create', { projectId, fromId: drop.id, toId: keep.id, kind: 'depends_on' });
  const { labels } = await app.call('label.create', { projectId, name: 'Urgent', color: 'rouge' });
  await app.call('label.attach', { itemId: drop.id, labelId: labels[0]!.id });
  await app.call('checklist.add', { itemId: keep.id, text: 'Appeler' });
  const list = await app.call('checklist.add', { itemId: drop.id, text: 'appeler' });
  await app.call('checklist.toggle', { id: list.entries[0]!.id, done: true });
  const more = await app.call('checklist.add', { itemId: drop.id, text: 'Confirmer' });
  await app.call('checklist.setDetails', { id: more.entries.at(-1)!.id, assignee: 'Jeanne Martin', dueOn: null });
  await app.call('comment.add', { itemId: drop.id, text: 'Vu avec @Jeanne, devis@exemple-sa.fr' });
  await app.call('items.setScheduling', { id: drop.id, constraint: null, deadline: '2027-03-01' });
  mkdirSync(env.root, { recursive: true });
  const path = join(env.root, 'devis.txt');
  writeFileSync(path, 'Devis de la Société Exemple');
  await app.call('cardfile.add', { itemId: drop.id, sourcePath: path });
  return { keep, drop, child, before };
}

describe('fusionner', () => {
  it('un fil recopié garde ses réponses et reste réglé ; « Annuler » le retire en entier (D-1390)', async () => {
    const [keep, drop] = [await make('Gardé'), await make('Doublon')];
    const premier = (await app.call('comment.add', { itemId: drop.id, text: 'Quel modèle ?' })).comments[0]!;
    await app.call('comment.add', { itemId: drop.id, text: 'Le petit', replyTo: premier.id });
    await app.call('comment.settle', { id: premier.id, settled: true });
    const done = await merge(keep, drop);
    const fil = (await app.call('comment.list', { itemId: keep.id })).comments;
    expect(fil.map((c) => [c.text.split('\n')[1], c.replyTo ?? null, c.settled !== undefined])).toEqual([['Quel modèle ?', null, true], ['Le petit', fil[0]!.id, false]]);
    await undoMerge(call, atomic, done);
    expect((await app.call('comment.list', { itemId: keep.id })).comments.every((c) => c.deletedAt !== null && !c.settled)).toBe(true);
    expect((await app.call('comment.list', { itemId: drop.id })).count).toBe(2);
  });

  it('réunit tout sur l’élément gardé ; « Annuler » remet chacun comme avant', async () => {
    const { keep, drop, child, before } = await richPair();
    const all = [keep, drop, child, before];
    const was = await Promise.all(all.map(seen));
    const done = await merge(keep, drop, { echeance: 'drop' });
    const now = await seen(keep);
    expect(now).toMatchObject({ title: 'Commander les écrans', deleted: false, labels: 1, deadline: '2027-03-01', fields: { echeance: '2027-02-10', responsable: 'Jeanne Martin' } });
    expect(now.lists[0]![1]).toEqual([['Appeler', true, null], ['Confirmer', false, 'Jeanne Martin']]);
    expect(now.comments).toHaveLength(1);
    expect(now.comments[0]).toMatch(new RegExp(`, le \\d\\d/\\d\\d/\\d{4}, sur ${drop.ref} :\\nVu avec @ Jeanne, devis@exemple-sa\\.fr$`));
    expect(now.files).toEqual([['devis.txt', 'available']]);
    expect(now.links).toContainEqual([keep.id, before.id, 'depends_on', 2]);
    expect(now.links).not.toContainEqual([keep.id, keep.id, 'depends_on', 0]);
    expect((await get(child)).parentId).toBe(keep.id);
    expect((await get(drop)).deletedAt).not.toBeNull();

    const copy = (await app.call('cardfile.list', { itemId: keep.id })).files[0]!.absolutePath!;
    await undoMerge(call, atomic, done);
    expect(await Promise.all(all.map(seen))).toEqual(was);
    expect(existsSync(copy)).toBe(false);
    expect((await app.call('cardfile.list', { itemId: drop.id })).files[0]!.state).toBe('available');
  });

  it('chaque demi-journée suit la date retenue, et « Annuler » remet les siennes (D-1368)', async () => {
    const dates = (debut: string, echeance: string) => ({ debut, echeance });
    const [keep, drop] = [await make('Former', dates('2027-02-01', '2027-02-03')), await make('Former !', dates('2027-02-01', '2027-02-05'))];
    await app.call('items.setScheduling', { id: keep.id, halves: { start: true, end: false } });
    await app.call('items.setScheduling', { id: drop.id, halves: { start: false, end: true } });
    const marks = async () => halvesOf(await get(keep));
    const kept = await merge(keep, drop);
    expect([await marks(), kept.plan.left.other]).toEqual([{ start: true, end: false }, ['demi-journée de début ou de fin']]);
    await undoMerge(call, atomic, kept);
    const taken = await merge(await get(keep), await get(drop), { echeance: 'drop' });
    expect([await marks(), (await get(keep)).fields.echeance]).toEqual([{ start: true, end: true }, '2027-02-05']);
    await undoMerge(call, atomic, taken);
    expect([await marks(), (await get(keep)).fields.echeance]).toEqual([{ start: true, end: false }, '2027-02-03']);
  });

  it('rien n’est écrit si le geste est coupé avant la fin', async () => {
    const { keep, drop, child, before } = await richPair();
    const all = [keep, drop, child, before];
    const was = await Promise.all(all.map(seen));
    await expect(merge(keep, drop, {}, await lotOf<CopyCall>(app, { cut: true }))).rejects.toThrow('Coupure');
    expect(await Promise.all(all.map(seen))).toEqual(was);
    await expect(merge(keep, drop, {}, await lotOf<CopyCall>(app, { fail: (m) => m === 'items.delete' }))).rejects.toThrow('Refus simulé');
    expect(await Promise.all(all.map(seen))).toEqual(was);
  });

  it('refuse d’écrire sur un choix périmé, et d’annuler après un changement', async () => {
    const [keep, drop] = [await make('A'), await make('A')];
    const old = await readMergeSource(call, projectId, [keep.id, drop.id]);
    await app.call('items.update', { id: drop.id, rev: drop.rev, title: 'A corrigé' });
    await expect(performMerge(call, atomic, old, { keepId: keep.id, picks: {} })).rejects.toThrow('vient de changer');
    const done = await merge(keep, drop);
    await app.call('comment.add', { itemId: keep.id, text: 'Ajouté après' });
    await expect(undoMerge(call, atomic, done)).rejects.toThrow('a changé depuis');
    expect((await get(drop)).deletedAt).not.toBeNull();
  });

  it('un seul « Annuler » : rejoué, il est refusé', async () => {
    const [keep, drop] = [await make('A'), await make('A')];
    const done = await merge(keep, drop);
    await undoMerge(call, atomic, done);
    await expect(undoMerge(call, atomic, done)).rejects.toThrow('a changé depuis');
    expect((await get(drop)).deletedAt).toBeNull();
  });

  it('une pièce modifiée hors de l’application reste avec l’élément retiré, et c’est dit', async () => {
    const { keep, drop } = await richPair();
    writeFileSync((await app.call('cardfile.list', { itemId: drop.id })).files[0]!.absolutePath!, 'Contenu changé à la main, plus long');
    const done = await merge(keep, drop);
    expect(done.plan.left.files).toEqual(['devis.txt']);
    expect((await app.call('cardfile.list', { itemId: keep.id })).files).toEqual([]);
  });

  it('modifiée à taille égale, une pièce n’est ni recopiée en silence, ni effacée par « Annuler »', async () => {
    const { keep, drop } = await richPair();
    const pathOf = async (i: Item) => (await app.call('cardfile.list', { itemId: i.id })).files[0]!.absolutePath!;
    const text = 'Devis de la Société Exemple';
    const edited = text.replace('Devis', 'Offre');
    writeFileSync(await pathOf(drop), edited);
    const first = await merge(keep, drop);
    expect(first.filesLeft).toEqual(['devis.txt']);
    expect(await undoMerge(call, atomic, first)).toBe(0);
    writeFileSync(await pathOf(drop), text);
    const done = await merge(keep, drop);
    expect(done.filesLeft).toEqual([]);
    const copy = await pathOf(keep);
    writeFileSync(copy, edited);
    expect(await undoMerge(call, atomic, done)).toBe(1);
    expect(readFileSync(copy, 'utf8')).toBe(edited);
    expect((await get(drop)).deletedAt).toBeNull();
  });

  it('« Annuler » défait aussi ce que les automatismes ont fait, sans les relancer', async () => {
    await app.call('flow.save', { projectId, name: 'Relire', spec: { typeKey: 'action', only: [], when: { kind: 'field', field: 'priorite' }, then: [{ kind: 'create', typeKey: 'action', title: 'Vérifier : {titre}', days: null, samePerson: true, child: false }] } });
    const [keep, drop] = [await make('A', { priorite: 'normale' }), await make('A', { priorite: 'haute' })];
    const count = async () => (await app.call('items.list', { projectId })).filter((i) => !i.deletedAt && i.title.startsWith('Vérifier')).length;
    const done = await merge(keep, drop, { priorite: 'drop' });
    expect(await count()).toBe(1);
    await undoMerge(call, atomic, done);
    expect(await count()).toBe(0);
  });

  it('une pièce ne se recopie pas d’un projet à l’autre', async () => {
    const { drop } = await richPair();
    const other = await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' });
    const there = await app.call('items.create', { projectId: other.id, typeKey: 'action', title: 'Ailleurs', fields: {} });
    const [file] = (await app.call('cardfile.list', { itemId: drop.id })).files;
    await expect(app.call('cardfile.add', { itemId: there.id, copyOf: file!.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('deux types différents ne se fusionnent pas', async () => {
    const [a, b] = [await make('A'), await app.call('items.create', { projectId, typeKey: 'risque', title: 'A', fields: {} })];
    await expect(merge(a, b)).rejects.toThrow('même type');
  });
});
