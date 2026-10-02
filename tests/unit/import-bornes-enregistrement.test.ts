/**
 * Bornes d'un enregistrement dans la lecture commune (coordination) :
 * - MC18-M-5 : une ligne CSV de 10 485 760 séparateurs était lue en entier (pic de 417 Mo) et donnait un fichier sans
 *   en-tête. En lecture bornée (`maxRecords`, import et connecteurs), un enregistrement de plus de
 *   `CSV_MAX_RECORD_CELLS` cellules est refusé dès la borne atteinte, avec un message neutre.
 * - MC19-M-8 : la coupe d'une feuille XLSX (`readSheet(…, { maxRows })`) comptait tout élément nommé `row`, même
 *   imbriqué dans l'`extLst` d'une ligne ou d'un autre espace de noms : 2 600 lignes portant trois `y:row` d'extension
 *   donnaient « Ce fichier n’est pas un classeur XLSX lisible ». Seuls comptent les `row` enfants directs de
 *   `sheetData`, dans l'espace de noms de `sheetData`.
 */
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { readExchangeBytes } from '../../src/backend/modules/connectors/files';
import { ZipWriter } from '../../src/backend/util/zip';
import { minimalWorkbook } from '../../src/core/connectors';
import { PosError } from '../../src/core/contracts/errors';
import { CSV_MAX_RECORD_CELLS, detectDelimiter, parseCsv, readSheet, readTable } from '../../src/core/imports';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

/** Message exact du refus d'un enregistrement trop large (ligne et séparateur, aucun contenu du fichier). */
const tooWide = (line: number, sep: string) =>
  `La ligne ${line} compte plus de 20 000 valeurs (séparateur : ${sep}) : la limite est de 20 000 par ligne. Vérifiez le séparateur ; sinon, retirez les valeurs ou séparateurs en trop.`;

function refusal(run: () => unknown): PosError {
  try {
    run();
  } catch (e) {
    if (PosError.is(e)) return e;
    throw e;
  }
  throw new Error('la lecture aurait dû être refusée');
}

describe('CSV : borne de cellules d’un enregistrement (MC18-M-5)', () => {
  it('borne de 20 000 cellules en lecture bornée : 20 000 lues, 20 001 refusées, message neutre (ligne, séparateur, limite)', () => {
    expect(CSV_MAX_RECORD_CELLS).toBe(20_000);
    const width = (n: number, sep = ';') => Array.from({ length: n }, () => 'v').join(sep);
    expect(parseCsv(width(20_000), ';', { maxRecords: 10 }).records[0]!.cells).toHaveLength(20_000);
    const e = refusal(() => parseCsv(width(20_001), ';', { maxRecords: 10 }));
    expect(e.code).toBe('VALIDATION');
    expect(e.message).toBe(tooWide(1, 'point-virgule'));
    expect(e.details).toEqual({ line: 1, maxRecordCells: 20_000 });
    // Ligne du refus : première ligne physique de l'enregistrement ; virgule et tabulation nommées.
    expect(refusal(() => parseCsv(`a,b\r\n"x\ny",${width(20_001, ',')}`, ',', { maxRecords: 10 })).message).toBe(tooWide(2, 'virgule'));
    expect(refusal(() => parseCsv(`a\tb\n\n${width(25_000, '\t')}\n`, '\t', { maxRecords: 10 })).message).toBe(tooWide(3, 'tabulation'));
    // Séparateurs entre guillemets : une seule valeur, jamais comptés.
    expect(parseCsv(`"${';'.repeat(50_000)}";b`, ';', { maxRecords: 10 }).records[0]!.cells).toEqual([';'.repeat(50_000), 'b']);
    // Le message ne reprend aucun contenu du fichier.
    expect(refusal(() => parseCsv(`secret;${width(20_001)}`, ';', { maxRecords: 10 })).message).not.toContain('secret');
  });

  it('une ligne de 10 485 760 séparateurs est refusée tôt, au lieu d’un fichier « sans en-tête » de 417 Mo', () => {
    const line = ';'.repeat(10 * 1024 * 1024);
    const t0 = performance.now();
    const e = refusal(() => readTable(line, ';', { maxRecords: 10_002 }));
    expect(performance.now() - t0).toBeLessThan(1000);
    expect(e.message).toBe(tooWide(1, 'point-virgule'));
  });

  it('borne au-dessus de 16 001 colonnes : l’en-tête trop large garde son message (MC17-EC58)', () => {
    const wide = 'a;'.repeat(16_000) + 'a\n' + 'x\n'.repeat(10);
    expect(refusal(() => readTable(wide, ';', { maxRecords: 10_002 })).message).toContain('16 001 colonnes : la limite est de 500.');
  });

  it('sans `maxRecords` (MPX, détection du séparateur) : rien ne change, aucune borne', () => {
    // MPX : 30 001 champs dans un enregistrement, bornés par la lecture MPX elle-même (MC14-R-1).
    expect(parseCsv('61,' + Array.from({ length: 30_000 }, (_, i) => i + 1).join(','), ',').records[0]!.cells).toHaveLength(30_001);
    // Détection : un champ de 30 000 virgules dans un fichier à points-virgules ne la fait pas échouer.
    const text = 'Titre;Liste\n' + `a;${','.repeat(30_000)}\n` + 'b;c\n'.repeat(5);
    expect(detectDelimiter(text).delimiter).toBe(';');
    // `maxRecordCells` explicite : borne choisie par l'appelant.
    expect(refusal(() => parseCsv('a;b;c', ';', { maxRecordCells: 2 })).details).toEqual({ line: 1, maxRecordCells: 2 });
    expect(parseCsv('a;b', ';', { maxRecordCells: 2 }).records[0]!.cells).toEqual(['a', 'b']);
  });

  it('connecteurs : le tableur d’échange d’une ligne de 10 Mo de séparateurs est refusé par la lecture commune', () => {
    const bytes = new Uint8Array(Buffer.alloc(10 * 1024 * 1024, ';'));
    const t0 = performance.now();
    expect(() => readExchangeBytes(bytes, 'csv', false)).toThrow(tooWide(1, 'point-virgule'));
    expect(performance.now() - t0).toBeLessThan(2000);
    // Juste sous la borne : lu (une ligne vide, aucun en-tête), comme avant.
    expect(readExchangeBytes(new Uint8Array(Buffer.alloc(19_999, ';')), 'csv', false)?.table.headers).toEqual([]);
  });
});

/** Feuille XLSX (espace de noms principal par défaut) avec les lignes données. */
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const sheet = (rows: string, root = `<worksheet xmlns="${NS}">`, rootEnd = '</worksheet>') =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${root}<dimension ref="A1"/><sheetData>${rows}</sheetData><pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>${rootEnd}`;
const read = (xml: string, maxRows?: number) => readSheet(xml, [], new Set(), false, maxRows === undefined ? {} : { maxRows });
/** Ligne `r` d'une valeur, suivie de `ext` éléments `y:row` dans l'`extLst` de la ligne (`CT_Row` admet `extLst`). */
const extRow = (r: number, ext: number, value = `L${r}`) =>
  `<row r="${r}"><c r="A${r}" t="inlineStr"><is><t>${value}</t></is></c>` +
  (ext ? `<extLst><ext uri="{00000000-0000-0000-0000-000000000001}" xmlns:y="urn:exemple:extension">${'<y:row a="1"/>'.repeat(ext)}</ext></extLst>` : '') +
  '</row>';
const extRows = (n: number, ext: number) => Array.from({ length: n }, (_, i) => extRow(i + 1, ext)).join('');

describe('XLSX : seules les lignes de premier niveau de `sheetData` comptent (MC19-M-8)', () => {
  it('2 600 lignes portant trois `y:row` d’extension : lues en entier (plus « illisible »)', () => {
    const xml = sheet(extRows(2600, 3));
    const r = read(xml, 10_002);
    expect(r.truncated).toBeUndefined();
    expect(r.records).toHaveLength(2600);
    expect(r.records.at(-1)).toEqual({ line: 2600, cells: ['L2600'] });
    expect(r).toEqual(read(xml));
  });

  it('6 000 lignes portant une extension : lues en entier (plus « plus de 10 002 lignes »)', () => {
    const r = read(sheet(extRows(6000, 1)), 10_002);
    expect(r.truncated).toBeUndefined();
    expect(r.records).toHaveLength(6000);
  });

  it('coupe exacte malgré les extensions : résultat identique à la lecture complète tronquée, pour toute borne', () => {
    const xml = sheet(extRows(12, 3) + '<row r="13"/>' + extRow(14, 2));
    const full = read(xml);
    expect(full.records).toHaveLength(14);
    for (let k = 0; k <= 15; k++) {
      const cut = read(xml, k);
      expect(cut.records).toEqual(full.records.slice(0, k));
      expect(cut.truncated).toBe(k < 14 ? true : undefined);
      // La ligne 14 porte une valeur : la fin n'est jamais vide.
      expect(cut.blankTail).toBeUndefined();
    }
    // Seule la ligne vide reste après la coupe : `blankTail`.
    const tail = sheet(extRows(3, 2) + '<row r="4"><extLst><ext uri="{x}" xmlns:y="urn:y"><y:row/></ext></extLst></row>');
    expect([read(tail, 3).truncated, read(tail, 3).blankTail]).toEqual([true, true]);
  });

  it('espace de noms : un `row` enfant de `sheetData` d’un autre espace de noms n’est pas une ligne ; le même espace sous un autre préfixe en est une', () => {
    const rows =
      extRow(1, 0) +
      '<y:row xmlns:y="urn:autre" r="2"><y:c r="A2"><y:v>7</y:v></y:c></y:row>' +
      '<row xmlns="urn:autre" r="3"><c r="A3"><v>8</v></c></row>' +
      `<z:row xmlns:z="${NS}" r="4"><z:c r="A4"><z:v>9</z:v></z:c></z:row>` +
      extRow(5, 0);
    const xml = sheet(rows);
    const full = read(xml);
    expect(full.records.map((r) => r.line)).toEqual([1, 4, 5]);
    expect(full.records[1]).toEqual({ line: 4, cells: ['9'] });
    for (let k = 0; k <= 4; k++) expect(read(xml, k).records).toEqual(full.records.slice(0, k));
    expect(read(xml, 2).truncated).toBe(true);
    expect(read(xml, 3).truncated).toBeUndefined();
    // Préfixe pour l'espace principal (racine `x:`) : lignes `x:row` lues, `row` sans préfixe (aucun espace) non.
    const px = `<?xml version="1.0"?>\n<x:worksheet xmlns:x="${NS}"><x:sheetData><x:row r="1"><x:c r="A1"><x:v>1</x:v></x:c></x:row><row r="2"><c r="A2"><v>2</v></c></row><x:row r="3"><x:c r="A3"><x:v>3</x:v></x:c></x:row></x:sheetData></x:worksheet>`;
    expect(read(px).records.map((r) => r.line)).toEqual([1, 3]);
    expect(read(px, 1)).toMatchObject({ records: [{ line: 1 }], truncated: true });
    // Feuille sans déclaration d'espace de noms (écrite par certains outils) : lue comme avant.
    expect(read(sheet(extRows(3, 1), '<worksheet>')).records).toHaveLength(3);
  });

  it('éléments étrangers enfants directs de `sheetData` par millions (fichier fabriqué) : coupe quand même, sans analyse complète', () => {
    const xml = sheet(extRow(1, 0) + '<y:row xmlns:y="urn:y"/>'.repeat(1_000_000), `<worksheet xmlns="${NS}" xmlns:y="urn:y">`);
    const t0 = performance.now();
    const r = read(xml, 10_002);
    expect(performance.now() - t0).toBeLessThan(1500);
    expect(r).toMatchObject({ records: [{ line: 1, cells: ['L1'] }], truncated: true, blankTail: true });
  });

  it('`sheetData` imbriqué dans un élément intermédiaire : la coupe referme tous les éléments ouverts (MC18-XLSX-2)', () => {
    const xml = sheet(extRows(5, 1), `<worksheet xmlns="${NS}"><wrap>`, '</wrap></worksheet>');
    const full = read(xml);
    expect(full.records).toHaveLength(5);
    for (let k = 0; k <= 6; k++) expect(read(xml, k).records).toEqual(full.records.slice(0, k));
  });
});

describe('parcours réels : import et connecteurs reçoivent le refus ou la lecture', () => {
  let env: TestEnv;
  let app: BackendApp;
  let projectId: string;

  beforeEach(async () => {
    env = testEnv();
    app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    await app.call('methods.importDefinition', { definition: pilotageSimpleMethod() });
    projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'exemple.simple_pilotage' })).id;
  });
  afterEach(() => env.cleanup());

  const preview = (sourcePath: string) => app.call('imports.preview', { target: { projectId }, sourcePath, typeKey: 'action' });

  it('import CSV : une ligne de 10 Mo de séparateurs est refusée avec le message de la lecture commune', async () => {
    const path = join(env.root, 'separateurs.csv');
    writeFileSync(path, ';'.repeat(10 * 1024 * 1024));
    await expect(preview(path)).rejects.toMatchObject({ code: 'VALIDATION', message: tooWide(1, 'point-virgule') });
  });

  it('import XLSX : 2 600 lignes portant des extensions `y:row` sont lues (MC19-M-8)', async () => {
    const parts = minimalWorkbook('Actions');
    const rows = [extRow(1, 3, 'Intitulé'), ...Array.from({ length: 2599 }, (_, i) => extRow(i + 2, 3, `Tâche ${i + 1}`))].join('');
    parts['xl/worksheets/sheet1.xml'] = parts['xl/worksheets/sheet1.xml']!.replace('<sheetData/>', `<sheetData>${rows}</sheetData>`);
    const z = new ZipWriter(null);
    for (const [name, text] of Object.entries(parts)) z.add(name, Buffer.from(text, 'utf8'));
    z.finish();
    const path = join(env.root, 'extensions.xlsx');
    writeFileSync(path, z.bytes());
    const p = await preview(path);
    expect(p.problems).toEqual([]);
    expect(p.source).toMatchObject({ format: 'xlsx', dataRows: 2599 });
    expect(p.counts.create).toBe(2599);
  });
});
