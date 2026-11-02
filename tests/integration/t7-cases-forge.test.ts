/**
 * T7b, étape 8 (leçon L2) : opérations forgées. Une date ou un nom hostile, l'identifiant d'une carte d'un autre projet, d'une carte
 * supprimée, absente ou de forme hostile, une seconde conversion : refusés **en entier**, au point et chez le second poste ; rien n'est
 * écrit nulle part. Montage et forge de `t7-listes-forge.test.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { newId } from '../../src/core/domain/ids';
import { NOTE_METHOD_KEY } from '../fixtures/documents/method';
import { montage, nettoyer, rows, settle } from './doc-versions-montage';

afterEach(nettoyer);

interface OpRow { id: string; method: string; params: string | null; created_ids: string }
const opsOf = (x: BackendApp, method: string) => rows<OpRow>(x, 'SELECT id, method, params, created_ids FROM sync_ops WHERE method = ? ORDER BY rowid', method);
function forge(a: BackendApp, from: OpRow, id: string, method: string, params: unknown): void {
  a.requireSession().db.run(
    `INSERT INTO sync_ops (id, method, params, created_ids, base_revs, account_id, account_name, at, hlc, node, state, reason, transactions, error, point_seq, updated_at)
     SELECT ?, ?, ?, '[]', base_revs, account_id, account_name, at, NULL, node, 'pending', NULL, transactions, NULL, NULL, updated_at FROM sync_ops WHERE id = ?`,
    id, method, JSON.stringify(params), from.id,
  );
}
const stateOf = (a: BackendApp, id: string) => {
  const r = rows<{ state: string; error: string | null }>(a, 'SELECT state, error FROM sync_ops WHERE id = ?', id)[0];
  return r ? { state: r.state, error: r.error ? (JSON.parse(r.error) as { code: string }) : undefined } : undefined;
};
const CASES = (x: BackendApp) => rows<Record<string, unknown>>(x, 'SELECT id, assignee, due_on, converted_item_id, text, done FROM checklist_items ORDER BY id');

async function world() {
  const w = await montage();
  const other = (await w.a.call('projects.create', { name: 'Autre', methodKey: NOTE_METHOD_KEY })).id;
  const card = await w.a.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Carte' });
  const foreign = await w.a.call('items.create', { projectId: other, typeKey: 'action', title: 'Carte d’un autre projet' });
  const gone = await w.a.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'À supprimer' });
  await w.a.call('items.delete', { id: gone.id, rev: gone.rev });
  const made = await w.a.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Créée' });
  const entries = (await w.a.call('checklist.add', { itemId: card.id, text: 'Case' })).entries;
  await w.a.call('checklist.setDetails', { id: entries[0]!.id, assignee: 'Camille', dueOn: '2026-03-10' });
  await w.a.call('checklist.markConverted', { id: entries[0]!.id, itemId: made.id });
  await settle(w.a, w.b);
  return { ...w, card, foreign, gone, made, caseId: entries[0]!.id };
}

describe('T7b : opérations forgées refusées en entier (L2)', () => {
  it('setDetails : date hostile, nom hostile, case inconnue ou de forme hostile', async () => {
    const w = await world();
    const template = opsOf(w.a, 'checklist.setDetails').at(-1)!;
    const forged: [string, Record<string, unknown>][] = [
      ['date inexistante', { id: w.caseId, assignee: 'Forgé-1', dueOn: '2026-02-31' }],
      ['date hostile', { id: w.caseId, assignee: 'Forgé-2', dueOn: '<script>' }],
      ['nom de contrôle', { id: w.caseId, assignee: 'Forgé\u0000-3', dueOn: null }],
      ['nom trop long', { id: w.caseId, assignee: 'F'.repeat(201), dueOn: null }],
      ['case inconnue', { id: newId(), assignee: 'Forgé-5', dueOn: null }],
      ['case de forme hostile', { id: '../x', assignee: 'Forgé-6', dueOn: null }],
    ];
    forged.forEach(([, params], i) => forge(w.a, template, `op-det-${i}`, 'checklist.setDetails', params));
    await w.a.call('sync.syncNow');
    await settle(w.a, w.b);
    forged.forEach(([name], i) => expect(stateOf(w.a, `op-det-${i}`), name).toMatchObject({ state: 'refused' }));
    for (const x of [w.a, w.b, w.p]) {
      expect(CASES(x).map((c) => [c.assignee, c.due_on]), 'la case garde ses valeurs').toEqual([['Camille', '2026-03-10']]);
      expect(JSON.stringify(CASES(x))).not.toContain('Forgé');
    }
  }, 240_000);

  it('markConverted : seconde conversion, carte d’un autre projet, supprimée, inconnue, de forme hostile', async () => {
    const w = await world();
    const template = opsOf(w.a, 'checklist.markConverted').at(-1)!;
    const second = (await w.a.call('checklist.add', { itemId: w.card.id, text: 'Seconde case' })).entries[1]!;
    await settle(w.a, w.b);
    const forged: [string, Record<string, unknown>][] = [
      ['carte d’un autre projet', { id: second.id, itemId: w.foreign.id }],
      ['carte supprimée', { id: second.id, itemId: w.gone.id }],
      ['carte inconnue', { id: second.id, itemId: newId() }],
      ['identifiant hostile', { id: second.id, itemId: '../x' }],
    ];
    forged.forEach(([, params], i) => forge(w.a, template, `op-conv-${i}`, 'checklist.markConverted', params));
    await w.a.call('sync.syncNow');
    await settle(w.a, w.b);
    forged.forEach(([name], i) => expect(stateOf(w.a, `op-conv-${i}`), name).toMatchObject({ state: 'refused' }));
    // Double conversion d'une case déjà convertie, vers une autre carte lisible du projet plus récente : fusion déterministe (la plus petite
    // référence est gardée), donc sans effet ; elle n'écrit rien, la référence d'origine reste partout.
    const later = await w.a.call('items.create', { projectId: w.projectId, typeKey: 'action', title: 'Plus récente' });
    forge(w.a, template, 'op-conv-double', 'checklist.markConverted', { id: w.caseId, itemId: later.id });
    await w.a.call('sync.syncNow');
    await settle(w.a, w.b);
    for (const x of [w.a, w.b, w.p]) {
      const rowsNow = CASES(x);
      expect(rowsNow.find((c) => c.id === w.caseId)!.converted_item_id).toBe(w.made.id);
      expect(rowsNow.find((c) => c.id === second.id)!.converted_item_id).toBeNull();
    }
  }, 240_000);
});
