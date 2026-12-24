/**
 * Relecture d'ensemble de la version 2, sur l'API réelle : annuler un déplacement de plusieurs cartes (kanban-6), « Modifier rapidement »
 * quand la carte change ailleurs (coupures-10), « Annuler » de la Liste qui annule le passage lui-même (kanban-14).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { CallFn } from '../../src/renderer/api/atomic';
import { undoGroupMove } from '../../src/renderer/features/projects/views/group-undo';
import { changedElsewhere, saveQuickEdit, TITLE, type Typed } from '../../src/renderer/features/projects/views/quick-edit';
import { changeStatus, changeValues, undoGesture, type GestureResult } from '../../src/renderer/features/projects/tasks/task-gestures';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

async function setup(titles: string[] = ['Préparer la maquette']) {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const project = await app.call('projects.create', { name: 'Nouveau site', methodKey: 'builtin.simple' });
  const cards: Item[] = [];
  for (const title of titles) cards.push(await app.call('items.create', { projectId: project.id, typeKey: 'action', title }));
  const at = { projectId: project.id, viewKey: 'kanban' };
  const column = (await app.call('board.get', at)).columns;
  const def = (await app.call('projects.get', { id: project.id })).method.definition;
  const get = (id: string) => app.call('items.get', { id });
  const passages = async (id: string) => (await app.call('history.list', { projectId: project.id, limit: 300 })).filter((e) => e.entityId === id && e.action === 'transitioned').sort((a, b) => a.seq - b.seq);
  return { app, project, cards, at, def, get, passages, column: (label: string) => column.find((c) => c.label === label)!.id, batch: await lotOf<CallFn>(app) };
}

describe('annuler un déplacement de plusieurs cartes', () => {
  async function moved() {
    const w = await setup(['A', 'B', 'C']);
    const place = async () => {
      const board = await w.app.call('board.get', w.at);
      return Promise.all(w.cards.map(async (c) => [board.placements.find((p) => p.itemId === c.id)?.columnId ?? null, (await w.get(c.id)).rank]));
    };
    const [todo, doing] = [w.column('À faire'), w.column('En cours')];
    const before = w.cards.map((c, i) => ({ itemId: c.id, columnId: todo, rank: `0000000${i + 1}V` }));
    await w.app.call('board.moveCards', { ...w.at, cards: before });
    const start = await place();
    const after = w.cards.map((c, i) => ({ itemId: c.id, columnId: doing, rank: `0000001${i + 1}V` }));
    await w.app.call('board.moveCards', { ...w.at, cards: after });
    return { ...w, start, place, after, group: { ...w.at, after, before } };
  }

  it('toutes les cartes retrouvent leur colonne et leur place', async () => {
    const w = await moved();
    expect(await undoGroupMove(w.group, w.batch)).toEqual({ back: 3, changed: 0 });
    expect(await w.place()).toEqual(w.start);
  });

  it('une carte déplacée, archivée ou supprimée depuis reste où elle est ; les autres reviennent', async () => {
    const w = await moved();
    const [a, b, c] = w.cards as [Item, Item, Item];
    await w.app.call('board.placeCard', { itemId: a.id, viewKey: 'kanban', columnId: w.column('Terminée') });
    await w.app.call('board.archiveCards', { ...w.at, itemIds: [b.id] });
    expect(await undoGroupMove(w.group, w.batch)).toEqual({ back: 1, changed: 2 });
    const now = await w.place();
    expect([now[0]![0], now[2]]).toEqual([w.column('Terminée'), w.start[2]]);
    await w.app.call('board.moveCards', { ...w.at, cards: [w.after[2]!] });
    await w.app.call('items.delete', { id: c.id, rev: (await w.get(c.id)).rev });
    expect(await undoGroupMove(w.group, w.batch)).toEqual({ back: 0, changed: 3 });
  });
});

describe('« Modifier rapidement » quand la carte change ailleurs', () => {
  it('un autre champ a changé : le titre tapé s’enregistre, l’autre changement reste', async () => {
    const { app, cards: [card], get, batch } = await setup();
    await app.call('items.update', { id: card!.id, rev: card!.rev, fields: { priorite: 'haute' } });
    const typed: Typed = { [TITLE]: { value: 'Dessiner la maquette', base: card!.title } };
    expect(await saveQuickEdit(batch, card!.id, typed)).toEqual({ changed: [] });
    expect(await get(card!.id)).toMatchObject({ title: 'Dessiner la maquette', fields: { priorite: 'haute' } });
  });

  it('le même champ a changé : rien n’est écrit, la valeur du moment est rendue ; confirmer de nouveau garde la saisie', async () => {
    const { app, cards: [card], def, get, batch } = await setup();
    const other = await app.call('items.update', { id: card!.id, rev: card!.rev, title: 'Titre d’une collègue', fields: { priorite: 'haute' } });
    const typed: Typed = { [TITLE]: { value: 'Le mien', base: card!.title }, responsable: { value: 'Nadia', base: '' }, priorite: { value: 'basse', base: '' } };
    const { changed } = await saveQuickEdit(batch, card!.id, typed);
    expect(changed).toEqual([{ key: TITLE, now: 'Titre d’une collègue' }, { key: 'priorite', now: 'haute' }]);
    expect(await get(card!.id)).toEqual(other);
    const field = def.objectTypes.find((t) => t.key === 'action')!.fields.find((f) => f.key === 'priorite')!;
    expect(changedElsewhere(null, changed[0]!.now)).toBe('« Titre » a changé pendant votre saisie : « Titre d’une collègue ».');
    expect(changedElsewhere(field, 'haute')).toBe('« Priorité » a changé pendant votre saisie : « Haute ».');
    expect(changedElsewhere(field, '')).toContain('plus de valeur');
    const again = Object.fromEntries(Object.entries(typed).map(([key, t]) => [key, { ...t, base: changed.find((c) => c.key === key)?.now ?? t.base }]));
    expect(await saveQuickEdit(batch, card!.id, again)).toEqual({ changed: [] });
    expect(await get(card!.id)).toMatchObject({ title: 'Le mien', fields: { responsable: 'Nadia', priorite: 'basse' } });
  });

  it('la même valeur écrite ailleurs n’est pas un conflit ; un champ vidé devient vide', async () => {
    const { app, cards: [card], get, batch } = await setup();
    const now = await app.call('items.update', { id: card!.id, rev: card!.rev, title: 'Pareil', fields: { responsable: 'Nadia' } });
    expect(await saveQuickEdit(batch, card!.id, { [TITLE]: { value: 'Pareil', base: card!.title } })).toEqual({ changed: [] });
    expect((await get(card!.id)).rev).toBe(now.rev); // rien à écrire
    await saveQuickEdit(batch, card!.id, { responsable: { value: '', base: 'Nadia' } });
    expect((await get(card!.id)).fields.responsable ?? null).toBeNull();
  });
});

describe('« Annuler » un statut changé depuis une liste', () => {
  const finish = async (w: Awaited<ReturnType<typeof setup>>, card: Item) => (await changeStatus(w.batch as never, w.def, [card], () => 'terminee')) as GestureResult;

  it('annule le passage lui-même : le motif du blocage et son ancienneté restent ceux d’avant', async () => {
    const w = await setup();
    const card = w.cards[0]!;
    const blocked = await w.app.call('items.transition', { id: card.id, rev: card.rev, to: 'bloquee', comment: 'Attend la charte graphique' });
    const done = await finish(w, blocked);
    expect(await undoGesture(w.batch as never, done.undo!)).toMatchObject({ restored: 1, skipped: [] });
    expect((await w.get(card.id)).state).toBe('bloquee');
    expect((await w.passages(card.id)).map((e) => (e.data as { undo?: boolean }).undo ?? false)).toEqual([false, false, true]);
  });

  it('un autre passage depuis, qui finit au même statut : `items.undoTransition` refuse, l’ancienne voie remet le statut', async () => {
    const w = await setup();
    const card = w.cards[0]!;
    const first = await finish(w, card);
    const again = await w.app.call('items.transition', { id: card.id, rev: first.changed[0]!.rev, to: 'en_cours' });
    const last = await w.app.call('items.transition', { id: card.id, rev: again.rev, to: 'terminee' });
    await expect(w.app.call('items.undoTransition', { id: card.id, rev: last.rev, to: card.state! })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await w.get(card.id)).toEqual(last);
    const r = await undoGesture(w.batch as never, first.undo!);
    expect(r).toMatchObject({ restored: 1, skipped: [] });
    expect((await w.get(card.id)).state).toBe(card.state);
    expect((await w.passages(card.id)).some((e) => (e.data as { undo?: boolean }).undo)).toBe(false);
  });
});

describe('geste de la Liste refusé pour un élément', () => {
  it('dit le problème, jamais « Certaines valeurs sont invalides. »', async () => {
    const w = await setup();
    const card = w.cards[0]!;
    const r = await changeValues(w.batch as never, [card], () => ({ fields: { echeance: 'demain' } }), w.def);
    expect(r).toMatchObject({ changed: [], skipped: [{ ref: card.ref, why: expect.stringContaining('« Échéance »') }] });
    expect(r.skipped[0]!.why).not.toContain('Certaines valeurs');
  });
});
