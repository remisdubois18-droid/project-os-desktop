/**
 * Table d'une vue (P3-4, D3-5 du moment A des missions 3) : colonnes, libellés, filtre, tri et textes tels qu'affichés
 * par la vue Liste ; règle unique partagée avec l'export des vues (chantier L).
 */
import { describe, expect, it } from 'vitest';
import type { Item, ModuleColumnValues } from '../../src/core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../src/core/contracts/method';
import { applyFormulas } from '../../src/core/domain/expressions';
import { DEFAULT_VIEW_TABLE_OPTIONS, compareCells, compareSortValues, refNumber, viewCellText, viewColumn, viewColumnKeys, viewRows, viewTable } from '../../src/core/domain/view-table';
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
    expect(viewRows(def, view, items, { ...DEFAULT_VIEW_TABLE_OPTIONS, sort: { key: RISK_LEVEL_COLUMN, dir: -1 } }, cells).map((i) => i.ref)).toEqual(['RQ-2', 'RQ-10', 'RQ-3']);
    // Comportement de l'écran conservé : en tri décroissant, une valeur calculée absente vient en tête.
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

  it('tri par responsable dans l’ordre alphabétique français (audit du 18/12/2026, TRV-06) : « Élodie » avant « Thomas », vide en dernier', () => {
    const who = (title: string, responsable: string | null) => {
      const i = risk(title);
      return { ...i, fields: { ...i.fields, responsable } } as Item;
    };
    const list = [who('t', 'Thomas Girard'), who('e', 'Élodie Perrin'), who('v', null), who('a', 'alain Durand'), who('z', 'Zoé Martin')];
    const asc = viewRows(def, view, list, { ...DEFAULT_VIEW_TABLE_OPTIONS, sort: { key: 'responsable', dir: 1 } }, null).map((i) => i.title);
    expect(asc).toEqual(['a', 'e', 't', 'z', 'v']);
    const desc = viewRows(def, view, list, { ...DEFAULT_VIEW_TABLE_OPTIONS, sort: { key: 'responsable', dir: -1 } }, null).map((i) => i.title);
    expect(desc).toEqual(['v', 'z', 't', 'e', 'a']);
    expect(compareSortValues('Élodie', 'Thomas')).toBeLessThan(0);
    expect(compareSortValues('Tâche 10', 'Tâche 9')).toBeGreaterThan(0);
    expect(compareSortValues(2, 10)).toBeLessThan(0);
    expect(compareSortValues(null, 'a')).toBeGreaterThan(0);
  });
});
