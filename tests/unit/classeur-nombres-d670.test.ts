/** D-670 — un classeur produit porte de vrais nombres, de vraies dates et des calculs ; une donnée ne devient jamais une formule. */
import { describe, expect, it } from 'vitest';
import type { SheetDesign, WorkbookDesign } from '../../src/core/contracts/api/documents-template-editor';
import { calcIssues, columnAdded, columnRemoved, pasted, rowAdded, rowRemoved } from '../../src/core/documents/template-compose';
import { DEFAULT_ACCENT, designParts } from '../../src/core/documents/template-design';
import { dateStyles } from '../../src/core/imports/xlsx';
import { calcFormula, calcIssue, readCalc, shiftCalc } from '../../src/core/spreadsheets/calc';
import { withResults } from '../../src/core/spreadsheets/calc-results';
import { CellStyles, restated, shownNumber, typedData, typedText } from '../../src/core/spreadsheets/typed-cells';
import { readTemplateSheets, readXlsxControls, renderXlsxTemplate } from '../../src/core/spreadsheets/xlsx-template';

const cell = (text: string) => ({ text });
const sheetOf = (rows: string[][], n = rows[0]!.length): SheetDesign => ({ name: 'Budget', widths: Array.from({ length: n }, () => 18), rows: rows.map((r) => r.map(cell)) });
const book = (rows: string[][]): WorkbookDesign => ({ kind: 'xlsx', accent: DEFAULT_ACCENT, sheets: [sheetOf(rows)] });
const partsOf = (d: WorkbookDesign) => Object.fromEntries(designParts(d).map((p) => [p.name, p.text]));

describe('valeurs reconnues', () => {
  it.each([
    [30000, '30000', { kind: 'number', value: 30000, code: '#,##0' }],
    [30000, '30\u202f000,00\u00a0€', { kind: 'number', value: 30000, code: '#,##0.00\\ "€"' }],
    [12.345, '12,35 %', { kind: 'percent', value: 12.345, code: '0.00\\ %' }],
    [3, '3 sur 5', { kind: 'number', value: 3, code: '#,##0\\ "sur 5"' }],
    [2026, '2026', { kind: 'number', value: 2026, code: null }],
    ['2026-12-07', '07/12/2026', { kind: 'date', iso: '2026-12-07', code: 'dd/mm/yyyy' }],
  ])('donnée %s écrite « %s »', (raw, text, expected) => expect(typedData(raw, text)).toEqual(expected));

  it.each([[5, '50 % (1 sur 2)'], ['=1+1', '=1+1'], ['12', '12'], [12, 'Douze'], [null, null]])('donnée %s écrite « %s » : reste un texte', (raw, text) => expect(typedData(raw, text)).toBeNull());

  it.each(['007', '31/02/2026', 'A12', '=1+1', '12 jours', '1 25', ''])('texte tapé « %s » : reste un texte', (t) => expect(typedText(t)).toBeNull());
  it('texte tapé : nombre, pourcentage, montant et date', () => {
    expect(['1 250,50', '12 %', '40 €', '27/12/2026', '-3'].map((t) => typedText(t)?.kind)).toEqual(['number', 'percent', 'number', 'date', 'number']);
  });
  it('un code tapé sans espace n’est pas regroupé', () => {
    expect(typedText('75001')).toEqual({ kind: 'number', value: 75001, code: null });
    expect(typedText('75 001')).toMatchObject({ code: '#,##0' });
  });
  it('valeur relue sans son texte d’origine (enregistrée dans LibreOffice)', () => {
    expect(restated('2026-12-07', { raw: '2026-12-07', text: '07/12/2026' })).toBe('07/12/2026');
    expect(restated('2026-12-08', { raw: '2026-12-07', text: '07/12/2026' })).toBe('08/12/2026');
    expect(restated('30000', { raw: 30000, text: '30 000,00 €' })).toBe('30 000,00 €');
    expect(restated('30001', { raw: 30000, text: '30 000,00 €' })).toBe('30001');
    expect(restated('1250', { raw: '1 250', text: '1 250' })).toBe('1250');
  });
  it('aperçu d’un nombre selon son format', () => {
    expect(shownNumber(30000, '#,##0.00\\ "€"').replace(/\s/g, ' ')).toBe('30 000,00 €');
    expect(shownNumber(0.125, '0.0\\ %')).toBe('12,5 %');
  });
});

describe('calculs', () => {
  it('cinq formes, une plage qui touche la liste va jusqu’en bas', () => {
    expect(calcFormula('=SOMME(B2:B4)', 5, 1, null)).toBe('SUM(B2:B4)');
    expect(calcFormula('=somme( c6 )', 2, 2, 6)).toBe('SUM(C6:C1048576)');
    expect(calcFormula('=MOYENNE(B2:B4)', 5, 1, null)).toBe('IF(COUNT(B2:B4)=0,"",AVERAGE(B2:B4))');
  });
  it.each(['=1+', '=SOMME(B2:B4,C1)', '=HYPERLINK("http://x")', "=SOMME('A'!B2)", '=cmd|x!A1'])('« %s » n’est pas un calcul et le dit', (t) => {
    expect(readCalc(t)).toBeNull();
    expect(calcFormula(t, 1, 0, null)).toBeNull();
    expect(calcIssue(t, 1, 0, null)).toContain('restera du texte');
  });
  it('un total ne se compte pas lui-même', () => {
    expect(calcFormula('=SOMME(B2:B4)', 3, 1, null)).toBeNull();
    expect(calcFormula('=SOMME(B2:B4)', 9, 1, 4)).toBeNull();
  });
  it('toute la feuille est contrôlée, calculs croisés compris', () => {
    expect(calcIssues(sheetOf([['=SOMME(B1:B1)', '=SOMME(A1:A1)', '3'], ['=1+', '=SOMME(C1:C1)', '']])).map((x) => x.cell)).toEqual(['A1', 'B1', 'A2']);
  });
  it('un total déjà calculé dans le modèle se refait ; une formule inconnue laisse le total à Excel', () => {
    const styles = () => new CellStyles(partsOf(book([['a']]))['xl/styles.xml']!);
    const sheet = (rows: string) => `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>`;
    const total = '<row r="3"><c r="A3"><f>SUM(A1:A2)</f><v>0</v></c></row>';
    expect(withResults(sheet(`<row r="1"><c r="A1"><v>1000.5</v></c></row><row r="2"><c r="A2"><v>2</v></c></row>${total}`), styles()).xml).toContain('<f>SUM(A1:A2)</f><v>1002.5</v>');
    expect(withResults(sheet(`<row r="1"><c r="A1"><v>1000.5</v></c></row><row r="2"><c r="A2"><f>VLOOKUP(A1,C1:D9,2)</f><v>5</v></c></row>${total}`), styles()).xml).toContain('<f>SUM(A1:A2)</f><v>0</v>');
  });
  it('les calculs suivent les lignes et les colonnes', () => {
    expect(shiftCalc('=SOMME(B2:B4)', 'row', 2, 1)).toBe('=SOMME(B2:B5)');
    expect(shiftCalc('=SOMME(B2:B2)', 'row', 1, -1)).toBe('');
    const s = sheetOf([['Total', '=SOMME(B2:B3)'], ['a', '1'], ['b', '2']]);
    expect(rowAdded(s, 1).rows[0]![1]!.text).toBe('=SOMME(B3:B4)');
    expect(rowRemoved(s, 2).rows[0]![1]!.text).toBe('=SOMME(B2:B2)');
    expect(columnAdded(s, 0).rows[0]![2]!.text).toBe('=SOMME(C2:C3)');
    expect(columnRemoved(s, 0).rows[0]![0]!.text).toBe('=SOMME(A2:A3)');
  });
});

describe('classeur produit', () => {
  const design = book([['Total', '=SOMME(B4:B4)'], ['Le', '{{le}}'], ['Poste', 'Prévu'], ['{{l.nom}}', '{{l.prevu}}']]);
  const typed = (value: number, text: string) => ({ text, label: 'Prévu', typed: typedData(value, text)! });
  const produce = (rows: { nom: string; prevu: ReturnType<typeof typed> }[]) => {
    const parts = partsOf(design);
    const styles = new CellStyles(parts['xl/styles.xml']!);
    const sheets = [{ name: 'Budget', path: 's1', xml: parts['xl/worksheets/sheet1.xml']! }];
    const ctx = { strings: [], dates: new Set<number>(), date1904: false };
    const out = renderXlsxTemplate(sheets, ctx, parts['xl/workbook.xml']!, {
      scalars: { le: { text: '07/12/2026', label: 'Date', typed: typedData('2026-12-07', '07/12/2026')! } },
      lists: { l: { label: 'Budget', rows: rows.map((r, i) => ({ key: `B-${i}`, cells: { nom: { text: r.nom, label: 'Nom' }, prevu: r.prevu } })) } },
    }, undefined, styles);
    const after = { ...ctx, dates: dateStyles(styles.xml()) };
    const xml = out.sheets.get('s1')!;
    return { out, xml, read: readTemplateSheets([{ ...sheets[0]!, xml }], after) };
  };

  it('montants et dates vrais, total calculé, donnée « =… » gardée en texte', () => {
    const { xml, out, read } = produce([{ nom: '=1+1', prevu: typed(30000, '30 000,00 €') }, { nom: 'Licences', prevu: typed(1250.5, '1 250,50 €') }]);
    expect(xml).toContain('<f>SUM(B4:B1048576)</f><v>31250.5</v>');
    expect(xml.match(/<f>/g)).toHaveLength(1);
    expect(xml).toMatch(/r="B4" s="\d+"><v>30000<\/v>/);
    expect(xml).toMatch(/r="B5" s="\d+"><v>1250.5<\/v>/);
    expect(xml).toContain('=1+1</t>');
    expect(out.shown.get('s1')!.get('1:1')!.replace(/\s/g, ' ')).toBe('31 250,50 €');
    expect(read[0]!.parsed.records[1]!.cells[1]).toBe('2026-12-07');
  });

  it('relecture : une case intacte redit son texte, une case changée dit sa nouvelle valeur', () => {
    const { xml, out, read } = produce([{ nom: 'Licences', prevu: typed(30000, '30 000,00 €') }]);
    const texts = (parsed: (typeof read)[number]['parsed']) => Object.fromEntries(readXlsxControls(out.workbookXml, [{ name: 'Budget', parsed }]).map((c) => [c.tag, c.text]));
    expect(Object.values(texts(read[0]!.parsed)).map((t) => t?.replace(/\s/g, ' '))).toEqual(expect.arrayContaining(['07/12/2026', '30 000,00 €', 'Licences']));
    const changed = structuredClone(read[0]!.parsed);
    changed.records[1]!.cells[1] = '2026-12-09';
    changed.records[3]!.cells[1] = '31000';
    expect(Object.values(texts(changed))).toEqual(expect.arrayContaining(['09/12/2026', '31000']));
    expect(xml).not.toContain('{{');
    // LibreOffice retire le commentaire du nom : la case se dit alors « nue », à comparer à la valeur de la génération.
    const controls = (workbook: string) => readXlsxControls(workbook, [{ name: 'Budget', parsed: read[0]!.parsed }]);
    expect(controls(out.workbookXml).some((c) => c.bare)).toBe(false);
    expect(controls(out.workbookXml.replace(/ comment="[^"]*"/g, '')).every((c) => c.bare)).toBe(true);
  });

  it('liste vide : le total vaut 0', () => expect(produce([]).xml).toContain('<v>0</v>'));

  it('case dont l’auteur a choisi le format : il est gardé', () => {
    const styles = new CellStyles('<styleSheet><numFmts count="1"><numFmt numFmtId="170" formatCode="0.000"/></numFmts><cellXfs count="3"><xf numFmtId="0"/><xf numFmtId="49"/><xf numFmtId="170"/></cellXfs></styleSheet>');
    expect([styles.takesNumber(0), styles.takesNumber(1), styles.takesNumber(2)]).toEqual([true, false, true]);
    const made = styles.withFormat(0, 'dd/mm/yyyy');
    expect(styles.withFormat(0, 'dd/mm/yyyy')).toBe(made);
    expect(dateStyles(styles.xml()).has(made!)).toBe(true);
    expect(styles.xml()).toContain('<numFmts count="2">');
  });
});

describe('coller plusieurs cases d’Excel', () => {
  it('chaque valeur va dans sa case, la feuille grandit', () => {
    const r = pasted(sheetOf([['', ''], ['', '']]), 1, 1, 'Poste\tMontant\r\nLicences\t"1 200,00 €"\r\n')!;
    expect(r.sheet.rows.map((x) => x.map((c) => c.text))).toEqual([['', '', ''], ['', 'Poste', 'Montant'], ['', 'Licences', '1 200,00 €']]);
    expect(r.cut).toBe(false);
  });
  it('la ligne d’une liste reste la dernière', () => {
    const r = pasted(sheetOf([['', ''], ['{{l.a}}', '{{l.b}}']]), 0, 0, '1\t2\n3\t4')!;
    expect(r.sheet.rows.map((x) => x.map((c) => c.text))).toEqual([['1', '2'], ['3', '4'], ['{{l.a}}', '{{l.b}}']]);
  });
  it('une seule valeur : le collage ordinaire suffit ; trop grand : coupé et dit', () => {
    expect(pasted(sheetOf([['']]), 0, 0, 'bonjour')).toBeNull();
    expect(pasted(sheetOf([['']]), 0, 0, 'bonjour\n')).toBeNull();
    expect(pasted(sheetOf([['']]), 0, 0, Array.from({ length: 300 }, () => 'a\tb').join('\n'))!.cut).toBe(true);
  });
});
