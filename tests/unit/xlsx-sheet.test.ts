/**
 * Écart EC-30 : écriture fidèle dans une feuille d'un classeur XLSX — cellules synchronisées seules modifiées (style
 * conservé, texte en ligne, nombre, date en numéro de série), formules jamais remplacées, lignes retirées vidées sans
 * décalage, lignes ajoutées après la dernière ligne remplie, reste de la feuille réémis tel quel.
 */
import { describe, expect, it } from 'vitest';
import { columnLetters, dateToSerial, editSheetXml, encodeXstring, minimalWorkbook, requestRecalcOnLoad, sheetHasFormula, type XlsxSheetEdits } from '../../src/core/connectors';
import { decodeXstring, readSheet, sharedStrings, workbookSheets } from '../../src/core/imports';

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const sheet = (rows: string, extra = '') =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="${NS}"><dimension ref="A1:C3"/><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetData>${rows}</sheetData>${extra}</worksheet>`;
const ctx = { dates: new Set([2]), date1904: false };
const edits = (e: Partial<XlsxSheetEdits>): XlsxSheetEdits => ({ cells: [], appended: [], cleared: [], ...e });
const read = (xml: string) => readSheet(xml, ['Titre', 'Statut', 'Ancien'], new Set([2]), false).records.map((r) => [r.line, ...r.cells]);

const BASE = sheet(
  '<row r="1" spans="1:3"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c></row>' +
    '<row r="2" spans="1:3" ht="20" customHeight="1"><c r="A2" s="1" t="s"><v>2</v></c><c r="B2" s="2"><v>45292</v></c><c r="C2"><f>A2&amp;"!"</f><v>x</v></c></row>' +
    '<row r="3"><c r="A3" s="1" t="inlineStr"><is><t>Deux</t></is></c><c r="B3" s="2"><v>45293</v></c></row>',
  '<mergeCells count="1"><mergeCell ref="D1:E1"/></mergeCells><conditionalFormatting sqref="A1:A9"><cfRule type="expression" priority="1"><formula>A1="x"</formula></cfRule></conditionalFormatting>',
);

describe('écriture d’une feuille XLSX (EC-30)', () => {
  it('cellule modifiée : style conservé, texte en ligne, nombre, date au format date en numéro de série', () => {
    const r = editSheetXml(BASE, edits({ cells: [{ line: 2, col: 0, value: 'Nouveau & <titre>' }, { line: 2, col: 1, value: '02/01/2024' }, { line: 3, col: 1, value: 12.5 }] }), ctx);
    expect(r.blocked).toEqual([]);
    expect(r.xml).toContain('<c r="A2" s="1" t="inlineStr"><is><t xml:space="preserve">Nouveau &amp; &lt;titre&gt;</t></is></c>');
    // Date écrite comme date (cellule au format date) : numéro de série, style gardé.
    expect(r.xml).toContain('<c r="B2" s="2"><v>45293</v></c>');
    expect(r.xml).toContain('<c r="B3" s="2"><v>12.5</v></c>');
    expect(read(r.xml)[1]).toEqual([2, 'Nouveau & <titre>', '2024-01-02', 'x']);
  });

  it('reste de la feuille réémis tel quel : formules, fusions, mise en forme conditionnelle, attributs de ligne', () => {
    const r = editSheetXml(BASE, edits({ cells: [{ line: 3, col: 0, value: 'Trois' }] }), ctx);
    expect(r.xml).toContain('<c r="C2"><f>A2&amp;"!"</f><v>x</v></c>');
    expect(r.xml).toContain('<mergeCells count="1"><mergeCell ref="D1:E1"/></mergeCells>');
    expect(r.xml).toContain('<conditionalFormatting sqref="A1:A9"><cfRule type="expression" priority="1"><formula>A1="x"</formula></cfRule></conditionalFormatting>');
    expect(r.xml).toContain('<row r="2" spans="1:3" ht="20" customHeight="1">');
    expect(r.xml).toContain('<sheetViews><sheetView workbookViewId="0"/></sheetViews>');
    // Sans modification : identique à l'octet près.
    expect(editSheetXml(BASE, edits({}), ctx).xml).toBe(BASE);
  });

  it('cellule à formule visée : jamais remplacée, signalée', () => {
    const r = editSheetXml(BASE, edits({ cells: [{ line: 2, col: 2, value: 'écrasé' }, { line: 3, col: 0, value: 'Trois' }] }), ctx);
    expect(r.blocked).toEqual(['C2']);
    expect(r.xml).toContain('<c r="C2"><f>A2&amp;"!"</f><v>x</v></c>');
  });

  it('ligne retirée : valeurs vidées, styles conservés, lignes suivantes non décalées ; formule dans la ligne : ligne non vidée, signalée à part', () => {
    const r = editSheetXml(BASE, edits({ cleared: [3] }), ctx);
    expect(r.xml).toContain('<row r="3"><c r="A3" s="1"/><c r="B3" s="2"/></row>');
    expect(read(r.xml).map((x) => x[0])).toEqual([1, 2, 3]);
    const blocked = editSheetXml(BASE, edits({ cleared: [2] }), ctx);
    expect(blocked.blocked).toEqual([]);
    expect(blocked.blockedRows).toEqual([{ line: 2, cells: ['C2'] }]);
    expect(blocked.xml).toBe(BASE);
  });

  it('cellules calculées sans élément « f » : formule matricielle, débordement d’une formule dynamique, table de données (NOUVEAU-D-1)', () => {
    const arrays = sheet(
      '<row r="1"><c r="A1" t="s"><v>0</v></c></row>' +
        '<row r="2"><c r="A2"><v>1</v></c><c r="C2" cm="1"><f t="array" ref="C2:C4">SEQUENCE(3)</f><v>1</v></c><c r="E2"><f t="dataTable" ref="E2:F2" dt2D="0" dtr="0" r1="A1"/><v>5</v></c></row>' +
        '<row r="3"><c r="A3"><v>2</v></c><c r="C3"><v>2</v></c></row>',
    );
    const r = editSheetXml(arrays, edits({ cells: [{ line: 3, col: 2, value: 'écrasé' }, { line: 4, col: 2, value: 'débordement' }, { line: 2, col: 5, value: 'table' }, { line: 3, col: 0, value: 9 }] }), ctx);
    expect(r.blocked).toEqual(['C3', 'C4', 'F2']);
    expect(r.xml).toContain('<c r="C3"><v>2</v></c>');
    expect(r.xml).not.toContain('débordement');
    expect(r.xml).toContain('<c r="A3"><v>9</v></c>');
    // Ligne couverte par une plage calculée : non vidée.
    expect(editSheetXml(arrays, edits({ cleared: [3] }), ctx).blockedRows).toEqual([{ line: 3, cells: ['C3'] }]);
  });

  it('lignes ajoutées après la dernière ligne remplie ; ligne vide mise en forme remplie ; style de la ligne modèle repris', () => {
    const withBlank = sheet(
      '<row r="1"><c r="A1" t="s"><v>0</v></c></row><row r="2"><c r="A2" s="1" t="s"><v>2</v></c><c r="B2" s="2"><v>45292</v></c></row><row r="3" customFormat="1" s="1"><c r="A3" s="1"/></row>',
    );
    const r = editSheetXml(withBlank, edits({ appended: [['Ajoutée', '2024-01-03'], ['Seconde', 7]], styleFrom: 2 }), ctx);
    // La ligne 3 (vide, mise en forme) reçoit la première ligne ajoutée, sa mise en forme conservée.
    expect(r.xml).toContain('<row r="3" customFormat="1" s="1"><c r="A3" s="1" t="inlineStr"><is><t xml:space="preserve">Ajoutée</t></is></c><c r="B3" s="2"><v>45294</v></c></row>');
    expect(r.xml).toContain('<row r="4"><c r="A4" s="1" t="inlineStr"><is><t xml:space="preserve">Seconde</t></is></c><c r="B4" s="2"><v>7</v></c></row>');
    expect(r.xml).toContain('<dimension ref="A1:B4"/>');
    expect(read(r.xml).slice(2)).toEqual([
      [3, 'Ajoutée', '2024-01-03'],
      [4, 'Seconde', '1900-01-07'],
    ]);
  });

  it('colonne ajoutée à l’en-tête : cellule insérée à sa place, plage indicative de la ligne retirée', () => {
    const r = editSheetXml(BASE, edits({ cells: [{ line: 1, col: 4, value: 'Nouvelle' }] }), ctx);
    expect(r.xml).toContain('<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="E1" t="inlineStr">');
    expect(r.xml).toContain('<dimension ref="A1:E3"/>');
  });

  it('métadonnées de valeur retirées avec l’ancienne valeur ; texte échappé comme dans les classeurs, relu à l’identique (NOUVEAU-D-5)', () => {
    const rich = sheet('<row r="1"><c r="A1" s="1" t="e" vm="1" cm="2"><v>#VALUE!</v></c></row>');
    const text = 'a\u0001b _x0041_ \uFFFE';
    const r = editSheetXml(rich, edits({ cells: [{ line: 1, col: 0, value: text }] }), ctx);
    expect(r.xml).toContain('<c r="A1" s="1" t="inlineStr"><is><t xml:space="preserve">a_x0001_b _x005F_x0041_ _xFFFE_</t></is></c>');
    expect(readSheet(r.xml, [], new Set(), false).records[0]!.cells).toEqual([text]);
    expect(decodeXstring(encodeXstring(text))).toBe(text);
    // Textes partagés d'un tableur : `_x0041_` désigne « A ».
    expect(sharedStrings(`<sst xmlns="${NS}"><si><t>R_x00E9_union _x005F_x0041_</t></si></sst>`)).toEqual(['Réunion _x0041_']);
  });

  it('une valeur vide ne remplit pas une ligne ; date enregistrée en texte ISO (t="d") lue comme une date', () => {
    const s2 = sheet('<row r="1"><c r="A1" t="s"><v>0</v></c></row><row r="2"><c r="A2"><v></v></c></row><row r="3"><c r="B3" t="d"><v>2026-10-01T00:00:00</v></c></row>');
    const r = editSheetXml(s2, edits({ appended: [['x']] }), ctx);
    expect(r.xml).toContain('<row r="4"><c r="A4" t="inlineStr">');
    expect(readSheet(s2, [], new Set(), false).records[2]!.cells).toEqual(['', '2026-10-01']);
  });

  it('recalcul demandé à l’ouverture : attribut ajouté ou posé à sa place, le reste réémis tel quel (NOUVEAU-D-8)', () => {
    const wb = `<workbook xmlns="${NS}"><sheets><sheet name="A" sheetId="1"/></sheets><definedNames><definedName name="x">A!$A$1</definedName></definedNames><extLst><ext uri="u"/></extLst></workbook>`;
    const added = requestRecalcOnLoad(wb);
    expect(added).toBe(wb.replace('</definedNames>', '</definedNames><calcPr fullCalcOnLoad="1"/>'));
    const withCalc = `<workbook xmlns="${NS}"><sheets/><calcPr calcId="191029"/></workbook>`;
    expect(requestRecalcOnLoad(withCalc)).toBe(`<workbook xmlns="${NS}"><sheets/><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`);
    expect(requestRecalcOnLoad(requestRecalcOnLoad(withCalc))).toBe(requestRecalcOnLoad(withCalc));
    expect(sheetHasFormula(BASE)).toBe(true);
    expect(sheetHasFormula(sheet('<row r="1"><c r="A1"><v>1</v></c></row>'))).toBe(false);
    expect(sheetHasFormula('<x:worksheet><x:c><x:f>1</x:f></x:c></x:worksheet>')).toBe(true);
  });

  it('tableaux mis en forme comptés (ils ne s’étendent pas d’eux-mêmes)', () => {
    const r = editSheetXml(sheet('<row r="1"><c r="A1" t="s"><v>0</v></c></row>', '<tableParts count="1"><tablePart r:id="rId1" xmlns:r="x"/></tableParts>'), edits({}), ctx);
    expect(r.tables).toBe(1);
  });

  it('dates et colonnes', () => {
    expect(dateToSerial('2024-01-01', false)).toBe(45292);
    expect(dateToSerial('01/01/2024', false)).toBe(45292);
    expect(dateToSerial('2024-01-01', true)).toBe(43830);
    expect(dateToSerial('2024-02-30', false)).toBeNull();
    expect(dateToSerial('1900-02-01', false)).toBeNull();
    expect(dateToSerial('texte', false)).toBeNull();
    expect([0, 25, 26, 701, 702].map(columnLetters)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA']);
  });

  it('nouveau classeur : une feuille nommée, lisible par la lecture de l’import', () => {
    const parts = minimalWorkbook('Suivi & co');
    const { sheets } = workbookSheets(parts['xl/workbook.xml']!, parts['xl/_rels/workbook.xml.rels']!);
    expect(sheets).toEqual([{ name: 'Suivi & co', path: 'xl/worksheets/sheet1.xml' }]);
    const r = editSheetXml(parts['xl/worksheets/sheet1.xml']!, edits({ appended: [['Référence', 'Titre'], ['A-1', 'Recenser']] }), { dates: new Set(), date1904: false });
    expect(readSheet(r.xml, [], new Set(), false).records.map((x) => x.cells)).toEqual([
      ['Référence', 'Titre'],
      ['A-1', 'Recenser'],
    ]);
    expect(r.xml).toContain('<dimension ref="A1:B2"/>');
  });
});
