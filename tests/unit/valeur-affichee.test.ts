/** D-1490 : une case d'un classeur s'écrit comme le tableur l'affiche en français (`core/spreadsheets/shown-cell.ts`). */
import { describe, expect, it } from 'vitest';
import { cellWriter, plainShown, shownIsoDate, shownWithCode } from '../../src/core/spreadsheets/shown-cell';
import { readOdsSheets } from '../../src/core/spreadsheets/ods';
import { parseXml } from '../../src/core/documents/xml';
import { readSheet } from '../../src/core/imports/xlsx';

/** Espaces insécables ramenés à l'espace, pour lire l'essai. */
const plain = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
const shown = (value: number, code: string) => plain(shownWithCode(value, code));

describe('nombres', () => {
  it.each([
    [1000, '00000', '01000'],
    [612345678, '0#" "##" "##" "##" "##', '06 12 34 56 78'],
    [1234.5, '#,##0.00\\ "€"', '1 234,50 €'],
    [1234.5, '#,##0.00\\ [$€-40C]', '1 234,50 €'],
    [1234.5, '_-* #,##0.00\\ "€"_-;\\-* #,##0.00\\ "€"_-;_-* "-"??\\ "€"_-;_-@_-', '1 234,50 €'],
    [0, '_-* #,##0.00\\ "€"_-;\\-* #,##0.00\\ "€"_-;_-* "-"??\\ "€"_-;_-@_-', '- €'],
    [-1234.5, '#,##0.00;[Red](#,##0.00)', '(1 234,50)'],
    [-5, '#,##0', '-5'],
    [0.125, '0.0%', '12,5%'],
    [0.125, '0%', '13%'],
    [2.675, '0.00', '2,68'],
    [1234942.47, '0.0,,"M€"', '1,2M€'],
    [12500, '#,##0,"k€"', '13k€'],
    [7, '"N° "0000', 'N° 0007'],
    [0, '0;-0;;@', ''],
    [80, '[<100]"petit "0;"grand "0', 'petit 80'],
    [120, '[<100]"petit "0;"grand "0', 'grand 120'],
    [0.5, '#.##', ',5'],
    [3, '0.###', '3'],
    [12345, '0.00E+00', '1,23E+04'],
    [1.005, '0.00E+00', '1,01E+00'],
    [1.5, '# ?/?', '1,5'],
    [12, '0" jours"', '12 jours'],
  ])('%s avec « %s » : %s', (value, code, text) => expect(shown(value, code)).toBe(text));

  it('sans format : quinze chiffres, une virgule', () => {
    expect(plainShown(0.1 + 0.2)).toBe('0,3');
    expect(plainShown(12345678901234)).toBe('12345678901234');
    expect(plainShown(0.0000001)).toBe('0,0000001');
  });

  it('un nombre garde son unité et ses milliers sur la même ligne', () => {
    expect(shownWithCode(1234.5, '#,##0.00\\ "€"')).toBe('1\u202f234,50\u00a0€');
  });

  it('le début d’un texte sans chiffre garde ses espaces ordinaires', () => {
    expect(shownWithCode(12, '"Lot numéro "0" bis ter"')).toBe('Lot numéro 12\u00a0bis\u00a0ter');
    expect(shownWithCode(12, `"${'a '.repeat(200)}"0`)).toBe('12');
  });

  it('un code illisible, trop long ou sans section pour ce nombre rend le nombre, jamais une erreur', () => {
    expect(shownWithCode(1.5, '['.repeat(50))).toBe('1,5');
    expect(shownWithCode(1.5, '0'.repeat(5000))).toBe('1,5');
    expect(shownWithCode(1.5, '[>100]0')).toBe('1,5');
    expect(shownWithCode(-3, 'dd/mm/yyyy')).toBe('-3');
    expect(shownWithCode(1e300, '0')).toBe('1e+300');
  });
});

describe('dates, heures et durées', () => {
  it.each([
    [46056, 'dd/mm/yyyy;@', '03/02/2026'],
    [46056, 'd mmmm yyyy', '3 février 2026'],
    [46056, '[$-40C]dddd\\ d\\ mmmm\\ yyyy;@', 'mardi 3 février 2026'],
    [46056, '[$-409]mmmm\\ d\\,\\ yyyy;@', 'February 3, 2026'],
    [46056, '[$-F800]dddd\\,\\ mmmm\\ dd\\,\\ yyyy', 'mardi 3 février 2026'],
    [46056, 'mmm-yy', 'févr.-26'],
    [0.3958333333333333, 'hh:mm', '09:30'],
    [0.3958333333333333, '[$-F400]h:mm:ss\\ AM/PM', '09:30:00'],
    [0.75, 'h:mm AM/PM', '6:00 PM'],
    [46056.3958333333, 'dd/mm/yyyy hh:mm', '03/02/2026 09:30'],
    [1.75, '[h]:mm', '42:00'],
    [0.0015, 'mm:ss.0', '02:09,6'],
    [60, 'dd/mm/yyyy', '29/02/1900'],
  ])('%s avec « %s » : %s', (value, code, text) => expect(shown(value, code)).toBe(text));

  it('calendrier 1904 et date enregistrée en ISO', () => {
    expect(shownWithCode(0, 'dd/mm/yyyy', true)).toBe('01/01/1904');
    expect(shownIsoDate('2027-02-03', null)).toBe('03/02/2027');
    expect(shownIsoDate('2027-02-03', '09:30:00')).toBe('03/02/2027 09:30');
  });
});

describe('feuille lue pour une personne ou pour une donnée', () => {
  const styles = `<styleSheet><numFmts><numFmt numFmtId="170" formatCode="00000"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="170"/><xf numFmtId="20"/><xf numFmtId="44"/></cellXfs></styleSheet>`;
  const sheet = '<worksheet><sheetData><row r="1"><c r="A1" s="1"><v>1000</v></c><c r="B1" s="2"><v>0.3958333333333333</v></c><c r="C1" s="3"><v>12.5</v></c><c r="D1"><v>1234.5</v></c><c r="E1" t="d"><v>2027-02-03T00:00:00</v></c></row></sheetData></worksheet>';
  it('la valeur interne reste celle des imports', () => {
    expect(readSheet(sheet, [], new Set([2]), false).records[0]!.cells).toEqual(['1000', '1899-12-31 09:30:00', '12.5', '1234.5', '2027-02-03']);
    expect(readSheet(sheet, [], new Set([2]), false, { show: cellWriter(styles, false) }).records[0]!.cells.map(plain)).toEqual(['01000', '09:30', '12,50 €', '1234,5', '03/02/2027']);
  });

  it('classeur ODF : le texte affiché, sinon la valeur à la française', () => {
    const cell = (attrs: string, text?: string) => `<table:table-cell ${attrs}>${text === undefined ? '' : `<text:p>${text}</text:p>`}</table:table-cell>`;
    const content = parseXml(
      `<office:document-content xmlns:office="o" xmlns:table="t" xmlns:text="x"><office:body><office:spreadsheet><table:table table:name="F"><table:table-row>${[
        cell('office:value-type="float" office:value="1000"', '01000'),
        cell('office:value-type="time" office:time-value="PT09H30M00S"', '09:30'),
        cell('office:value-type="time" office:time-value="PT09H30M00S"'),
        cell('office:value-type="percentage" office:value="0.125"'),
        cell('office:value-type="currency" office:currency="EUR" office:value="1234.5"'),
        cell('office:value-type="date" office:date-value="2027-02-03"'),
        cell('office:value-type="float" office:value="1234.5"'),
      ].join('')}</table:table-row></table:table></office:spreadsheet></office:body></office:document-content>`,
    );
    expect(readOdsSheets(content, { shown: true })[0]!.result.records[0]!.cells.map(plain)).toEqual(['01000', '09:30', '09:30', '12,5 %', '1 234,50 €', '03/02/2027', '1234,5']);
    expect(readOdsSheets(content)[0]!.result.records[0]!.cells).toEqual(['1000', 'PT09H30M00S', 'PT09H30M00S', '0.125', '1234.5', '2027-02-03', '1234.5']);
  });
});
