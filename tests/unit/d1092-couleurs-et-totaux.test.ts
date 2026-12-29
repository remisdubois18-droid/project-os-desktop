/** D-1092 et D-1093 : couleurs selon une condition, totaux au pied d'une liste. Calcul pur, sur la Méthode simple. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { FilterRule } from '../../src/core/contracts/filter-rules';
import type { FieldDef } from '../../src/core/contracts/method';
import { itemColors, readyColors } from '../../src/core/domain/color-rules';
import { itemFilterFields } from '../../src/core/domain/item-filter-fields';
import { listTotal as totalOf, totalField } from '../../src/core/domain/list-totals';
import { simpleMethod } from '../../src/core/methods/builtin';
import { ListsLayoutSchema, type ColorRule } from '../../src/core/ui/layout';

const def = simpleMethod;
const item = (id: string, fields: Item['fields'], state = 'a_faire') => ({ id, ref: id, title: id, typeKey: 'action', state, phase: null, fields }) as unknown as Item;
const items = [item('A-1', { priorite: 'haute' }), item('A-2', { priorite: 'haute' }, 'terminee'), item('A-3', { priorite: 'basse' }), item('A-4', {})];
const fields = new Map(itemFilterFields({ def, typeKeys: ['action'], items, people: ['Zoé'] }).map((f) => [f.key, f]));
const rule = (color: ColorRule['color'], ...rules: FilterRule[]): ColorRule => ({ color, rules: { match: 'all', groups: [{ match: 'all', rules }] } });
const high: FilterRule = { field: 'priorite', op: 'any', values: ['haute'] };
const colorsOf = (rules: ColorRule[]) => Object.fromEntries(itemColors(items, readyColors(rules, fields), { def, fields, labelIdsOf: () => [], today: '2026-12-29' }));

describe('D-1092 : couleurs selon une condition', () => {
  const done = fields.get('state')!.options!.find((o) => /termin/i.test(o.label))!.value;
  it('la première règle remplie donne la couleur', () => {
    const finished = rule('vert', { field: 'state', op: 'any', values: [done] });
    expect(colorsOf([rule('rouge', high), finished])).toEqual({ 'A-1': 'rouge', 'A-2': 'rouge' });
    expect(colorsOf([finished, rule('rouge', high)])).toEqual({ 'A-1': 'rouge', 'A-2': 'vert' });
  });
  it('une règle vide, incomplète ou sur une information absente ne colore rien', () => {
    expect(colorsOf([{ color: 'bleu', rules: { match: 'all', groups: [] } }])).toEqual({});
    expect(colorsOf([rule('bleu', { field: 'priorite', op: 'any', values: [] })])).toEqual({});
    // La condition connue seule colorerait à tort : la règle entière attend.
    expect(colorsOf([rule('bleu', high, { field: 'ailleurs', op: 'filled', values: [] })])).toEqual({});
  });
  it('se dit en mots, et « est vide » trouve ce qui manque', () => {
    expect(readyColors([rule('rouge', high)], fields)[0]!.words).toBe('Priorité est Haute');
    expect(colorsOf([rule('gris', { field: 'priorite', op: 'empty', values: [] })])).toEqual({ 'A-4': 'gris' });
  });
  it('se garde avec les listes du projet ; une couleur inconnue est refusée', () => {
    const doc = { format: 'project-os/ui-lists', version: 1, projectId: 'all-tasks', lists: {} };
    expect(ListsLayoutSchema.safeParse(doc).success).toBe(true);
    expect(ListsLayoutSchema.safeParse({ ...doc, colors: [rule('rouge', high)] }).success).toBe(true);
    expect(ListsLayoutSchema.safeParse({ ...doc, colors: [{ ...rule('rouge', high), color: '#f00' }] }).success).toBe(false);
  });
});

/** Total d'un champ lu tel quel, sans TVA. */
const listTotal = (field: FieldDef, op: 'sum' | 'avg' | 'min' | 'max', items: readonly Item[]) => totalOf(op, items.map((i) => (typeof i.fields[field.key] === 'number' ? { field, value: i.fields[field.key] as number } : null)));

describe('D-1093 : totaux au pied d’une liste', () => {
  const amount: FieldDef = { key: 'cout', label: 'Coût', type: 'number', format: 'amount' };
  const rows = [0.1, 0.2, 1000, null].map((cout, i) => item(`L-${i}`, cout === null ? {} : { cout }));
  const text = (field: FieldDef, op: 'sum' | 'avg' | 'min' | 'max') => listTotal(field, op, rows)?.text.replace(/[\s\u00a0\u202f]/g, ' ');
  it('somme sans reste de calcul, moyenne des lignes remplies, bornes', () => {
    expect([text(amount, 'sum'), text(amount, 'avg'), text(amount, 'min'), text(amount, 'max')]).toEqual(['1 000,30 €', '333,43 €', '0,10 €', '1 000 €']);
    expect(listTotal(amount, 'sum', rows)!.used).toBe(3);
    expect(listTotal(amount, 'sum', [item('X', {})])).toBeNull();
  });
  it('une somme de pourcentages s’écrit comme un simple nombre', () => {
    expect(listTotal({ ...amount, format: 'percent' }, 'sum', rows)!.text).not.toContain('%');
    expect(listTotal({ ...amount, format: 'percent' }, 'avg', rows)!.text).toContain('%');
  });
  it('la moyenne garde ses décimales, les bornes leur valeur exacte', () => {
    const whole = [1, 2, 2, 2].map((cout, i) => item(`E-${i}`, { cout }));
    expect(listTotal({ ...amount, format: undefined, decimals: 0 }, 'avg', whole)!.text).toBe('1,75');
    expect(listTotal({ key: 'cout', label: 'Coût', type: 'number' }, 'min', [item('P', { cout: 0.000001 })])!.text).toBe('0,000001');
  });
  it('seulement sous une colonne de nombres', () => {
    expect(totalField(def, { typeKeys: ['action'] }, 'priorite')).toBeNull();
    expect(totalField(def, { typeKeys: ['action'] }, 'title')).toBeNull();
  });
});
