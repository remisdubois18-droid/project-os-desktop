/** D-611 : totaux sur les éléments liés, calculés à la lecture. */
import { describe, expect, it } from 'vitest';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition, RollupDef } from '../../src/core/contracts/method';
import { diffMethods } from '../../src/core/domain/method-diff';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { rollupCells } from '../../src/core/domain/rollups';
import { moduleColumnsFor } from '../../src/core/domain/view-columns';
import { removeObjectType, removeTypeField } from '../../src/core/studio/editing';
import { rollupDetails } from '../../src/core/studio/method-words';
import { methodeTotaux } from '../fixtures/totaux';

const def = methodeTotaux();
const item = (id: string, typeKey: string, fields: Item['fields'] = {}, more: Partial<Item> = {}): Item =>
  ({ id, typeKey, ref: id.toUpperCase(), title: id, state: typeKey === 'action' ? 'ouvert' : null, fields, deletedAt: null, parentId: null, ...more }) as Item;
const link = (fromId: string, toId: string): Link => ({ fromId, toId }) as Link;
const texts = (column: string, items: Item[], links: Link[] = [], d: MethodDefinition = def) =>
  Object.fromEntries(Object.entries(rollupCells(d, `rollup.${column}`, items, links)).map(([id, c]) => [id, c.text.replace(/\s/g, ' ')]));
const only = (r: Partial<RollupDef>): MethodDefinition => ({
  ...def,
  objectTypes: def.objectTypes.map((t) => (t.key === 'lot' ? { ...t, rollups: [{ key: 'x', label: 'X', typeKey: 'action', via: { reference: 'lot' }, op: 'count', ...r } as RollupDef] } : t)),
});
const messages = (d: MethodDefinition): string[] => {
  const r = validateMethodDefinition(d);
  return r.ok ? [] : r.issues.map((i) => i.message);
};

describe('calcul', () => {
  const items = [
    item('l1', 'lot'),
    item('l2', 'lot'),
    item('a1', 'action', { lot: 'l1', cout: 0.1, note: 2, echeance: '2027-01-10' }),
    item('a2', 'action', { lot: 'l1', cout: 0.2, note: 3, echeance: '2027-03-01' }, { state: 'clos', parentId: 'a1' }),
    item('a3', 'action', { lot: 'l1' }),
    item('a4', 'action', { lot: 'l1', cout: 900 }, { state: 'annule' }),
    item('a5', 'action', { lot: 'l1', cout: 900 }, { deletedAt: '2027-01-01T00:00:00Z' }),
  ];

  it('additionne sans reste binaire ; annulés et supprimés ne comptent pas ; rien à additionner, pas de valeur', () => {
    const cells = rollupCells(def, 'rollup.budget', items, []);
    expect(cells.l1).toMatchObject({ sort: 0.3, detail: 'Comptés : A1, A2. Sans valeur : 1.' });
    expect(cells.l1!.text).toMatch(/^0,30\s€$/);
    expect(cells.l2).toBeUndefined();
    expect(rollupCells(def, 'rollup.budget_ouvert', items, []).l1!.sort).toBe(0.1);
  });
  it('date la plus tardive, part terminée, sous-éléments', () => {
    expect(texts('fin', items)).toEqual({ l1: '01/03/2027' });
    expect(texts('fait', items)).toEqual({ l1: '33 % (1 sur 3)' });
    expect(rollupCells(def, 'rollup.sous_cout', items, []).a1!.sort).toBe(0.2);
  });
  it('moyenne, plus petite valeur, et une somme de notes qui n’est pas une note', () => {
    expect(texts('x', items, [], only({ op: 'avg', field: 'note' })).l1).toMatch(/2,5/);
    expect(rollupCells(only({ op: 'min', field: 'note' }), 'rollup.x', items, []).l1!.sort).toBe(2);
    expect(texts('x', items, [], only({ op: 'sum', field: 'note' }))).toEqual({ l1: '5' });
  });
  it('un lien compte dans les deux sens, une seule fois, et un nombre vaut 0', () => {
    const reserves = [...items, item('r1', 'reserve'), item('r2', 'reserve')];
    expect(texts('reserves', reserves, [link('l1', 'r1'), link('r1', 'l1'), link('r2', 'l1'), link('l1', 'a1')])).toEqual({ l1: '2', l2: '0' });
  });
});

describe('méthode', () => {
  it('valide, colonne proposée au bon type, décrite et comparée', () => {
    expect(messages(def)).toEqual([]);
    expect(moduleColumnsFor(def, ['lot']).map((c) => c.key)).toContain('rollup.budget');
    expect(moduleColumnsFor(def, ['reserve']).filter((c) => c.module === 'rollup')).toEqual([]);
    expect(rollupDetails(def, def.objectTypes[0]!.rollups![1]!)).toMatch(/^Somme de « Coût », type « Action », .*Condition : .*Clos/);
    expect(JSON.stringify(diffMethods(def, only({})))).toContain('totaux modifiés');
  });
  it.each<[string, Partial<RollupDef>, RegExp]>([
    ['type inconnu', { typeKey: 'absent' }, /type inconnu/],
    ['champ manquant', { op: 'sum' }, /Choisissez le champ/],
    ['champ inconnu', { op: 'sum', field: 'absent' }, /champ absent/],
    ['somme de dates', { op: 'sum', field: 'echeance' }, /ne peut pas se calculer/],
    ['type sans statuts', { typeKey: 'reserve', via: 'links', op: 'done' }, /n’a pas de statuts/],
    ['passage par un autre genre', { via: { reference: 'cout' } }, /n’est pas une référence/],
    ['condition inconnue', { where: { op: 'eq', field: 'absent', value: 'x' } }, /champ inconnu/],
    ['condition sur les liés', { where: { op: 'linked', typeKey: 'action', quantifier: 'any' } as never }, /./],
  ])('refuse : %s', (_nom, r, message) => {
    expect(messages(only(r)).join('\n')).toMatch(message);
  });
  it('retirer un champ ou un type retire ses totaux, leurs colonnes et le tri', () => {
    const sansCout = removeTypeField(def, 'action', 'cout');
    expect(sansCout.objectTypes[0]!.rollups!.map((r) => r.key)).toEqual(['fin', 'fait', 'reserves']);
    expect(sansCout.views[0]).toMatchObject({ columns: ['ref', 'title', 'rollup.fait'] });
    expect(sansCout.views[0]!.sort).toBeUndefined();
    expect(messages(sansCout)).toEqual([]);
    const sansReserve = removeObjectType(def, 'reserve');
    expect(sansReserve.objectTypes[0]!.rollups!.map((r) => r.key)).not.toContain('reserves');
    expect(messages(sansReserve)).toEqual([]);
  });
});
