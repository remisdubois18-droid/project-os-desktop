/** D-1494 : « ouverts », « terminés » et « en retard » d'un document portent sur les mêmes éléments. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { computeCockpit, itemCounts } from '../../src/core/domain/cockpit';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';

const TODAY = '2027-03-10';
let n = 0;
const item = (typeKey: string, state: string | null, fields: Item['fields'] = {}, more: Partial<Item> = {}): Item =>
  ({ id: `i-${++n}`, projectId: 'p', typeKey, ref: `X-${n}`, title: `T${n}`, state, fields, phase: null, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null, ...more }) as Item;
const risk = (state: string, due?: string) => item('risque', state, due ? { echeance_traitement: due } : {});

describe('nombres d’éléments d’un document (D-1494)', () => {
  it('trois risques en retard sont aussi trois éléments ouverts', () => {
    const items = [1, 2, 3].map(() => risk('identifie', '2027-03-01'));
    for (const def of [simpleMethod, phasesMethod]) expect(itemCounts(def, items, TODAY)).toEqual({ open: 3, done: 0, overdue: 3 });
  });
  it('un risque clos est terminé ; un type sans échéance ni avancement (budget) n’y est pas', () => {
    expect(itemCounts(simpleMethod, [risk('clos', '2027-03-01'), risk('identifie'), item('action', 'a_faire'), item('action', 'terminee', { echeance: '2027-01-01' })], TODAY)).toEqual({ open: 2, done: 2, overdue: 0 });
    const budget = simpleMethod.objectTypes.find((t) => t.traits.includes('cost') && !t.roles?.due)!;
    expect(itemCounts(simpleMethod, [item(budget.key, null)], TODAY)).toEqual({ open: 0, done: 0, overdue: 0 });
  });
  it('le document produit, une édition et un élément supprimé sont retirés des trois nombres', () => {
    const doc = item('document', 'brouillon');
    const items = [doc, item('action', 'a_faire', { echeance: '2027-01-01' }), item('action', 'a_faire', {}, { deletedAt: '2027-01-01' })];
    expect(itemCounts(simpleMethod, items, TODAY, new Set([doc.id]))).toEqual({ open: 1, done: 0, overdue: 1 });
  });
  it('sans autre type à échéance, ce sont les nombres du tableau de bord', () => {
    const items = [item('action', 'a_faire', { echeance: '2027-01-01' }), item('action', 'terminee'), item('document', 'brouillon')];
    const c = computeCockpit(simpleMethod, items, TODAY);
    expect(itemCounts(simpleMethod, items, TODAY)).toEqual({ open: c.progress.reduce((a, p) => a + p.open, 0), done: c.progress.reduce((a, p) => a + p.done, 0), overdue: c.overdue.length });
  });
});
