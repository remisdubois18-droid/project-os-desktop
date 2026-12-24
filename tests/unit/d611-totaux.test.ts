/** D-611 : totaux sur les éléments liés, calculés à la lecture. */
import { describe, expect, it } from 'vitest';
import type { Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition, RollupDef } from '../../src/core/contracts/method';
import { diffMethods } from '../../src/core/domain/method-diff';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { rollupCells } from '../../src/core/domain/rollups';
import { extraFieldChoices } from '../../src/core/domain/board-display';
import { DEFAULT_VIEW_TABLE_OPTIONS, viewRows, viewTable } from '../../src/core/domain/view-table';
import { moduleColumnsFor } from '../../src/core/domain/view-columns';
import { removeObjectType, removeTypeField } from '../../src/core/studio/editing';
import { rollupDetails } from '../../src/core/studio/method-words';
import { simulateMethod } from '../../src/core/studio/simulation';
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
    // Reliés, mais aucun n'a de valeur : dit, jamais confondu avec « rien de relié ».
    expect(rollupCells(def, 'rollup.budget', [item('l1', 'lot'), item('a3', 'action', { lot: 'l1' })], []).l1).toMatchObject({ text: '', sort: null, detail: 'Sans valeur : 1.' });
    expect(rollupCells(def, 'rollup.budget_ouvert', items, []).l1!.sort).toBe(0.1);
  });
  it('date la plus tardive, part terminée, sous-éléments', () => {
    expect(texts('fin', items)).toEqual({ l1: '01/03/2027' });
    expect(texts('fait', items)).toEqual({ l1: '33 % (1 sur 3)' });
    expect(rollupCells(def, 'rollup.sous_cout', items, []).a1!.sort).toBe(0.2);
  });
  it('une part terminée tombe juste : 29 sur 50, 58 %', () => {
    const many = [item('l1', 'lot'), ...Array.from({ length: 50 }, (_, n) => item(`a${n}`, 'action', { lot: 'l1' }, { state: n < 29 ? 'clos' : 'ouvert' }))];
    expect(rollupCells(def, 'rollup.fait', many, []).l1).toMatchObject({ text: '58 % (29 sur 50)', sort: 58 });
  });
  it('une moyenne garde ses décimales, même sur un champ réglé sans', () => {
    const d = only({ op: 'avg', field: 'cout' });
    const entier: MethodDefinition = { ...d, objectTypes: d.objectTypes.map((t) => ({ ...t, fields: t.fields.map((f) => (f.key === 'cout' ? { ...f, decimals: 0 } : f)) })) };
    expect(texts('x', [item('l1', 'lot'), item('a1', 'action', { lot: 'l1', cout: 1 }), item('a2', 'action', { lot: 'l1', cout: 2 })], [], entier).l1).toMatch(/^1,50/);
  });
  it('tri : le plus gros budget d’abord, sans budget en dernier dans les deux sens ; l’export garde le pourcentage', () => {
    const lots = [...items, item('l3', 'lot'), item('a9', 'action', { lot: 'l3', cout: 50 })];
    const v = def.views[0]!;
    const cells = { 'rollup.budget': rollupCells(def, 'rollup.budget', lots, []), 'rollup.fait': rollupCells(def, 'rollup.fait', lots, []) };
    const order = (dir: 1 | -1) => viewRows(def, v, lots, { ...DEFAULT_VIEW_TABLE_OPTIONS, sort: { key: 'rollup.budget', dir } }, cells).map((i) => i.id);
    expect(order(-1)).toEqual(['l3', 'l1', 'l2']);
    expect(order(1)).toEqual(['l1', 'l3', 'l2']);
    expect(viewTable(def, v, lots, DEFAULT_VIEW_TABLE_OPTIONS, cells).rows[0]!.cells).toEqual(['L1', 'l1', '0.3', '33.33']);
  });
  it('proposé parmi les informations d’une carte, sans être montré d’office', () => {
    expect(extraFieldChoices(def, ['lot'])).toContainEqual({ key: 'rollup.budget', label: 'Budget des actions' });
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
    ['champ qui mène à un autre type', { via: { reference: 'lot' }, typeKey: 'lot' }, /absent/],
    ['condition inconnue', { where: { op: 'eq', field: 'absent', value: 'x' } }, /champ inconnu/],
    ['condition sur les liés', { where: { op: 'linked', typeKey: 'action', quantifier: 'any' } as never }, /./],
  ])('refuse : %s', (_nom, r, message) => {
    expect(messages(only(r)).join('\n')).toMatch(message);
  });
  it('refuse une colonne partagée par deux totaux différents', () => {
    const d: MethodDefinition = { ...def, objectTypes: def.objectTypes.map((t) => (t.key === 'reserve' ? { ...t, rollups: [{ key: 'budget', label: 'Autre', typeKey: 'lot', via: 'links', op: 'count' }] } : t)) };
    expect(messages(d).join()).toMatch(/partage sa colonne/);
  });
  it('la simulation signale une condition devenue impossible', () => {
    const d = only({ where: { op: 'eq', field: 'state', value: 'disparu' } });
    expect(JSON.stringify(simulateMethod(d))).toContain('ne comptera jamais rien');
    expect(JSON.stringify(simulateMethod(def))).not.toContain('ne comptera jamais rien');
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
