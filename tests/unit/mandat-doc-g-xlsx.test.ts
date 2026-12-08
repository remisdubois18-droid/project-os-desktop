/**
 * D-288, tranche Doc-G (T-XLSX, S14-a en partie) — grille des cellules d'un classeur reçu (`core/spreadsheets/sheet-cells.ts`,
 * pur) et écriture ciblée par l'adaptateur XLSX (`backend/modules/documents/xlsx.ts`) : cellules calculées repérées par la
 * seule règle d'`editSheetXml` appelée « à blanc » (formule, formule partagée, plage matricielle), verrouillages par prudence
 * (texte enrichi, cellule masquée d'une fusion, en-tête d'un objet « Tableau », booléen, erreur, feuille protégée ou masquée),
 * nombres écrits à la française, dates, bornes (jamais une feuille tronquée en silence), recalcul demandé à l'ouverture.
 */
import { describe, expect, it } from 'vitest';
import { editNativeWorkbook, readNativeWorkbook } from '../../src/backend/modules/documents/xlsx';
import { dateStyles, sharedStrings } from '../../src/core/imports/xlsx';
import { cellValues, LOCK_CHART_SHEET, LOCK_FRACTION, LOCK_PERCENT, numberFormatStyles, parseFrenchNumber, readSheetGrid, richStringIndexes, SHEET_LOSSES, type SheetCellContext } from '../../src/core/spreadsheets/sheet-cells';
import { bigSheet, BUDGET, recuXlsxEntries, SUIVI } from '../fixtures/formats/recus-builder';

const entries = recuXlsxEntries();
const part = (name: string) => entries.find((e) => e.name === name)!.data.toString('utf8');
const ctx: SheetCellContext = {
  strings: sharedStrings(part('xl/sharedStrings.xml')),
  rich: richStringIndexes(part('xl/sharedStrings.xml')),
  dates: dateStyles(part('xl/styles.xml')),
  date1904: false,
};
const LIMITS = { rows: 2000, columns: 30 };
const suivi = () => readSheetGrid({ name: 'Suivi', xml: SUIVI, hidden: false, tables: [{ ref: 'A1:D4', headerRows: 1 }] }, ctx, LIMITS);
const cellOf = (grid: ReturnType<typeof suivi>, ref: string) => grid.rows.flatMap((r) => r.cells).find((c) => c.ref === ref)!;

describe('grille d’une feuille', () => {
  it('valeurs lues par l’import ; nombres et dates écrits à la française ; texte en ligne', () => {
    const g = suivi();
    expect(g).toMatchObject({ name: 'Suivi', locked: null, columns: 6 });
    expect(g.rows.map((r) => r.line)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(cellOf(g, 'A2')).toMatchObject({ text: 'Recette', kind: 'text', locked: null });
    expect(cellOf(g, 'B2')).toMatchObject({ text: '12,5', kind: 'number', locked: null });
    expect(cellOf(g, 'C2')).toMatchObject({ text: '15/03/2026', kind: 'date', locked: null });
    expect(cellOf(g, 'C6')).toMatchObject({ text: 'Note libre', kind: 'text', locked: null });
    expect(cellOf(g, 'E2')).toMatchObject({ text: '', kind: 'empty', locked: null });
    expect(cellOf(g, 'A5')).toMatchObject({ text: '', kind: 'empty', locked: null });
  });

  it('cellules calculées (appel « à blanc » d’editSheetXml) : SUM, formule partagée, plage matricielle', () => {
    const g = suivi();
    for (const ref of ['D2', 'D3', 'D4', 'F2', 'F3']) expect(cellOf(g, ref).locked, ref).toBe('cellule calculée (formule) : son résultat est recalculé par le tableur');
    expect(cellOf(g, 'D2').text).toBe('33,5');
  });

  it('verrouillés par prudence : en-tête du Tableau, cellule masquée d’une fusion, texte enrichi, booléen, erreur', () => {
    const g = suivi();
    for (const ref of ['A1', 'B1', 'C1', 'D1']) expect(cellOf(g, ref).locked, ref).toBe('en-tête d’un objet « Tableau »');
    expect(cellOf(g, 'E1').locked).toBeNull();
    expect(cellOf(g, 'A6').locked).toBeNull();
    expect(cellOf(g, 'B6').locked).toBe('cellule masquée par une fusion');
    expect(cellOf(g, 'A7')).toMatchObject({ text: 'Important : relire', locked: 'texte mis en forme par passages' });
    expect(cellOf(g, 'A8').locked).toBe('valeur logique (VRAI ou FAUX)');
    expect(cellOf(g, 'A9').locked).toBe('valeur d’erreur du tableur');
  });

  it('feuille masquée ou protégée : non modifiable, avec motif, sans cellule', () => {
    const hidden = readSheetGrid({ name: 'Paramètres', xml: BUDGET, hidden: true, tables: [] }, ctx, LIMITS);
    expect(hidden).toMatchObject({ locked: 'feuille masquée', rows: [] });
    const prot = readSheetGrid({ name: 'Protégée', xml: BUDGET.replace('</sheetData>', '</sheetData><sheetProtection sheet="1"/>'), hidden: false, tables: [] }, ctx, LIMITS);
    expect(prot).toMatchObject({ locked: 'feuille protégée', rows: [] });
  });

  it('bornes : au-delà des lignes ou des colonnes, la feuille est dite non modifiable (jamais tronquée en silence)', () => {
    const rows = readSheetGrid({ name: 'Grande', xml: bigSheet(21, 2), hidden: false, tables: [] }, ctx, { rows: 20, columns: 30 });
    expect(rows.locked).toBe('feuille de plus de 20 lignes : modifiable seulement dans un tableur');
    expect(rows.rows).toEqual([]);
    const cols = readSheetGrid({ name: 'Large', xml: bigSheet(2, 31), hidden: false, tables: [] }, ctx, LIMITS);
    expect(cols.locked).toBe('feuille de plus de 30 colonnes : modifiable seulement dans un tableur');
    expect(readSheetGrid({ name: 'Juste', xml: bigSheet(20, 30), hidden: false, tables: [] }, ctx, { rows: 20, columns: 30 }).locked).toBeNull();
  });
});

describe('reprise de la relecture indépendante', () => {
  it('protection sans « sheet » actif : feuille modifiable ; cellules vides mises en forme au-delà des données : ignorées pour la largeur', () => {
    const open = readSheetGrid({ name: 'Ouverte', xml: BUDGET.replace('</sheetData>', '</sheetData><sheetProtection objects="1"/>'), hidden: false, tables: [] }, ctx, LIMITS);
    expect(open.locked).toBeNull();
    const styled = BUDGET.replace('</row>', '<c r="AH1" s="2"/></row>');
    const g = readSheetGrid({ name: 'Mise en forme', xml: styled, hidden: false, tables: [] }, ctx, LIMITS);
    expect(g.locked).toBeNull();
    expect(g.columns).toBe(2);
  });

  it('partie « Tableau » mal formée : refus expliqué (VALIDATION), jamais une erreur interne', () => {
    const bad = recuXlsxEntries().map((e) => (e.name === 'xl/tables/table1.xml' ? { name: e.name, data: Buffer.from('<table ref="A1:D4"', 'utf8') } : e));
    expect(() => readNativeWorkbook(bad)).toThrow(expect.objectContaining({ code: 'VALIDATION' }));
  });

  it('tableau croisé dynamique : perte dite (non actualisé par le recalcul)', () => {
    const withPivot = [...recuXlsxEntries(), { name: 'xl/pivotTables/pivotTable1.xml', data: Buffer.from('<pivotTableDefinition/>', 'utf8') }];
    expect(readNativeWorkbook(withPivot).losses.join('\n')).toContain('1 tableau croisé dynamique : gardé tel quel, non actualisé');
  });
});

describe('relance 1 : cellule vide, formats de nombre, système 1904, bornes, feuille de graphique', () => {
  const S = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const STYLES = `<styleSheet xmlns="${S}"><numFmts count="2"><numFmt numFmtId="164" formatCode="0.0%"/><numFmt numFmtId="165" formatCode="# ?/?"/></numFmts><cellXfs count="7"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="49"/><xf numFmtId="10"/><xf numFmtId="164"/><xf numFmtId="12"/><xf numFmtId="165"/></cellXfs></styleSheet>`;
  const formats = numberFormatStyles(STYLES);
  const fctx: SheetCellContext = { ...ctx, dates: new Set([1]), formats };
  const xml = `<worksheet xmlns="${S}"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Code</t></is></c><c r="B1" s="2"/><c r="C1" s="3"><v>0.4</v></c><c r="D1" s="4"><v>0.25</v></c><c r="E1" s="5"><v>0.5</v></c><c r="F1" s="6"><v>0.75</v></c><c r="G1" s="1"><v>1500</v></c><c r="H1"><v>1</v></c></row><row r="2"><c r="A2"><v>2</v></c></row></sheetData></worksheet>`;
  const grid = readSheetGrid({ name: 'Codes', xml, hidden: false, tables: [] }, fctx, LIMITS);
  const at = (ref: string) => grid.rows.flatMap((r) => r.cells).find((c) => c.ref === ref)!;

  it('formats de nombre lus : texte, pourcentage, fraction (intégrés et personnalisés)', () => {
    expect([...formats.text]).toEqual([2]);
    expect([...formats.percent].sort()).toEqual([3, 4]);
    expect([...formats.fraction].sort()).toEqual([5, 6]);
  });

  it('pourcentage et fraction verrouillés avec motif ; cellule vide au format Texte : de nature texte', () => {
    expect(at('C1')).toMatchObject({ text: '0,4', locked: LOCK_PERCENT });
    expect(at('D1').locked).toBe(LOCK_PERCENT);
    expect(at('E1').locked).toBe(LOCK_FRACTION);
    expect(at('F1').locked).toBe(LOCK_FRACTION);
    expect(at('B1')).toMatchObject({ kind: 'text', locked: null });
    expect(SHEET_LOSSES.join('\n')).toContain('Les valeurs sont montrées sans leur format d’affichage (monnaie, séparateurs)');
  });

  it('cellule vide : zéro de tête gardé en texte, point décimal refusé, virgule acceptée ; format Texte : toujours du texte', () => {
    expect(cellValues(grid, [{ ref: 'B2', value: '01234' }, { ref: 'C2', value: '0612345678' }, { ref: 'D2', value: '12,5' }, { ref: 'E2', value: '-0,5' }])).toEqual([
      { line: 2, col: 1, value: '01234' },
      { line: 2, col: 2, value: '0612345678' },
      { line: 2, col: 3, value: 12.5 },
      { line: 2, col: 4, value: -0.5 },
    ]);
    expect(() => cellValues(grid, [{ ref: 'B2', value: '12.5' }])).toThrow(/Cellule B2 : écrivez un nombre à la française/);
    expect(() => cellValues(grid, [{ ref: 'B2', value: '1 234.5' }])).toThrow(/écrivez un nombre à la française/);
    expect(cellValues(grid, [{ ref: 'B1', value: '12,5' }, { ref: 'H2', value: '0' }])).toEqual([{ line: 1, col: 1, value: '12,5' }, { line: 2, col: 7, value: 0 }]);
  });

  it('classeur au système 1904 : date contrôlée dans ce système (jamais un numéro de série négatif)', () => {
    expect(at('G1')).toMatchObject({ kind: 'date' });
    expect(cellValues(grid, [{ ref: 'G1', value: '01/06/1903' }])).toHaveLength(1);
    expect(() => cellValues(grid, [{ ref: 'G1', value: '01/06/1903' }], true)).toThrow(/Cellule G1 : écrivez une date/);
    expect(cellValues(grid, [{ ref: 'G1', value: '01/06/1904' }], true)).toEqual([{ line: 1, col: 6, value: '01/06/1904' }]);
  });

  it('ligne vide mise en forme au-delà de la borne : feuille modifiable ; feuille de graphique : motif juste', () => {
    const styledTail = bigSheet(3, 2).replace('</sheetData>', '<row r="2500" s="1" customFormat="1"/></sheetData>');
    const g = readSheetGrid({ name: 'Longue', xml: styledTail, hidden: false, tables: [] }, ctx, { rows: 20, columns: 30 });
    expect(g.locked).toBeNull();
    expect(g.rows).toHaveLength(3);
    const chart = readSheetGrid({ name: 'Graphique', xml: `<chartsheet xmlns="${S}"><sheetPr/><drawing/></chartsheet>`, hidden: false, tables: [] }, ctx, LIMITS);
    expect(chart.locked).toBe(LOCK_CHART_SHEET);
  });
});

describe('valeurs saisies', () => {
  it('nombre à la française : espaces de milliers, virgule ; refus du point', () => {
    expect(parseFrenchNumber('1 234,5')).toBe(1234.5);
    expect(parseFrenchNumber('1 234,50')).toBe(1234.5);
    expect(parseFrenchNumber('-12')).toBe(-12);
    expect(parseFrenchNumber('12.5')).toBeNull();
    expect(parseFrenchNumber('12,5 €')).toBeNull();
    expect(parseFrenchNumber('')).toBeNull();
  });

  it('valeurs à écrire : nombre, date, texte, cellule vide ; refus expliqués', () => {
    const g = suivi();
    expect(cellValues(g, [{ ref: 'B2', value: '14,25' }, { ref: 'C2', value: '01/04/2026' }, { ref: 'A2', value: '42' }, { ref: 'E2', value: '3,5' }, { ref: 'E3', value: 'à voir' }, { ref: 'B3', value: '' }])).toEqual([
      { line: 2, col: 1, value: 14.25 },
      { line: 2, col: 2, value: '01/04/2026' },
      { line: 2, col: 0, value: '42' },
      { line: 2, col: 4, value: 3.5 },
      { line: 3, col: 4, value: 'à voir' },
      { line: 3, col: 1, value: '' },
    ]);
    expect(() => cellValues(g, [{ ref: 'B2', value: '12.5' }])).toThrow(/Cellule B2 : écrivez un nombre à la française/);
    expect(() => cellValues(g, [{ ref: 'C2', value: '31/02/2026' }])).toThrow(/Cellule C2 : écrivez une date/);
    expect(() => cellValues(g, [{ ref: 'D2', value: '1' }])).toThrow(/Cellule D2 : cellule calculée/);
    expect(() => cellValues(g, [{ ref: 'Z99', value: '1' }])).toThrow(/Cellule Z99 : hors de la feuille/);
    expect(() => cellValues(g, [{ ref: 'B2', value: '1' }, { ref: 'B2', value: '2' }])).toThrow(/deux fois/);
  });

  it('pertes dites : recalcul à l’ouverture, listes de validation non contrôlées', () => {
    expect(SHEET_LOSSES.join('\n')).toMatch(/recalculés qu’à l’ouverture dans un tableur/);
    expect(SHEET_LOSSES.join('\n')).toMatch(/listes de validation ne sont pas contrôlées/);
    for (const l of SHEET_LOSSES) expect(l).not.toMatch(/\(s\)/);
  });
});

describe('adaptateur XLSX : lecture du classeur et écriture ciblée', () => {
  it('quatre feuilles dans l’ordre ; protégée et masquée non modifiables ; pertes dites', () => {
    const { sheets, losses } = readNativeWorkbook(entries);
    expect(sheets.map((s) => [s.name, s.locked])).toEqual([
      ['Suivi', null],
      ['Budget', null],
      ['Protégée', 'feuille protégée'],
      ['Paramètres', 'feuille masquée'],
    ]);
    expect(losses.slice(0, SHEET_LOSSES.length)).toEqual([...SHEET_LOSSES]);
    expect(losses.join('\n')).toContain('2 feuilles ne sont pas modifiables ici');
  });

  it('deux feuilles modifiées : seules leurs parties et le classeur (recalcul) changent ; formules gardées', () => {
    const out = editNativeWorkbook(entries, [{ sheet: 'Suivi', ref: 'B2', value: '14,25' }, { sheet: 'Budget', ref: 'B1', value: '1 300' }]);
    const changed = out.filter((e, i) => !e.data.equals(entries[i]!.data)).map((e) => e.name);
    expect(changed).toEqual(['xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']);
    const text = (name: string) => out.find((e) => e.name === name)!.data.toString('utf8');
    expect(text('xl/workbook.xml')).toContain('<calcPr fullCalcOnLoad="1"/>');
    expect(text('xl/worksheets/sheet1.xml')).toContain('<c r="B2" s="2"><v>14.25</v></c>');
    expect(text('xl/worksheets/sheet1.xml')).toContain('<f>SUM(B2:B4)</f>');
    expect(text('xl/worksheets/sheet1.xml')).toContain('<f t="shared" ref="D3:D4" si="0">B3*2</f>');
    expect(text('xl/worksheets/sheet2.xml')).toContain('<c r="B1"><v>1300</v></c>');
  });

  it('refus, rien n’est écrit : cellule calculée, feuille protégée, feuille inconnue, aucune modification', () => {
    expect(() => editNativeWorkbook(entries, [{ sheet: 'Suivi', ref: 'D2', value: '0' }])).toThrow(/rien n’a été enregistré/);
    expect(() => editNativeWorkbook(entries, [{ sheet: 'Protégée', ref: 'A1', value: 'x' }])).toThrow(/feuille protégée/);
    expect(() => editNativeWorkbook(entries, [{ sheet: 'Inconnue', ref: 'A1', value: 'x' }])).toThrow(/feuille « Inconnue »/);
    expect(() => editNativeWorkbook(entries, [])).toThrow(/Aucune modification/);
  });
});
