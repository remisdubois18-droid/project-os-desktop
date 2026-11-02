/**
 * T7b, étape 8 (UC-42) : détails d'une case et conversion sur deux postes et un point réels. Deux postes qui fixent des échéances
 * différentes sur la même case : le dernier écrit l'emporte, mêmes lignes partout. Deux postes qui convertissent la même case en même
 * temps : **deux cartes peuvent exister**, une seule référence reste, les tables convergent (limite écrite).
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { montage, nettoyer, rows, settle } from './doc-versions-montage';

afterEach(nettoyer);

const noTime = (r: Record<string, unknown>) => Object.fromEntries(Object.entries(r).filter(([k]) => !/_at$/.test(k)));
const CASES = (x: BackendApp) => rows<Record<string, unknown>>(x, 'SELECT * FROM checklist_items ORDER BY id').map(noTime);
const failedHere = (x: BackendApp) => rows<{ method: string; error: string }>(x, `SELECT method, error FROM sync_received WHERE outcome = 'failed'`);

describe('T7b : détails et conversion sur deux postes', () => {
  it('échéances différentes sur la même case en même temps : le dernier écrit l’emporte, mêmes lignes partout, aucun échec', async () => {
    const w = await montage();
    const card = await w.a.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Livrer' });
    const c = (await w.a.call('checklist.add', { itemId: card.id, text: 'Case' })).entries[0]!;
    await settle(w.a, w.b);
    await w.a.call('checklist.setDetails', { id: c.id, assignee: 'Camille', dueOn: '2026-03-10' });
    await w.b.call('checklist.setDetails', { id: c.id, assignee: 'Nina', dueOn: '2026-04-20' });
    await settle(w.a, w.b);
    expect(CASES(w.p)[0]).toMatchObject({ assignee: 'Nina', due_on: '2026-04-20' });
    for (const x of [w.a, w.b]) expect(CASES(x)).toEqual(CASES(w.p));
    for (const x of [w.a, w.b, w.p]) expect(failedHere(x)).toEqual([]);
    // L'échéance et le responsable se rejouent aussi après coup (valeur absolue, jamais « ajouter un jour »).
    await w.b.call('checklist.setDetails', { id: c.id, assignee: null, dueOn: null });
    await settle(w.a, w.b);
    for (const x of [w.a, w.b, w.p]) expect(CASES(x)[0]).toMatchObject({ assignee: null, due_on: null });
  }, 240_000);

  it('un poste coche pendant que l’autre fixe l’échéance de la même case : les deux écritures sont gardées partout (la garde se fait champ par champ)', async () => {
    const w = await montage();
    const card = await w.a.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Livrer' });
    const c = (await w.a.call('checklist.add', { itemId: card.id, text: 'Case' })).entries[0]!;
    await settle(w.a, w.b);
    await w.a.call('checklist.setDetails', { id: c.id, assignee: 'Camille', dueOn: '2026-03-10' });
    await w.b.call('checklist.toggle', { id: c.id, done: true });
    await settle(w.a, w.b);
    for (const x of [w.a, w.b, w.p]) expect(CASES(x)[0], 'poste').toMatchObject({ assignee: 'Camille', due_on: '2026-03-10', done: 1 });
    for (const x of [w.a, w.b, w.p]) expect(failedHere(x)).toEqual([]);
  }, 240_000);

  it('deux postes convertissent la même case en même temps : deux cartes peuvent exister, une seule référence reste, tables égales', async () => {
    const w = await montage();
    const card = await w.a.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Livrer' });
    const c = (await w.a.call('checklist.add', { itemId: card.id, text: 'Case à convertir' })).entries[0]!;
    await settle(w.a, w.b);
    const fromA = await w.a.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Case à convertir' });
    const fromB = await w.b.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Case à convertir' });
    await w.a.call('checklist.markConverted', { id: c.id, itemId: fromA.id });
    await w.b.call('checklist.markConverted', { id: c.id, itemId: fromB.id });
    for (let i = 0; i < 4; i++) await settle(w.a, w.b);
    const refs = [w.a, w.b, w.p].map((x) => CASES(x)[0]!.converted_item_id);
    expect([fromA.id, fromB.id]).toContain(refs[0]);
    expect(refs[1]).toBe(refs[0]);
    expect(refs[2]).toBe(refs[0]);
    // Les deux cartes existent bien (limite écrite : « Annuler » n'existe pas).
    for (const x of [w.a, w.b, w.p]) expect(rows(x, `SELECT id FROM items WHERE title = 'Case à convertir'`)).toHaveLength(2);
  }, 240_000);
});
