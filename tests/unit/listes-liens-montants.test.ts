/** Listes et exports : un champ « lien vers un élément » dit la référence et le titre, jamais un identifiant ; un nombre s'écrit en français. */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { compareBaseline } from '../../src/core/domain/baselines';
import { displayValue, itemNames, linkedText } from '../../src/core/domain/fields';
import { rollupCells } from '../../src/core/domain/rollups';
import { DEFAULT_VIEW_TABLE_OPTIONS, viewCellText, viewRows, viewTable } from '../../src/core/domain/view-table';
import { fieldText } from '../../src/core/documents/sources';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { agile_1_4_0 } from '../../src/core/methods/library/agile-1.4.0';
import { wbsModel } from '../../src/renderer/features/projects/wbs/wbs-model';
import { methodeTotaux } from '../fixtures/totaux';

const ID = (n: number) => `01a2a836-a04b-7205-8000-00000000000${n}`;
const item = (id: string, typeKey: string, ref: string, title: string, fields: Item['fields'] = {}): Item =>
  ({ id, typeKey, ref, title, state: null, fields, deletedAt: null, parentId: null, rank: ref, phase: null }) as unknown as Item;
const plain = (s: string) => s.replace(/\s/g, ' ');
const viewOf = (def: MethodDefinition, key: string) => def.views.find((v) => v.key === key)!;

const phases = phasesMethod;
const marches = viewOf(phases, 'registre_marches');
const bois = item(ID(1), 'fournisseur', 'F-2', 'Menuiserie du port');
const beton = item(ID(2), 'fournisseur', 'F-10', 'Béton et Cie');
const m1 = item(ID(3), 'marche', 'M-1', 'Lot bois', { titulaire: ID(1), montant_initial: 10000, plafond: 1500 });
const m2 = item(ID(4), 'marche', 'M-2', 'Lot béton', { titulaire: ID(2), montant_initial: 2500.5 });
const m3 = item(ID(5), 'marche', 'M-3', 'Lot sans fournisseur', {});
const m4 = item(ID(6), 'marche', 'M-4', 'Lot orphelin', { titulaire: ID(9) });
const project = [bois, beton, m1, m2, m3, m4];

describe('champ « lien vers un élément »', () => {
  it('dit la référence et le titre, comme la liste de choix et les documents ; jamais l’identifiant', () => {
    const names = itemNames(project);
    expect(viewCellText(phases, m1, 'titulaire', null, names)).toBe('F-2 — Menuiserie du port');
    const field = phases.objectTypes.find((t) => t.key === 'marche')!.fields.find((f) => f.key === 'titulaire')!;
    expect(linkedText(ID(1), names)).toBe(fieldText(field, ID(1), project));
    expect(viewCellText(phases, m4, 'titulaire', null, names)).toBe('élément introuvable');
    // Sans la liste des éléments : dit sans nom, mais jamais l'identifiant.
    expect(displayValue(field, ID(1))).toBe('élément lié');
    expect(displayValue(field, null)).toBe('');
  });
  it('se trie par ce qui est montré ; sans valeur, en dernier dans les deux sens', () => {
    const order = (dir: 1 | -1) => viewRows(phases, marches, project, { ...DEFAULT_VIEW_TABLE_OPTIONS, sort: { key: 'titulaire', dir } }, null).map((i) => i.ref);
    // F-2 avant F-10, quel que soit l'ordre des identifiants.
    expect(order(1).slice(-1)).toEqual(['M-3']);
    expect(order(-1).slice(-1)).toEqual(['M-3']);
    expect(order(1).filter((r) => r === 'M-1' || r === 'M-2')).toEqual(['M-1', 'M-2']);
    expect(order(-1).filter((r) => r === 'M-1' || r === 'M-2')).toEqual(['M-2', 'M-1']);
  });
  it('s’exporte et se range dans l’arborescence avec les mêmes mots', () => {
    const table = viewTable(phases, marches, project, DEFAULT_VIEW_TABLE_OPTIONS, null);
    const at = table.columns.findIndex((c) => c.key === 'titulaire');
    expect(table.rows.map((r) => r.cells[at])).toEqual(['F-2 — Menuiserie du port', 'F-10 — Béton et Cie', '', 'élément introuvable']);
    const tree = wbsModel({ def: phases, view: marches, items: project, options: DEFAULT_VIEW_TABLE_OPTIONS, cells: null, kept: new Set(project.map((i) => i.id)), collapsed: new Set(), sort: { key: 'titulaire', dir: -1 } });
    expect(tree.rows.map((r) => r.item.ref).filter((r) => r === 'M-1' || r === 'M-2')).toEqual(['M-2', 'M-1']);
  });
  it('l’itération et l’élément du carnet d’une méthode agile aussi', () => {
    const def = agile_1_4_0;
    const items = [item(ID(1), 'iteration', 'IT-1', 'Sprint 1'), item(ID(2), 'histoire', 'H-3', 'Payer en ligne', { iteration: ID(1) }), item(ID(3), 'tache', 'T-1', 'Écran', { histoire: ID(2) })];
    const cell = (view: string, key: string) => {
      const t = viewTable(def, viewOf(def, view), items, DEFAULT_VIEW_TABLE_OPTIONS, null);
      return t.rows[0]!.cells[t.columns.findIndex((c) => c.key === key)];
    };
    expect(cell('carnet', 'iteration')).toBe('IT-1 — Sprint 1');
    expect(cell('taches', 'histoire')).toBe('H-3 — Payer en ligne');
  });
  it('comparaison à une référence de planning : l’ancien et le nouveau lien par leur nom', () => {
    const before = { id: m1.id, ref: m1.ref, title: m1.title, typeKey: 'marche', state: null, phase: null, start: null, due: null, fields: { ...m1.fields } };
    const now = project.map((i) => (i.id === m1.id ? { ...i, fields: { ...i.fields, titulaire: ID(2) } } : i));
    const { changed } = compareBaseline(phases, [before], now);
    expect(changed[0]!.changes.find((c) => c.field === 'fields.titulaire')).toMatchObject({ baseline: 'F-2 — Menuiserie du port', current: 'F-10 — Béton et Cie' });
  });
});

describe('nombres et montants', () => {
  const number = { key: 'n', label: 'N', type: 'number' } as const;
  it('un nombre sans présentation s’écrit en français, sans perdre de décimale ; une année reste une année', () => {
    expect(plain(displayValue(number, 10000))).toBe('10 000');
    expect(plain(displayValue(number, 1234567.125))).toBe('1 234 567,125');
    expect(displayValue(number, 0.1)).toBe('0,1');
    expect(displayValue(number, 2026)).toBe('2026');
  });
  it('un champ que la méthode compte comme un montant s’écrit en montant, avec sa devise', () => {
    expect(plain(viewCellText(phases, m1, 'montant_initial', null))).toBe('10 000 €');
    expect(plain(viewCellText(phases, m1, 'plafond', null))).toBe('1 500 €');
    expect(plain(viewCellText(phases, m2, 'montant_initial', null))).toBe('2 500,50 €');
    expect(plain(viewCellText(phases, item(ID(7), 'changement', 'C-1', 'Ajout', { impact_cout: 1200, impact_delai: 12 }), 'impact_cout', null))).toBe('1 200 €');
  });
  it('un fichier de tableur garde le nombre exact ; un document à lire montre l’écran', () => {
    const cells = (exact: boolean) => viewTable(phases, marches, project, DEFAULT_VIEW_TABLE_OPTIONS, null, { exact }).rows.map((r) => plain(r.cells[5]!));
    expect(cells(true)).toEqual(['10000', '2500,5', '', '']);
    expect(cells(false)).toEqual(['10 000 €', '2 500,50 €', '', '']);
  });
  it('un total suit la même règle', () => {
    const def = methodeTotaux();
    const lot = item('l1', 'lot', 'L-1', 'Lot');
    const cell = rollupCells(def, 'rollup.budget', [lot, item('a1', 'action', 'A-1', 'A', { lot: 'l1', cout: 12000 })], []).l1!;
    expect(plain(cell.text)).toBe('12 000,00 €');
  });
});
