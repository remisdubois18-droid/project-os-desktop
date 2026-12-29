/** D-1165 à D-1169 : couleurs et totaux communs à plusieurs projets, TVA dans un total, lignes habillées d'un fichier. Calcul pur. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { exportColorsSchema } from '../../src/core/contracts/api/export-looks';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { minimalWorkbook } from '../../src/core/connectors/xlsx-sheet';
import { printWorkbook } from '../../src/core/documents/print-workbook';
import { rowTints, TINTS } from '../../src/core/documents/tints';
import { tasksPrintDocument } from '../../src/core/documents/tasks-print';
import { taskColors, taskFields, taskTotals, type TaskFacts } from '../../src/core/domain/all-tasks-list';
import { readyColors } from '../../src/core/domain/color-rules';
import { LABEL_COLORS } from '../../src/core/domain/labels';
import { listTotal, totalText } from '../../src/core/domain/list-totals';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { dressRows } from '../../src/core/spreadsheets/dress-rows';
import type { ColorRule } from '../../src/core/ui/layout';
import { ITEM_VAT, PROJECT_VAT, totalReader, vatOf } from '../../src/core/vat';
import { exportColors } from '../../src/renderer/components/print/export-looks';

const plain = (t: string | undefined) => t?.replace(/[\s\u00a0\u202f]/g, ' ');
const item = (id: string, typeKey: string, fields: FieldValues, state = 'a_faire') => ({ id, ref: id, title: `Titre ${id}`, typeKey, state, phase: null, fields, updatedAt: '' }) as unknown as Item;
const withField = (def: MethodDefinition, field: object): MethodDefinition => {
  const out = structuredClone(def);
  out.objectTypes.find((t) => t.key === 'action')!.fields.push(field as never);
  return out;
};
const vatFields = (tracked: string, entered: string, rate = 20): FieldValues => ({ [PROJECT_VAT.tracked]: tracked, [PROJECT_VAT.entered]: entered, [PROJECT_VAT.rate]: rate });

/** Deux projets : le même nom d'information, deux clés, une priorité écrite pareil. */
const A = withField(simpleMethod, { key: 'mesure', label: 'Mesure', type: 'number', unit: 'j' });
const B = withField(phasesMethod, { key: 'releve', label: 'Mesure', type: 'number', unit: 'j', decimals: 1 });
const C = withField(simpleMethod, { key: 'heures_m', label: 'Mesure', type: 'number', unit: 'h' });
const owner = (id: string, def: MethodDefinition, items: Item[], fields: FieldValues = {}) => ({
  project: { id, name: `Projet ${id}`, code: id, fields },
  def,
  items,
  tasks: items.map((i): TaskFacts => ({ item: i, column: i.state === 'terminee' ? 'done' : 'todo', person: null, due: null })),
});
const owners = [owner('A', A, [item('A-1', 'action', { mesure: 2.5, priorite: 'haute' }), item('A-2', 'action', {})]), owner('B', B, [item('B-1', 'action', { releve: 4 }), item('B-2', 'action', { releve: 0.25 }, 'terminee')])];
const fields = taskFields(owners, []);
const byKey = new Map(fields.map((f) => [f.key, f]));
const charge = fields.find((f) => f.label === 'Mesure')!.key;
const rule = (color: ColorRule['color'], field: string, op: 'any' | 'filled' | 'gt', ...values: string[]): ColorRule => ({ color, rules: { match: 'all', groups: [{ match: 'all', rules: [{ field, op, values }] }] } });
const colorsOf = (...rules: ColorRule[]) => Object.fromEntries(taskColors(owners, readyColors(rules, byKey), byKey, { today: '2026-12-29' }));

describe('D-1165 : couleurs de toutes les tâches', () => {
  it('la même règle vaut dans des méthodes différentes ; la première remplie l’emporte', () => {
    expect(colorsOf(rule('vert', 'progress', 'any', 'done'), rule('bleu', charge, 'filled'))).toEqual({ 'A-1': 'bleu', 'B-1': 'bleu', 'B-2': 'vert' });
    expect(colorsOf(rule('rouge', 'project', 'any', 'B'))).toEqual({ 'B-1': 'rouge', 'B-2': 'rouge' });
    expect(colorsOf(rule('rouge', 'f:number:ailleurs', 'filled'))).toEqual({});
  });
});

describe('D-1166, D-1167 : totaux', () => {
  const sum = (list: typeof owners, op: 'sum' | 'avg' | 'max' = 'sum') => {
    const read = taskTotals(list);
    return listTotal(op, list.flatMap((o) => o.tasks.map((task) => read({ owner: o, task }, charge))));
  };
  it('additionne la même information de deux méthodes ; une unité différente reste à part', () => {
    expect(plain(sum(owners)!.text)).toBe('6,75 j');
    expect(sum(owners)!.used).toBe(3);
    expect(plain(sum([...owners, owner('C', C, [item('C-1', 'action', { heures_m: 3 })])])!.text)).toBe('6,75 j · 3 h');
  });
  const read = (tracked: FieldValues, items: Item[], key: string, op: 'sum' | 'avg' = 'sum') => {
    const reader = totalReader(phasesMethod, vatOf(tracked), items);
    const total = listTotal(op, items.map((i) => reader(i, key)));
    return total && [plain(total.text), total.converted];
  };
  const lines = [item('L-1', 'ligne_budgetaire', { montant_prevu: 120 }), item('L-2', 'ligne_budgetaire', { montant_prevu: 100, [ITEM_VAT.entered]: 'ht' })];
  it('un total compte en HT ou en TTC comme le budget du projet', () => {
    expect(read({}, lines, 'montant_prevu')).toEqual(['220 €', false]);
    expect(read(vatFields('ht', 'ttc'), lines, 'montant_prevu')).toEqual(['200 € HT', true]);
    expect(read(vatFields('ttc', 'ttc'), lines, 'montant_prevu')).toEqual(['240 € TTC', true]);
    expect(read(vatFields('ttc', 'ttc'), [lines[0]!], 'montant_prevu')).toEqual(['120 € TTC', false]);
  });
  it('un avenant reprend la TVA de son marché, le coût d’un risque celle du projet ; un délai ne change pas', () => {
    const market = item('M', 'marche', { [ITEM_VAT.entered]: 'ht' });
    expect(read(vatFields('ttc', 'ttc'), [market, item('V', 'avenant', { montant: 100, marche: 'M' })], 'montant')).toEqual(['120 € TTC', true]);
    const risk = item('R', 'risque', { cout_si_arrive: 120, delai_si_arrive: 5 });
    expect(read(vatFields('ht', 'ttc'), [risk], 'cout_si_arrive')).toEqual(['100 € HT', true]);
    expect(read(vatFields('ht', 'ttc'), [risk], 'delai_si_arrive')).toEqual(['5 j', false]);
  });
  it('une pénalité ou un prix unitaire prend la devise des achats ; des notes d’échelles différentes se distinguent', () => {
    const chf = structuredClone(phasesMethod);
    (chf.modules!.procurement as { currency?: string }).currency = 'CHF';
    const bill = item('F-1', 'facture', { montant: 120, penalites: 120 });
    const read = (v: ReturnType<typeof vatOf>, key: string) => plain(listTotal('sum', [totalReader(chf, v, [bill])(bill, key)])!.text);
    expect([read(null, 'penalites'), read(vatOf(vatFields('ht', 'ttc')), 'penalites'), read(null, 'montant')]).toEqual(['120 CHF', '100 CHF HT', '120 CHF']);
    const note = (max: number) => ({ field: { key: 'n', label: 'Note', type: 'number' as const, format: 'rating' as const, max }, value: 4 });
    expect(plain(listTotal('sum', [note(5), note(5), note(10)])!.text)).toBe('8 (notes sur 5) · 4 (notes sur 10)');
    expect(plain(listTotal('sum', [note(5), note(5)])!.text)).toBe('8');
  });

  it('dit son calcul dans un fichier, et rien quand il n’y a rien à compter', () => {
    const cost = totalReader(phasesMethod, vatOf(vatFields('ht', 'ttc')), lines);
    expect(plain(totalText('avg', lines.map((l) => cost(l, 'montant_prevu'))))).toBe('Moyenne : 100 € HT');
    expect(totalText('sum', [null])).toBe('');
    expect(totalText(null, [])).toBe('');
  });
});

describe('D-1168 : couleurs d’un fichier', () => {
  it('les teintes sont celles de l’écran', () => {
    const css = readFileSync('src/renderer/jetons.css', 'utf8');
    for (const { key } of LABEL_COLORS) {
      expect(css.match(new RegExp(`--label-${key}-bg: #([0-9a-f]{6})`))![1]!.toUpperCase()).toBe(TINTS[key].fill);
      expect(css.match(new RegExp(`--label-${key}-border: #([0-9a-f]{6})`))![1]!.toUpperCase()).toBe(TINTS[key].line);
    }
  });
  it('l’écran n’envoie que les éléments du fichier ; la légende ne garde que les couleurs présentes', () => {
    const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
    const legend = [{ color: 'rouge' as const, words: 'Priorité est Haute' }, { color: 'vert' as const, words: 'x'.repeat(3000) }].map((l) => ({ ...l, rules: { match: 'all' as const, groups: [] } }));
    const byId = new Map([[id(1), 'rouge' as const], [id(2), 'vert' as const]]);
    const sent = exportColors({ legend, byId }, [id(1), id(3)])!;
    expect(exportColorsSchema.parse(sent)).toEqual(sent);
    expect(sent.ids).toEqual([{ color: 'rouge', ids: [id(1)] }]);
    expect(rowTints([id(3), id(1)], sent)).toEqual({ tints: [undefined, 'rouge'], legend: [{ color: 'rouge', text: 'Rouge : Priorité est Haute' }] });
    expect(rowTints([id(3)], sent)).toBeNull();
    expect(exportColors({ legend, byId }, [id(3)])).toBeUndefined();
    expect(exportColors({ legend: [], byId: new Map() })).toBeUndefined();
  });
  it('habiller une ligne garde le format de ses cases et colore les vides ; sans ligne, rien ne change', () => {
    const parts = minimalWorkbook('F');
    parts['xl/styles.xml'] = parts['xl/styles.xml']!.replace(/<cellXfs count="1">(.*?)<\/cellXfs>/, '<cellXfs count="2">$1<xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>');
    parts['xl/worksheets/sheet1.xml'] = parts['xl/worksheets/sheet1.xml']!.replace('<sheetData/>', '<sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>a</t></is></c></row><row r="2"><c r="B2" s="1"><v>4</v></c><c r="AB2"><v>5</v></c></row><row r="3"/></sheetData>');
    expect(dressRows(parts, new Map(), 3)).toBe(parts);
    const out = dressRows(parts, new Map([[2, { tint: 'rouge' as const }], [1, { bold: true }]]), 3);
    const sheet = out['xl/worksheets/sheet1.xml']!;
    expect([...sheet.matchAll(/<c r="([A-Z]+\d)"/g)].map((m) => m[1])).toEqual(['A1', 'A2', 'B2', 'C2', 'AB2']);
    const xfs = [.../<cellXfs count="(\d+)">(.*)<\/cellXfs>/.exec(out['xl/styles.xml']!)![2]!.matchAll(/<xf [^>]*>/g)].map((m) => m[0]);
    const styleOf = (ref: string) => xfs[Number(new RegExp(`<c r="${ref}" s="(\\d+)"`).exec(sheet)![1])]!;
    expect(styleOf('B2')).toMatch(/numFmtId="14".*fillId="2".*applyFill="1"/);
    expect(styleOf('A2')).toMatch(/numFmtId="0".*fillId="2"/);
    expect(styleOf('A1')).toMatch(/fontId="1".*applyFont="1"/);
    expect(out['xl/styles.xml']).toContain('FFFBD9D5');
    expect(out['xl/styles.xml']).toMatch(/<fonts count="2">.*<font><b\/>/);
  });
});

describe('D-1169 : la liste commune dans un fichier', () => {
  const projects = owners.map((o) => ({ project: o.project, def: o.def, items: o.items, done: new Set<string>() }));
  const list = { columns: [{ key: 'title', label: 'Titre' }, { key: 'ref', label: 'Référence' }, { key: charge, label: 'Mesure' }], order: ['B-2', 'A-1'], totals: { [charge]: 'sum' as const } };
  it('suit les colonnes, l’ordre et les totaux de l’écran ; un nombre reste un nombre dans le classeur', () => {
    const { doc, typed } = tasksPrintDocument({ projects, today: '2026-12-29', footer: '', list, sheet: true });
    const [table] = doc.tables;
    expect(table!.columns).toEqual(['Titre', 'Référence', 'Mesure (j)', 'Retard']);
    expect(table!.rows.map((r) => plain(r[1]))).toEqual(['B · B-2', 'A · A-1', 'A · A-2', 'B · B-1']);
    expect(table!.rows[2]![2]).toBe('—');
    expect(typed.tables[0]!.map((r) => r![2])).toEqual([{ kind: 'number', value: 0.25 }, { kind: 'number', value: 2.5 }, null, { kind: 'number', value: 4 }]);
    expect(table!.foot!.map(plain)).toEqual(['', '', 'Somme : 6,75 j', '']);
    // Colonnes à la largeur de leur contenu, avant les lignes : une vraie date s'affiche en entier.
    expect(printWorkbook(doc, 'Tâches', typed).parts.find((p) => p.name === 'xl/worksheets/sheet1.xml')!.text).toMatch(/<cols><col min="1" max="1" width="\d+" customWidth="1"\/>.*<\/cols><sheetData>/s);
  });
  it('sans affichage en liste, la table de départ, projet par projet', () => {
    const { doc } = tasksPrintDocument({ projects, today: '2026-12-29', footer: '' });
    expect(doc.tables[0]!.columns).toEqual(['Projet', 'Réf.', 'Titre', 'Type', 'Statut', 'Responsable', 'Début', 'Échéance', 'Retard']);
    expect(doc.tables[0]!.rows.map((r) => r[1])).toEqual(['A-1', 'A-2', 'B-1', 'B-2']);
    expect(Object.keys(doc)).not.toContain('legend');
    expect(Object.keys(doc.tables[0]!)).toEqual(['columns', 'rows']);
  });
});
