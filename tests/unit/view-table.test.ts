/**
 * Table d'une vue (P3-4, D3-5 du moment A des missions 3) : colonnes, libellés, filtre, tri et textes tels qu'affichés
 * par la vue Liste ; règle unique partagée avec l'export des vues (chantier L).
 */
import { describe, expect, it } from 'vitest';
import type { Item, ModuleColumnValues } from '../../src/core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../src/core/contracts/method';
import { applyFormulas } from '../../src/core/domain/expressions';
import { DEFAULT_VIEW_TABLE_OPTIONS, compareCells, refNumber, viewCellText, viewColumn, viewColumnKeys, viewRows, viewTable } from '../../src/core/domain/view-table';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { withRecommendedRisks } from '../../src/core/risks';
import { RISK_LEVEL_COLUMN } from '../../src/core/risks/columns';

const def: MethodDefinition = withRecommendedRisks({ ...simpleMethod, key: 'test.table', version: '1.0.0' });
const riskType = def.objectTypes.find((t) => t.key === 'risque')!;
const view: ViewDef = { key: 'registre', label: 'Registre', kind: 'list', typeKeys: ['risque'] };
const wf = def.workflows.find((w) => w.key === riskType.workflow)!;
const doneState = wf.states.find((s) => s.category === 'done' || s.category === 'cancelled')!;
const openState = wf.states.find((s) => s.category !== 'done' && s.category !== 'cancelled')!;

let seq = 0;
function risk(title: string, state = openState.key, ref?: string): Item {
  seq++;
  return {
    id: `id-${seq}`,
    projectId: 'p',
    typeKey: 'risque',
    ref: ref ?? `RQ-${seq}`,
    title,
    state,
    fields: applyFormulas(riskType.fields, {}),
    phase: null,
    origin: { kind: 'manual' },
    rev: 1,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    deletedAt: null,
  } as Item;
}

describe('table d’une vue', () => {
  const a = risk('Beta', openState.key, 'RQ-10');
  const b = risk('alpha', doneState.key, 'RQ-2');
  const c = risk('Gamma', openState.key, 'RQ-3');
  const other = { ...risk('Autre'), typeKey: 'action' } as Item;
  const items = [a, b, c, other];
  const cells: ModuleColumnValues = {
    [RISK_LEVEL_COLUMN]: {
      [a.id]: { text: 'Élevé', sort: 3, tone: null, color: null, detail: null },
      [c.id]: { text: 'Faible', sort: 1, tone: null, color: null, detail: null },
    },
  };

  it('colonnes par défaut : référence, titre, statut et colonnes calculées des types de la vue ; libellés affichés', () => {
    expect(viewColumnKeys(def, view)).toEqual(['ref', 'title', 'state', RISK_LEVEL_COLUMN]);
    expect(viewColumn(def, view, 'ref').label).toBe('Réf.');
    expect(viewColumn(def, view, 'state').label).toBe('Statut');
    expect(viewColumn(def, view, RISK_LEVEL_COLUMN)).toEqual(expect.objectContaining({ label: 'Niveau de risque', description: expect.any(String) }));
    expect(viewColumnKeys(def, { ...view, columns: ['title', 'ref'] })).toEqual(['title', 'ref']);
  });

  it('filtre (types de la vue, recherche, terminés masqués) et tri comme à l’écran', () => {
    expect(viewRows(def, view, items, DEFAULT_VIEW_TABLE_OPTIONS, cells).map((i) => i.ref)).toEqual(['RQ-2', 'RQ-3', 'RQ-10']);
    expect(viewRows(def, view, items, { ...DEFAULT_VIEW_TABLE_OPTIONS, hideClosed: true }, cells).map((i) => i.ref)).toEqual(['RQ-3', 'RQ-10']);
    expect(viewRows(def, view, items, { ...DEFAULT_VIEW_TABLE_OPTIONS, query: 'gam' }, cells).map((i) => i.ref)).toEqual(['RQ-3']);
    expect(viewRows(def, view, items, { ...DEFAULT_VIEW_TABLE_OPTIONS, sort: { key: 'title', dir: 1 } }, cells).map((i) => i.title)).toEqual(['alpha', 'Beta', 'Gamma']);
    expect(viewRows(def, view, items, { ...DEFAULT_VIEW_TABLE_OPTIONS, sort: { key: RISK_LEVEL_COLUMN, dir: -1 } }, cells).map((i) => i.ref)).toEqual(['RQ-10', 'RQ-3', 'RQ-2']);
    // D-611 : une valeur calculée absente vient en dernier dans les deux sens (elle venait en tête en tri décroissant).
  });

  it('textes des cellules : statut par son libellé, colonne calculée par son texte, vide si absente', () => {
    expect(viewCellText(def, a, 'state', cells)).toBe(openState.label);
    expect(viewCellText(def, a, RISK_LEVEL_COLUMN, cells)).toBe('Élevé');
    expect(viewCellText(def, b, RISK_LEVEL_COLUMN, cells)).toBe('');
    const t = viewTable(def, view, items, DEFAULT_VIEW_TABLE_OPTIONS, cells);
    expect(t.columns.map((col) => col.label)).toEqual(['Réf.', riskType.titleLabel ?? 'Titre', 'Statut', 'Niveau de risque']);
    expect(t.rows.map((r) => r.cells)).toEqual([
      ['RQ-2', 'alpha', doneState.label, ''],
      ['RQ-3', 'Gamma', openState.label, 'Faible'],
      ['RQ-10', 'Beta', openState.label, 'Élevé'],
    ]);
  });

  it('aides communes : numéro de référence et tri des valeurs calculées (absentes en dernier)', () => {
    expect(refNumber('RQ-12')).toBe(12);
    expect(refNumber('sans')).toBe(0);
    const cell = (sort: number | string | null) => ({ text: '', sort, tone: null, color: null, detail: null });
    expect(compareCells(cell(1), cell(2))).toBeLessThan(0);
    expect(compareCells(undefined, cell(1))).toBeGreaterThan(0);
    expect(compareCells(cell('b'), cell('a'))).toBeGreaterThan(0);
  });
});

describe('tri et recherche d’une liste (parcours-2, documents-17)', () => {
  const base = def.objectTypes.find((t) => t.key === 'action')!;
  const type = { ...base, key: 'lot', fields: [
    { key: 'charge', label: 'Charge', type: 'number' as const },
    { key: 'priorite', label: 'Priorité', type: 'enum' as const, options: [{ key: 'basse', label: 'Basse' }, { key: 'normale', label: 'Normale' }, { key: 'haute', label: 'Haute' }] },
  ] };
  const lots: MethodDefinition = { ...def, objectTypes: [...def.objectTypes, type] };
  const v: ViewDef = { key: 'lots', label: 'Lots', kind: 'list', typeKeys: ['lot'] };
  const lot = (n: number, title: string, fields: Item['fields'] = {}): Item => ({ ...risk(title, openState.key, `L-${n}`), typeKey: 'lot', state: null, fields });
  const refs = (items: Item[], key: string, dir: 1 | -1, query = '') => viewRows(lots, v, items, { ...DEFAULT_VIEW_TABLE_OPTIONS, query, sort: { key, dir } }, null).map((i) => i.ref).join(' ');

  it('nombre : sans valeur en dernier dans les deux sens', () => {
    const items = [lot(1, 'a', { charge: 12 }), lot(2, 'b'), lot(3, 'c', { charge: 3 }), lot(4, 'd'), lot(5, 'e', { charge: 8 })];
    expect(refs(items, 'charge', 1)).toBe('L-3 L-5 L-1 L-2 L-4');
    expect(refs(items, 'charge', -1)).toBe('L-1 L-5 L-3 L-2 L-4');
  });
  it('choix : l’ordre de la méthode, pas l’alphabet', () => {
    const items = [lot(1, 'a', { priorite: 'haute' }), lot(2, 'b', { priorite: 'normale' }), lot(3, 'c', { priorite: 'basse' }), lot(4, 'd')];
    expect(refs(items, 'priorite', -1)).toBe('L-1 L-2 L-3 L-4');
  });
  it('titre : en français ; recherche sans accents et avec l’apostrophe du clavier', () => {
    const items = [lot(1, 'Zone de test'), lot(2, 'écrire la charte'), lot(3, 'Choisir l’hébergeur')];
    expect(refs(items, 'title', 1)).toBe('L-3 L-2 L-1');
    expect(refs(items, 'title', 1, "l'heberg")).toBe('L-3');
  });
});
