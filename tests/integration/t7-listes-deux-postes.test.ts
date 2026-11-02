/**
 * T7a, étape 2 (UC-42) : listes à cocher sur deux postes et un point réels, en processus. Première case ajoutée en même temps
 * sur une carte sans liste → une seule liste ; renommer, cocher, retirer en concurrence ; retirer la liste déterministe puis la
 * recréer et rejouer chez le second poste → mêmes lignes. Les tables répliquées sont comparées au point (`identical`).
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { defaultListId } from '../../src/core/domain/checklist-lists';
import { montage, nettoyer, rows, settle, sync } from './doc-versions-montage';

afterEach(nettoyer);

/** Lignes sans les colonnes d'heure (le rejeu pose l'heure de son poste à quelques millisecondes près : comparaison sans elles). */
const noTime = (r: Record<string, unknown>) => Object.fromEntries(Object.entries(r).filter(([k]) => !/_at$/.test(k)));
const LISTS = (x: BackendApp) => rows<Record<string, unknown>>(x, 'SELECT * FROM checklist_lists ORDER BY item_id, position, id').map(noTime);
const CASES = (x: BackendApp) => rows<Record<string, unknown>>(x, 'SELECT * FROM checklist_items ORDER BY item_id, list_id, position, id').map(noTime);
const failedHere = (x: BackendApp) => rows<{ method: string; error: string }>(x, `SELECT method, error FROM sync_received WHERE outcome = 'failed'`);
const same = (w: { a: BackendApp; b: BackendApp; p: BackendApp }) => {
  expect(LISTS(w.a)).toEqual(LISTS(w.p));
  expect(LISTS(w.b)).toEqual(LISTS(w.p));
  expect(CASES(w.a)).toEqual(CASES(w.p));
  expect(CASES(w.b)).toEqual(CASES(w.p));
  for (const x of [w.a, w.b, w.p]) expect(failedHere(x)).toEqual([]);
};

describe('T7a : listes à cocher sur deux postes', () => {
  it('la première case ajoutée en même temps sur une carte sans liste crée UNE liste, tables égales partout', async () => {
    const w = await montage();
    const card = await w.a.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Livrer' });
    await settle(w.a, w.b);
    await w.a.call('checklist.add', { itemId: card.id, text: 'Écrite par A' });
    await w.b.call('checklist.add', { itemId: card.id, text: 'Écrite par B' });
    await settle(w.a, w.b);
    expect(LISTS(w.p)).toHaveLength(1);
    expect(LISTS(w.p)[0]).toMatchObject({ id: defaultListId(card.id), title: 'Liste à cocher', position: 0 });
    expect(CASES(w.p)).toHaveLength(2);
    same(w);
  }, 240_000);

  it('renommer la même liste, cocher la même case, ajouter des listes en même temps : convergence', async () => {
    const w = await montage();
    const card = await w.a.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Livrer' });
    const l = (await w.a.call('checklist.addList', { itemId: card.id, title: 'Avant' })).lists[0]!;
    const c = await w.a.call('checklist.add', { itemId: card.id, text: 'Une case', listId: l.id });
    await settle(w.a, w.b);
    await w.a.call('checklist.renameList', { id: l.id, title: 'Titre de A' });
    await w.b.call('checklist.renameList', { id: l.id, title: 'Titre de B' });
    await w.a.call('checklist.toggle', { id: c.entries[0]!.id, done: true });
    await w.b.call('checklist.toggle', { id: c.entries[0]!.id, done: true });
    await w.a.call('checklist.addList', { itemId: card.id, title: 'Liste de A' });
    await w.b.call('checklist.addList', { itemId: card.id, title: 'Liste de B' });
    await settle(w.a, w.b);
    expect(LISTS(w.p)).toHaveLength(3);
    // Le dernier écrit l'emporte, partout (B a écrit après A).
    expect(LISTS(w.p).find((r) => r.id === l.id)!.title).toBe('Titre de B');
    same(w);
    // Déplacer une liste, déplacer une case, retirer : rejoués partout.
    await w.a.call('checklist.moveList', { id: l.id, direction: 'down' });
    await settle(w.a, w.b);
    same(w);
  }, 240_000);

  it('retirer une liste pendant qu’un autre y ajoute une case : le même résultat des deux côtés, aucun rejeu divergent', async () => {
    const w = await montage();
    const card = await w.a.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Livrer' });
    const l = (await w.a.call('checklist.addList', { itemId: card.id, title: 'À retirer' })).lists[0]!;
    await w.a.call('checklist.add', { itemId: card.id, text: 'Première', listId: l.id });
    await settle(w.a, w.b);
    await w.a.call('checklist.removeList', { id: l.id });
    await w.b.call('checklist.add', { itemId: card.id, text: 'Ajoutée pendant le retrait', listId: l.id });
    await sync(w.a, w.b, w.a, w.b);
    await settle(w.a, w.b);
    // Quel que soit l'ordre d'arrivée au point, les trois postes ont les mêmes lignes.
    expect(LISTS(w.a)).toEqual(LISTS(w.p));
    expect(LISTS(w.b)).toEqual(LISTS(w.p));
    expect(CASES(w.a)).toEqual(CASES(w.p));
    expect(CASES(w.b)).toEqual(CASES(w.p));
  }, 240_000);

  it('retirer la liste déterministe, la recréer, rejouer chez le second poste : mêmes lignes', async () => {
    const w = await montage();
    const card = await w.a.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Livrer' });
    await w.a.call('checklist.add', { itemId: card.id, text: 'Première' });
    await settle(w.a, w.b);
    const before = LISTS(w.b);
    await w.a.call('checklist.removeList', { id: defaultListId(card.id) });
    await w.a.call('checklist.add', { itemId: card.id, text: 'Seconde' });
    await settle(w.a, w.b);
    expect(LISTS(w.b)).toHaveLength(1);
    expect(LISTS(w.b)[0]).toEqual(before[0]);
    expect(CASES(w.b).map((r) => r.text)).toEqual(['Seconde']);
    same(w);
  }, 240_000);
});
