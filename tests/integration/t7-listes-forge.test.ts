/**
 * T7a, étape 2 (leçon L2) : opérations forgées. Un identifiant reçu (carte, liste, identifiant imposé) d'une autre carte, d'un
 * autre projet, de forme hostile ou d'un élément sans trait « action » est refusé **en entier**, au point et chez le second poste :
 * aucune ligne écrite nulle part. Montage et forge de `sec-replay-noyau-identifiants.test.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { newId } from '../../src/core/domain/ids';
import { NOTE_METHOD_KEY } from '../fixtures/documents/method';
import { montage, nettoyer, rows, settle } from './doc-versions-montage';

afterEach(nettoyer);

interface OpRow { id: string; method: string; params: string | null; created_ids: string }
const opsOf = (x: BackendApp, method: string) => rows<OpRow>(x, 'SELECT id, method, params, created_ids FROM sync_ops WHERE method = ? ORDER BY rowid', method);

function forge(a: BackendApp, from: OpRow, id: string, method: string, params: unknown, createdIds: string[]): void {
  a.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
     SELECT ?, ?, ?, ?, base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
    id, method, JSON.stringify(params), JSON.stringify(createdIds), from.id,
  );
}
const stateOf = (a: BackendApp, id: string) => {
  const r = rows<{ state: string; error: string | null }>(a, 'SELECT state, error FROM sync_ops WHERE id = ?', id)[0];
  return r ? { state: r.state, error: r.error ? (JSON.parse(r.error) as { code: string }) : undefined } : undefined;
};
const nothingNamed = (xs: BackendApp[], marker: string) => {
  for (const x of xs) {
    expect(rows(x, `SELECT id FROM checklist_items WHERE text = ?`, marker), 'cases').toEqual([]);
    expect(rows(x, `SELECT id FROM checklist_lists WHERE title = ?`, marker), 'listes').toEqual([]);
  }
};

async function world() {
  const w = await montage();
  const other = (await w.a.call('projects.create', { name: 'Autre', methodKey: NOTE_METHOD_KEY })).id;
  const card = await w.a.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Carte' });
  const sibling = await w.a.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Carte sœur' });
  const foreignCard = await w.a.call('items.create', { projectId: other, typeKey: 'action', title: 'Carte d’un autre projet' });
  const note = await w.a.call('items.create', { projectId: w.projectId, typeKey: 'note', title: 'Une note' });
  const list = (await w.a.call('checklist.addList', { itemId: card.id, title: 'Liste' })).lists[0]!;
  const siblingList = (await w.a.call('checklist.addList', { itemId: sibling.id, title: 'Liste sœur' })).lists[0]!;
  const foreignList = (await w.a.call('checklist.addList', { itemId: foreignCard.id, title: 'Liste étrangère' })).lists[0]!;
  await w.a.call('checklist.add', { itemId: card.id, text: 'Case', listId: list.id });
  await settle(w.a, w.b);
  return { ...w, card, sibling, foreignCard, note, list, siblingList, foreignList };
}

describe('T7a : opérations forgées refusées en entier (L2)', () => {
  it('checklist.add : liste d’une autre carte ou d’un autre projet (avec la carte d’origine), inconnue, de forme hostile', async () => {
    const w = await world();
    const template = opsOf(w.a, 'checklist.add').at(-1)!;
    let n = 0;
    const cases: [string, string][] = [
      ['autre carte', w.siblingList.id],
      ['autre projet', w.foreignList.id],
      ['inconnue', newId()],
      ['hostile', '../x'],
    ];
    for (const [name, listId] of cases) {
      n += 1;
      forge(w.a, template, `op-add-${n}`, 'checklist.add', { itemId: w.card.id, text: `Forgée ${name}`, listId }, [newId()]);
    }
    await w.a.call('sync.syncNow');
    await settle(w.a, w.b);
    for (let i = 1; i <= n; i++) expect(stateOf(w.a, `op-add-${i}`), `op ${i}`).toMatchObject({ state: 'refused' });
    for (const [name] of cases) nothingNamed([w.a, w.b, w.p], `Forgée ${name}`);
  }, 240_000);

  it('checklist.addList : élément sans trait « action », identifiant imposé hostile ou absent, titre hostile', async () => {
    const w = await world();
    const template = opsOf(w.a, 'checklist.addList').at(-1)!;
    const forged: [string, Record<string, unknown>, string[]][] = [
      ['note', { itemId: w.note.id, title: 'Forgée note' }, [newId()]],
      ['identifiant hostile', { itemId: w.card.id, title: 'Forgée hostile' }, ['../x']],
      ['identifiant long', { itemId: w.card.id, title: 'Forgée longue' }, ['x'.repeat(64)]],
      ['aucun identifiant imposé', { itemId: w.card.id, title: 'Forgée sans identifiant' }, []],
      ['titre trop long', { itemId: w.card.id, title: 'x'.repeat(101) }, [newId()]],
      ['titre de contrôle', { itemId: w.card.id, title: 'a\u0000b' }, [newId()]],
    ];
    forged.forEach(([, params, ids], i) => forge(w.a, template, `op-list-${i}`, 'checklist.addList', params, ids));
    await w.a.call('sync.syncNow');
    await settle(w.a, w.b);
    forged.forEach(([name], i) => expect(stateOf(w.a, `op-list-${i}`), name).toMatchObject({ state: 'refused' }));
    for (const [, params] of forged) nothingNamed([w.a, w.b, w.p], String(params.title));
    // Les trois listes du montage seulement : aucune forgée n'est entrée.
    expect(rows(w.p, 'SELECT id FROM checklist_lists').length).toBe(3);
  }, 240_000);

  it('renameList, removeList, moveList : liste inconnue ou de forme hostile', async () => {
    const w = await world();
    const rename = opsOf(w.a, 'checklist.addList').at(-1)!;
    const bad = [newId(), '../x'];
    bad.forEach((id, i) => {
      forge(w.a, rename, `op-ren-${i}`, 'checklist.renameList', { id, title: `Forgée renommée ${i}` }, []);
      forge(w.a, rename, `op-rem-${i}`, 'checklist.removeList', { id }, []);
      forge(w.a, rename, `op-mov-${i}`, 'checklist.moveList', { id, direction: 'down' }, []);
    });
    await w.a.call('sync.syncNow');
    await settle(w.a, w.b);
    // Refusées en entier. (Le compte d'essai écrit dans les deux projets : une liste d'un autre projet lui est permise ; le refus
    // pour un compte sans droit sur ce projet est essayé à l'étape de l'API, `t7-listes-api.test.ts`.)
    for (const prefix of ['op-ren', 'op-rem', 'op-mov']) bad.forEach((_, i) => expect(stateOf(w.a, `${prefix}-${i}`), `${prefix}-${i}`).toMatchObject({ state: 'refused' }));
    for (const x of [w.a, w.b, w.p]) {
      expect(rows(x, `SELECT id FROM checklist_lists WHERE title LIKE 'Forgée%'`)).toEqual([]);
    }
  }, 240_000);
});
