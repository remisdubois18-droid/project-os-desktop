/**
 * BAO-3 — écritures de la vue Gantt et « Annuler » par les méthodes existantes (`projects/gantt/gantt-write.ts`), avec un faux `call` qui garde chaque
 * appel. Annulation sur le modèle de `automation-undo.ts` : relire, comparer à la valeur écrite, réécrire l'ancienne avec le `rev` frais.
 */
import { describe, expect, it } from 'vitest';
import { createLink, deleteLink, undoChange, writeDates, type GanttCall } from '../../src/renderer/features/projects/gantt/gantt-write';
import { CHANGED_SINCE, LINK_EXISTS, LINK_SAME } from '../../src/renderer/features/projects/gantt/gantt-messages';

function fake(state: { fields: Record<string, unknown>; rev: number; deletedAt?: string | null; fail?: string }) {
  const calls: [string, unknown][] = [];
  const call = (async (method: string, params: Record<string, unknown>) => {
    calls.push([method, params]);
    if (state.fail) throw new Error(state.fail);
    if (method === 'items.get') return { id: params.id, rev: state.rev, fields: { ...state.fields }, deletedAt: state.deletedAt ?? null };
    if (method === 'items.update') {
      state.fields = { ...state.fields, ...(params.fields as Record<string, unknown>) };
      state.rev += 1;
      return { id: params.id, rev: state.rev, fields: state.fields };
    }
    if (method === 'links.create') return { id: 'nouveau', ...params };
    return null;
  }) as unknown as GanttCall;
  return { call, calls, state };
}

describe('écrire les dates puis annuler', () => {
  it('écrit avec le rev de l’élément ; « Annuler » relit, compare et réécrit l’ancienne valeur avec le rev frais (absente → null)', async () => {
    const f = fake({ fields: { debut: '2031-10-13', echeance: '2031-10-17' }, rev: 4 });
    const w = await writeDates(f.call, { id: 'a', rev: 4 }, { debut: '2031-10-14', echeance: '2031-10-20' }, { debut: '2031-10-13', echeance: null });
    expect(w).toEqual({ ok: true, value: { kind: 'dates', itemId: 'a', written: { debut: '2031-10-14', echeance: '2031-10-20' }, before: { debut: '2031-10-13', echeance: null } } });
    expect(f.calls).toEqual([['items.update', { id: 'a', rev: 4, fields: { debut: '2031-10-14', echeance: '2031-10-20' } }]]);
    if (!w.ok) return;
    const u = await undoChange(f.call, w.value);
    expect(u).toEqual({ ok: true, value: null });
    expect(f.calls.slice(1)).toEqual([
      ['items.get', { id: 'a' }],
      ['items.update', { id: 'a', rev: 5, fields: { debut: '2031-10-13', echeance: null }, undo: true }],
    ]);
  });

  it('changé depuis à la main : rien n’est réécrit, la raison est dite', async () => {
    const f = fake({ fields: { debut: '2031-10-15', echeance: '2031-10-20' }, rev: 9 });
    const u = await undoChange(f.call, { kind: 'dates', itemId: 'a', written: { debut: '2031-10-14', echeance: '2031-10-20' }, before: { debut: '2031-10-13', echeance: '2031-10-17' } });
    expect(u).toEqual({ ok: false, why: CHANGED_SINCE });
    expect(f.calls.map((c) => c[0])).toEqual(['items.get']);
  });

  it('élément supprimé depuis : pas d’annulation', async () => {
    const f = fake({ fields: { debut: '2031-10-14' }, rev: 2, deletedAt: '2031-10-01T00:00:00Z' });
    expect(await undoChange(f.call, { kind: 'dates', itemId: 'a', written: { debut: '2031-10-14' }, before: { debut: '2031-10-13' } })).toEqual({ ok: false, why: 'l’élément est supprimé' });
  });

  it('refus du serveur (rev dépassé…) : rendu en texte, jamais levé', async () => {
    const f = fake({ fields: {}, rev: 1, fail: 'Élément modifié entre-temps.' });
    expect(await writeDates(f.call, { id: 'a', rev: 1 }, { debut: '2031-10-14' }, { debut: null })).toEqual({ ok: false, why: 'Élément modifié entre-temps.' });
  });

  it('valeur refusée : la raison nomme le champ, pas « Certaines valeurs sont invalides »', async () => {
    const call = (async () => {
      throw Object.assign(new Error('Certaines valeurs sont invalides.'), { issues: [{ path: 'fields.zone', message: 'Le champ « Zone » est obligatoire.' }] });
    }) as unknown as GanttCall;
    expect(await writeDates(call, { id: 'a', rev: 1 }, { debut: '2031-10-14' }, { debut: null })).toEqual({ ok: false, why: 'Le champ « Zone » est obligatoire.' });
  });
});

describe('liens fin → début', () => {
  it('créer : succ dépend de pred (fromId = succ, toId = pred, depends_on) ; annuler retire ce lien', async () => {
    const f = fake({ fields: {}, rev: 1 });
    const c = await createLink(f.call, { projectId: 'p', pred: 'a', succ: 'b', existing: [] });
    expect(f.calls).toEqual([['links.create', { projectId: 'p', fromId: 'b', toId: 'a', kind: 'depends_on' }]]);
    expect(c.ok && c.value.linkId).toBe('nouveau');
    await undoChange(f.call, { kind: 'link-created', linkId: 'nouveau' });
    expect(f.calls[1]).toEqual(['links.delete', { id: 'nouveau' }]);
  });

  it('lien sur soi ou déjà présent : refusé sans appel', async () => {
    const f = fake({ fields: {}, rev: 1 });
    expect(await createLink(f.call, { projectId: 'p', pred: 'a', succ: 'a', existing: [] })).toEqual({ ok: false, why: LINK_SAME });
    expect(await createLink(f.call, { projectId: 'p', pred: 'a', succ: 'b', existing: [{ pred: 'a', succ: 'b' }] })).toEqual({ ok: false, why: LINK_EXISTS });
    expect(f.calls).toEqual([]);
  });

  it('retirer puis annuler : le lien est recréé dans le même sens', async () => {
    const f = fake({ fields: {}, rev: 1 });
    const d = await deleteLink(f.call, { projectId: 'p', linkId: 'l1', pred: 'a', succ: 'b' });
    expect(d).toEqual({ ok: true, value: { kind: 'link-deleted', projectId: 'p', pred: 'a', succ: 'b' } });
    if (!d.ok) return;
    await undoChange(f.call, d.value);
    expect(f.calls).toEqual([
      ['links.delete', { id: 'l1' }],
      ['links.create', { projectId: 'p', fromId: 'b', toId: 'a', kind: 'depends_on' }],
    ]);
  });
});
