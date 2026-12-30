/** D-656 : « 1.500 » reste lu 1,5 ; l'aperçu d'un fichier CSV avertit que ce nombre peut compter des milliers. */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { findType } from '../../src/core/domain/method-model';
import { isAmbiguousThousands } from '../../src/core/domain/values';
import { buildPlan, readTable } from '../../src/core/imports';
import { tableFromRecords } from '../../src/core/imports/csv';
import { readSheet } from '../../src/core/imports/xlsx';
import { AMBIGUOUS_NUMBERS_PREFIX } from '../../src/core/imports/plan';
import { simpleMethod } from '../../src/core/methods/builtin';

const def: MethodDefinition = structuredClone(simpleMethod);
findType(def, 'action')!.fields.push({ key: 'cout', label: 'Coût', type: 'number' });
const plan = (cells: string[], csv = true) => {
  const table = readTable(['Titre;Coût', ...cells.map((c, i) => `T${i};${c}`)].join('\n'), ';');
  return buildPlan({ table: csv ? { ...table, typedAsText: true } : table, def, type: findType(def, 'action')!, existing: [], currentPhase: null, settings: {}, fileName: 'export.csv' });
};
const told = (p: ReturnType<typeof plan>) => p.rows.flatMap((r, i) => (r.warnings.some((w) => w.startsWith(AMBIGUOUS_NUMBERS_PREFIX)) ? [i] : []));

it('isAmbiguousThousands : un seul séparateur, trois chiffres après, pas de zéro devant', () => {
  for (const v of ['1.500', '1,500', '12.000 €', '-3,250', ' 999.999 ']) expect(isAmbiguousThousands(v), v).toBe(true);
  for (const v of ['0.500', '1500', '1.50', '1.5000', '1 500', '1.500,00', '1.500.000', '1234.567', '']) expect(isAmbiguousThousands(v), v).toBe(false);
});

describe('aperçu d’un fichier CSV', () => {
  it('lit 1,5 comme avant et avertit, avec le compte et l’exemple', () => {
    const p = plan(['1.500 €', '800', '12.000']);
    expect(p.rows[0]!.patch).toEqual({ cout: 1.5 });
    expect(told(p)).toEqual([0, 2]);
    expect(p.rows[0]!.warnings.join()).toContain('2 nombres de la colonne « Coût » (par exemple « 1.500 € », lu 1,5) pourraient compter des milliers');
    expect(p.rows[0]!.status).toBe('create');
    expect(p.problems).toEqual([]);
  });
  it('une autre valeur montre que le signe est décimal : rien', () => {
    expect(told(plan(['1.500', '12.5']))).toEqual([]);
    expect(told(plan(['1,234', '7,25 €']))).toEqual([]);
  });
  it('l’autre signe ne lève pas le doute', () => expect(told(plan(['1.500', '12,5']))).toEqual([0]));
  it('classeur, dont les nombres sont de vrais nombres : rien', () => expect(told(plan(['1.500'], false))).toEqual([]));
});

it('classeur (D-1317) : un nombre à deux lectures écrit en texte avertit, un vrai nombre jamais', () => {
  const sheet = `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
    <row r="1"><c r="A1" t="inlineStr"><is><t>Titre</t></is></c><c r="B1" t="inlineStr"><is><t>Coût</t></is></c></row>
    <row r="2"><c r="A2" t="inlineStr"><is><t>Texte</t></is></c><c r="B2" t="s"><v>0</v></c></row>
    <row r="3"><c r="A3" t="inlineStr"><is><t>Nombre</t></is></c><c r="B3"><v>12.345</v></c></row>
    <row r="4"><c r="A4" t="inlineStr"><is><t>Autre nombre</t></is></c><c r="B4"><v>12.5</v></c></row>
  </sheetData></worksheet>`;
  const table = tableFromRecords(readSheet(sheet, ['1.500'], new Set(), false));
  const p = buildPlan({ table, def, type: findType(def, 'action')!, existing: [], currentPhase: null, settings: {}, fileName: 'suivi.xlsx' });
  expect(p.rows.map((r) => r.patch.cout)).toEqual([1.5, 12.345, 12.5]);
  expect(told(p)).toEqual([0]);
  expect(p.rows[0]!.warnings.join()).toContain('1 nombre de la colonne « Coût » (par exemple « 1.500 », lu 1,5) pourrait compter des milliers');
});
