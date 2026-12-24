/**
 * Colonne archivée d'un tableau dont le statut suit la colonne (relevé kanban-1) : elle part avec les cartes qu'elle montre, et elles seules.
 * L'écran, le panneau « Éléments archivés », la recherche et les autres vues donnent la même réponse.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv | undefined;
afterEach(() => {
  env?.cleanup();
  env = undefined;
});

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const projectId = (await app.call('projects.create', { name: 'Nouveau site', methodKey: 'builtin.simple' })).id;
  const at = { projectId, viewKey: 'kanban' };
  const { columns } = await app.call('board.get', at);
  const column = (label: string) => columns.find((c) => c.label === label)!.id;
  const card = async (title: string): Promise<Item> => (await app.call('items.create', { projectId, typeKey: 'action', title }))!;
  const go = (item: Item, to: string) => app.call('items.transition', { id: item.id, rev: item.rev, to });
  /** Comme un dépôt à l'écran : le statut, puis la place. */
  const drop = async (item: Item, to: string, label: string) => {
    const done = await go(item, to);
    await app.call('board.placeCard', { itemId: item.id, viewKey: 'kanban', columnId: column(label) });
    return done;
  };
  const hidden = async () => {
    const own = (await app.call('board.getArchive', at)).columns.flatMap((c) => c.cardIds).sort();
    // Sans tableau nommé : ce que lisent la Liste, le Planning, le Calendrier et les rappels.
    expect((await app.call('board.getArchive', { projectId })).columns.flatMap((c) => c.cardIds).sort()).toEqual(own);
    const found = await app.call('search.run', { query: 'carte', includeArchived: true });
    expect(found.hits.filter((h) => h.state === 'archived').map((h) => h.id).sort()).toEqual(own);
    return own;
  };
  return { app, projectId, at, column, card, go, drop, hidden };
}

describe('archiver la colonne d’un statut', () => {
  it('une carte rouverte depuis la fiche reste ; une carte terminée depuis la fiche part', async () => {
    const { app, at, column, card, go, drop, hidden } = await setup();
    const reopened = await drop(await card('Carte rouverte'), 'terminee', 'Terminée');
    await go(reopened, 'en_cours');
    const finished = await go(await go(await card('Carte finie'), 'en_cours'), 'terminee');
    const { columns } = await app.call('board.archiveColumn', { ...at, id: column('Terminée') });
    expect(columns.map((c) => c.cardIds)).toEqual([[finished.id]]);
    expect(await hidden()).toEqual([finished.id]);
    await app.call('board.restoreColumn', { ...at, id: column('Terminée') });
    expect(await hidden()).toEqual([]);
  });

  it('une colonne vide à l’écran n’emporte rien, même si un geste groupé y a rangé des cartes', async () => {
    const { app, at, column, card, hidden } = await setup();
    const cards = [await card('Carte une'), await card('Carte deux')];
    await app.call('board.moveCards', { ...at, cards: cards.map((c, i) => ({ itemId: c.id, columnId: column('Terminée'), rank: `z${i}` })) });
    await app.call('board.archiveColumn', { ...at, id: column('Terminée') });
    expect(await hidden()).toEqual([]);
  });

  it('une carte qui prend le statut d’une colonne déjà archivée reste visible, même si elle y était partie une première fois', async () => {
    const { app, at, column, card, go, hidden } = await setup();
    const gone = await go(await go(await card('Carte partie'), 'en_cours'), 'terminee');
    await app.call('board.archiveColumn', { ...at, id: column('Terminée') });
    await go(await go(await card('Carte finie plus tard'), 'en_cours'), 'terminee');
    expect(await hidden()).toEqual([gone.id]);
    const reopened = await go(gone, 'en_cours');
    expect(await hidden()).toEqual([]);
    await go(reopened, 'terminee');
    expect(await hidden()).toEqual([]);
    // La colonne restaurée montre les deux.
    await app.call('board.restoreColumn', { ...at, id: column('Terminée') });
    expect(await hidden()).toEqual([]);
  });

  it('carte rangée là mais montrée ailleurs : elle en sort à l’archivage, et le déblocage annulé la laisse visible', async () => {
    const { app, at, column, card, go, drop, hidden } = await setup();
    const reopened = await go(await drop(await card('Carte rouverte'), 'terminee', 'Terminée'), 'en_cours');
    await app.call('board.archiveColumn', { ...at, id: column('Terminée') });
    expect((await app.call('board.get', at)).placements).toEqual([]);
    await app.call('items.undoTransition', { id: reopened.id, rev: reopened.rev });
    expect(await hidden()).toEqual([]);
  });

  it('tableau retiré puis remis : la carte qui a changé de statut entre-temps y reste visible', async () => {
    const { app, projectId, card, go } = await setup();
    const kept = await go(await go(await card('Carte suivie'), 'en_cours'), 'terminee');
    const board = await app.call('board.addBoard', { projectId, name: 'Semaine', typeKeys: ['action'], labelId: null, statusColumns: true });
    const there = { projectId, viewKey: board.viewKey };
    const done = (await app.call('board.get', there)).columns.find((c) => c.label === 'Terminée')!;
    await app.call('board.archiveColumn', { ...there, id: done.id });
    const cardsAway = async () => (await app.call('board.getArchive', there)).columns.flatMap((c) => c.cardIds);
    expect(await cardsAway()).toEqual([kept.id]);
    await app.call('board.retireBoard', { projectId, id: board.id });
    await go(await go(kept, 'en_cours'), 'terminee');
    await app.call('board.restoreBoard', { projectId, id: board.id });
    expect(await cardsAway()).toEqual([]);
  });

  it('« Non » : une carte rangée dans une colonne archivée y reste quand son statut change', async () => {
    const { app, projectId, at, column, card, go, hidden } = await setup();
    await app.call('board.setStatusChoice', { projectId, followsStatus: false });
    const kept = await card('Carte rangée');
    await app.call('board.placeCard', { itemId: kept.id, viewKey: at.viewKey, columnId: column('Terminée') });
    await app.call('board.archiveColumn', { ...at, id: column('Terminée') });
    await go(kept, 'en_cours');
    expect(await hidden()).toEqual([kept.id]);
  });

  it('colonne du premier statut : ses cartes partent, une carte neuve reste visible', async () => {
    const { app, at, column, card, hidden } = await setup();
    const old = await card('Carte ancienne');
    await app.call('board.setIntakeColumn', { ...at, columnId: column('En cours'), previousId: column('À faire'), cardIds: [] });
    await app.call('board.archiveColumn', { ...at, id: column('À faire') });
    expect(await hidden()).toEqual([old.id]);
    await card('Carte neuve');
    expect(await hidden()).toEqual([old.id]);
  });

  it('une colonne ajoutée par la personne garde sa règle : elle part avec les cartes qui y sont rangées', async () => {
    const { app, at, card, hidden } = await setup();
    const kept = await card('Carte en attente');
    const { columns } = await app.call('board.createColumns', { ...at, columns: [{ label: 'En attente', rank: 'zz' }] });
    const own = columns.find((c) => c.label === 'En attente')!;
    await app.call('board.placeCard', { itemId: kept.id, viewKey: at.viewKey, columnId: own.id });
    await app.call('board.archiveColumn', { ...at, id: own.id });
    expect(await hidden()).toEqual([kept.id]);
  });
});
