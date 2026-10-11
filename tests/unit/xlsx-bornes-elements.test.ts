/**
 * CH-60 (EC-58, suite) : budget total d'éléments XML pour l'analyse complète d'une feuille (IMP-6) — une feuille peut
 * emboîter des millions d'éléments dans une seule ligne, sans jamais atteindre la borne de cellules rendues, et
 * l'analyseur les matérialisait tous (~180 octets chacun) ; et comptage des lignes aligné sur la lecture (IMP-9) :
 * seuls les enfants directs de `sheetData` de nom local `row` comptent, comme `readSheet` (`children(data, 'row')`).
 */
import { describe, expect, it } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { MAX_SHEET_CELLS, countSheetRows, dateStyles, readSheet, sharedStrings, sheetRowsBefore, workbookSheets } from '../../src/core/imports';
import { MAX_XML_DEPTH, MAX_XML_ELEMENTS } from '../../src/core/documents/xml';

const sheet = (body: string) => `<worksheet><sheetData>${body}</sheetData></worksheet>`;

describe('budget d’éléments XML de la feuille (IMP-6)', () => {
  it('plus de 3 000 000 d’éléments imbriqués dans une ligne : refusé avant analyse, sans construire l’arbre', () => {
    expect(MAX_XML_ELEMENTS).toBe(3_000_000);
    const xml = sheet(`<row>${'<x/>'.repeat(3_000_010)}</row>`);
    const started = Date.now();
    let error: unknown;
    try {
      readSheet(xml, [], new Set(), false);
    } catch (e) {
      error = e;
    }
    expect(Date.now() - started).toBeLessThan(10_000);
    expect(PosError.is(error) && error.code).toBe('VALIDATION');
    expect((error as Error).message).toMatch(/^Feuille trop grande : plus de 3\D?000\D?000 éléments XML à lire \(fichier anormal ou fabriqué/);
  });

  it('budget proportionnel à `maxCells`, jamais sous 100 000 ni au-dessus de 3 000 000 ; option `maxElements` explicite', () => {
    const one = '<row r="1"><c r="A1"><v>1</v></c></row>';
    // maxCells petit : le plancher (100 000) garde les lectures de test ordinaires — la borne de cellules répond comme avant.
    const three = sheet('<row r="1"><c r="C1"><v>1</v></c></row><row r="2"><c r="A2"><v>2</v></c></row>');
    expect(() => readSheet(three, [], new Set(), false, { maxCells: 3 })).toThrow(/^Feuille trop grande : plus de 3 cellules/);
    // Option explicite : 68 éléments pour une feuille d'une soixantaine (5 + 30 × 2 + 3).
    const rich = sheet(`${one}${'<a><b/></a>'.repeat(30)}<row r="2"><c r="A2"><v>2</v></c></row>`);
    expect(() => readSheet(rich, [], new Set(), false, { maxElements: 60 })).toThrow(/^Feuille trop grande : plus de 60 éléments XML à lire/);
    expect(readSheet(rich, [], new Set(), false, { maxElements: 500 }).records.map((r) => r.cells)).toEqual([['1'], ['2']]);
    // Sous le plafond : une feuille de 100 000 éléments hors lignes reste lue comme avant.
    const fat = `<worksheet>${'<a><b/></a>'.repeat(40_000)}<sheetData>${one}</sheetData></worksheet>`;
    expect(readSheet(fat, [], new Set(), false).records).toEqual([{ line: 1, cells: ['1'] }]);
    // La borne de cellules répond toujours en premier sur une feuille ordinaire.
    const wide = sheet(Array.from({ length: 2 }, (_, i) => `<row r="${i + 1}"><c r="XFD${i + 1}"><v>1</v></c></row>`).join(''));
    expect(() => readSheet(wide, [], new Set(), false, { maxCells: 20_000 })).toThrow(/plus de 20\D?000 cellules à lire/);
    void MAX_SHEET_CELLS;
  });

  it('la coupe `maxRows` reste prise avant la borne : feuille longue à éléments ordinaires lue coupée', () => {
    const rows = Array.from({ length: 20 }, (_, i) => `<row r="${i + 1}"><c r="A${i + 1}"><v>${i}</v></c></row>`).join('');
    const r = readSheet(sheet(rows), [], new Set(), false, { maxRows: 10, maxElements: 10_000 });
    expect(r.truncated).toBe(true);
    expect(r.records).toHaveLength(10);
  });
});

describe('budget des parties compagnons du classeur (SEC-E-2)', () => {
  /**
   * Une partie décompressée jusqu'à 64 Mio (`IMPORT_MAX_XLSX_PART_BYTES`) était analysée sans aucun budget : le
   * chemin import/connecteur refusait seulement la feuille (`readSheet`, IMP-6). Les trois lectures compagnons
   * appliquent maintenant les mêmes gardes que l'adaptateur des modèles (`backend/modules/documents/xlsx.ts`) :
   * profondeur et nombre d'éléments mesurés sur le texte brut, refus avant toute construction d'arbre.
   */
  const over = MAX_XML_ELEMENTS + 10;
  const deep = MAX_XML_DEPTH + 10;
  const nested = (n: number) => '<d>'.repeat(n) + 'x' + '</d>'.repeat(n);

  it('textes partagés : trop d’éléments ou trop profond → refus VALIDATION, la partie nommée, aucun arbre construit', () => {
    const many = `<sst>${'<si/>'.repeat(over)}</sst>`;
    const started = Date.now();
    let error: unknown;
    try {
      sharedStrings(many);
    } catch (e) {
      error = e;
    }
    expect(Date.now() - started).toBeLessThan(10_000);
    expect(PosError.is(error) && error.code).toBe('VALIDATION');
    expect((error as Error).message).toMatch(/partie xl\/sharedStrings\.xml contient plus de 3\D?000\D?000 éléments XML \(fichier anormal ou fabriqué\)/);
    expect(() => sharedStrings(`<sst>${nested(deep)}</sst>`)).toThrow(/partie xl\/sharedStrings\.xml contient des éléments imbriqués sur plus de 256 niveaux/);
  });

  it('classeur et relations : chaque partie est gardée avant son analyse', () => {
    const rels = '<Relationships><Relationship Id="r" Target="worksheets/sheet1.xml"/></Relationships>';
    const wb = `<workbook><sheets><sheet name="F1" r:id="r"/></sheets></workbook>`;
    // Rels trop profondes : refus qui nomme la partie.
    expect(() => workbookSheets(wb, `<Relationships>${nested(deep)}</Relationships>`)).toThrow(/partie xl\/_rels\/workbook\.xml\.rels contient des éléments imbriqués/);
    // Classeur à trop d'éléments : refus qui nomme la partie ; les rels saines ont été analysées avant sans arbre pour lui.
    const manyWb = `<workbook>${'<s/>'.repeat(over)}<sheets><sheet name="F1" r:id="r"/></sheets></workbook>`;
    const started = Date.now();
    expect(() => workbookSheets(manyWb, rels)).toThrow(/partie xl\/workbook\.xml contient plus de 3\D?000\D?000 éléments XML/);
    expect(Date.now() - started).toBeLessThan(10_000);
    // Parties saines : lecture inchangée.
    expect(workbookSheets(wb, rels)).toEqual({ sheets: [{ name: 'F1', path: 'xl/worksheets/sheet1.xml' }], date1904: false });
  });

  it('styles de date : trop d’éléments → refus avant analyse', () => {
    const many = `<styleSheet>${'<xf/>'.repeat(over)}</styleSheet>`;
    const started = Date.now();
    expect(() => dateStyles(many)).toThrow(/partie xl\/styles\.xml contient plus de 3\D?000\D?000 éléments XML/);
    expect(Date.now() - started).toBeLessThan(10_000);
    expect(() => dateStyles(`<styleSheet>${nested(deep)}</styleSheet>`)).toThrow(/partie xl\/styles\.xml contient des éléments imbriqués/);
    // Une feuille de styles ordinaire reste lue (formats de date intégrés).
    expect(dateStyles('<styleSheet><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>')).toEqual(new Set([1]));
  });
});

describe('comptage des lignes aligné sur la lecture (IMP-9)', () => {
  it('seuls les enfants directs de `sheetData` de nom local `row` comptent', () => {
    // `x:row` imbriqué dans une ligne (`extLst`), `xdr:row` après `sheetData` : jamais comptés ; `<y:row/>` enfant
    // direct : compté (nom local, comme la lecture complète).
    const xml = sheet('<row r="1"/><row r="2"><extLst><x:row/><x:any><x:row/></x:any></extLst></row><y:row/><z/>') + '<xdr:row/>';
    expect(countSheetRows(xml, 100)).toBe(3);
    // `row` cité en commentaire, en CDATA ou en instruction : texte, pas balise.
    const noise = sheet('<!-- <row r="9"/> --><![CDATA[ <row/> ]]><?pi <row/>?><row/>' + '<row/>'.repeat(4));
    expect(countSheetRows(noise, 100)).toBe(5);
    // `sheetData` vide ou absent : comptage 0 / repli prudent (borne + 1).
    expect(countSheetRows('<worksheet><sheetData/></worksheet>', 100)).toBe(0);
    expect(countSheetRows('<worksheet><row/></worksheet>', 100)).toBe(101);
    // Texte non sûr (déclaration, section non refermée) : repli prudent, jamais un comptage optimiste.
    expect(countSheetRows(sheet('<!DOCTYPE x><row/>'), 100)).toBe(101);
    expect(countSheetRows(sheet('<row/><!-- jamais refermé'), 100)).toBe(101);
    // Comptage arrêté à la borne passée en argument.
    expect(countSheetRows(sheet('<row/>'.repeat(10)), 3)).toBe(4);
  });

  it('`sheetRowsBefore` : même comptage, attribut `r` lu comme la lecture, lignes imbriquées ignorées', () => {
    // Numéros qui sautent (MC23-M-1) et écritures moins courantes (MC24-M-1), identiques à l'ancienne règle.
    const xml = sheet('<row r="1"/><row/><row r="7"/><row/><x:row/>');
    expect(sheetRowsBefore(xml, 7)).toBe(2); // lignes 1 et 2 (implicite) avant la ligne 7
    expect(sheetRowsBefore(xml, 8)).toBe(3); // la ligne 8 est le 4e enfant `row` (`x:row` enfant direct : nom local `row`)
    expect(sheetRowsBefore("<worksheet><sheetData><row r='1'/><row r = '2'/><row><c/></row></sheetData></worksheet>", 3)).toBe(2);
    // Une ligne `row` imbriquée dans une autre ne fait pas avancer le compte, comme la coupe.
    const nested = sheet('<row r="1"><extLst><row r="99"/></extLst></row><row r="5"/>');
    expect(sheetRowsBefore(nested, 5)).toBe(1);
    // Ligne non trouvée ou texte non sûr : repli `line - 1` (coupe plus courte, prudente).
    expect(sheetRowsBefore(sheet('<row/>'), 10)).toBe(9);
    expect(sheetRowsBefore(sheet('<!DOCTYPE x><row/>'), 10)).toBe(9);
  });

  it('`readSheet` garde la même règle : `x:row` imbriqué et `xdr:row` hors `sheetData` jamais lus', () => {
    const xml =
      '<worksheet><xdr:row><c r="A0"><v>0</v></c></xdr:row><sheetData><row r="1"><c r="A1"><v>1</v></c><extLst><x:row><c r="Z9"><v>9</v></c></x:row></extLst></row></sheetData></worksheet>';
    expect(readSheet(xml, [], new Set(), false).records).toEqual([{ line: 1, cells: ['1'] }]);
  });
});
