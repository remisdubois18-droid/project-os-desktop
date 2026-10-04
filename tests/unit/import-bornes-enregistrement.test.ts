/**
 * Bornes d'un enregistrement dans la lecture commune (coordination) :
 * - MC18-M-5 : une ligne CSV de 10 485 760 séparateurs était lue en entier (pic de 417 Mo) et donnait un fichier sans
 *   en-tête. Tout appel de `parseCsv` borne désormais les cellules d'un enregistrement : `CSV_MAX_RECORD_CELLS`
 *   (20 000) en lecture bornée (`maxRecords` : import et connecteurs), `CSV_MAX_RECORD_CELLS_WIDE` (100 000) sinon
 *   (lecture MPX de l'import et des documents, détection du séparateur) ; seul un `maxRecordCells` explicite la lève
 *   (revue IMP-2 : un `.csv` commençant par « MPX, » passait par la lecture MPX, sans borne). Un champ de 10 Mo n'est
 *   plus recopié caractère par caractère (IMP-7).
 * - MC19-M-8 : la coupe d'une feuille XLSX (`readSheet(…, { maxRows })`) comptait tout élément nommé `row`, même
 *   imbriqué dans l'`extLst` d'une ligne : 2 600 lignes portant trois `y:row` d'extension donnaient « Ce fichier n’est
 *   pas un classeur XLSX lisible ». Une ligne est un enfant direct de `sheetData` de nom local `row`, quel que soit son
 *   préfixe (règle de la lecture complète de `cb19102`, revue IMP-4), pour la coupe comme pour la lecture complète ;
 *   aucune portée d'espaces de noms (IMP-1 : coût quadratique) ni expression régulière compilée par nom lu (IMP-3).
 */
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { readExchangeBytes } from '../../src/backend/modules/connectors/files';
import { mpxParagraphs, mpxReader } from '../../src/backend/modules/documents/readers';
import { ZipWriter } from '../../src/backend/util/zip';
import { minimalWorkbook } from '../../src/core/connectors';
import { PosError } from '../../src/core/contracts/errors';
import { CSV_MAX_RECORD_CELLS, CSV_MAX_RECORD_CELLS_WIDE, detectDelimiter, parseCsv, readSheet, readTable } from '../../src/core/imports';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { testEnv, type TestEnv } from '../helpers/backend';

const TWENTY = '20 000';
const HUNDRED = '100 000';
/** Message exact du refus d'un enregistrement trop large (ligne, séparateur et limite ; aucun contenu du fichier). */
const tooWide = (line: number, sep: string, max = TWENTY) =>
  `La ligne ${line} compte plus de ${max} valeurs (séparateur : ${sep}) : la limite est de ${max} par ligne. Vérifiez le séparateur ; sinon, retirez les valeurs ou séparateurs en trop.`;

function refusal(run: () => unknown): PosError {
  try {
    run();
  } catch (e) {
    if (PosError.is(e)) return e;
    throw e;
  }
  throw new Error('la lecture aurait dû être refusée');
}

const TEN_MB = 10 * 1024 * 1024;
const width = (n: number, sep = ';') => Array.from({ length: n }, () => 'v').join(sep);
/** Fichier « MPX » d'une seule ligne de virgules après l'en-tête, de `size` caractères au total. */
const mpxCommas = (size: number) => {
  const head = 'MPX,Outil,4.0,ANSI\r\n';
  return head + ','.repeat(size - head.length);
};

describe('CSV : borne de cellules d’un enregistrement (MC18-M-5)', () => {
  it('borne de 20 000 cellules en lecture bornée : 20 000 lues, 20 001 refusées, message neutre (ligne, séparateur, limite)', () => {
    expect(CSV_MAX_RECORD_CELLS).toBe(20_000);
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
    const line = ';'.repeat(TEN_MB);
    const t0 = performance.now();
    const e = refusal(() => readTable(line, ';', { maxRecords: 10_002 }));
    expect(performance.now() - t0).toBeLessThan(1000);
    expect(e.message).toBe(tooWide(1, 'point-virgule'));
  });

  it('borne au-dessus de 16 001 colonnes : l’en-tête trop large garde son message (MC17-EC58)', () => {
    const wide = 'a;'.repeat(16_000) + 'a\n' + 'x\n'.repeat(10);
    expect(refusal(() => readTable(wide, ';', { maxRecords: 10_002 })).message).toContain('16 001 colonnes : la limite est de 500.');
  });

  it('sans `maxRecords` : borne de 100 000 cellules par défaut, levée seulement par `maxRecordCells` explicite (IMP-2)', () => {
    expect(CSV_MAX_RECORD_CELLS_WIDE).toBe(100_000);
    // MPX : 30 001 champs dans un enregistrement, voulus par MC14-R-1 (puis bornés par la lecture MPX).
    expect(parseCsv('61,' + Array.from({ length: 30_000 }, (_, i) => i + 1).join(','), ',').records[0]!.cells).toHaveLength(30_001);
    expect(parseCsv(width(100_000, ','), ',').records[0]!.cells).toHaveLength(100_000);
    const e = refusal(() => parseCsv(width(100_001, ','), ','));
    expect([e.code, e.message, e.details]).toEqual(['VALIDATION', tooWide(1, 'virgule', HUNDRED), { line: 1, maxRecordCells: 100_000 }]);
    // 10 Mo de virgules sans `maxRecords` : refus tôt.
    const t0 = performance.now();
    expect(refusal(() => parseCsv(','.repeat(TEN_MB), ',')).message).toBe(tooWide(1, 'virgule', HUNDRED));
    expect(performance.now() - t0).toBeLessThan(1000);
    // Détection du séparateur : 64 Kio lus, jamais de refus, même sur des séparateurs seuls.
    for (const sep of [';', ',', '\t']) expect(() => detectDelimiter(sep.repeat(200_000))).not.toThrow();
    expect(detectDelimiter('Titre;Liste\n' + `a;${','.repeat(30_000)}\n` + 'b;c\n'.repeat(5)).delimiter).toBe(';');
    // `maxRecordCells` explicite : borne choisie par l'appelant, ou levée.
    expect(refusal(() => parseCsv('a;b;c', ';', { maxRecordCells: 2 })).details).toEqual({ line: 1, maxRecordCells: 2 });
    expect(parseCsv('a;b', ';', { maxRecordCells: 2 }).records[0]!.cells).toEqual(['a', 'b']);
    expect(parseCsv(width(100_001, ','), ',', { maxRecordCells: Number.POSITIVE_INFINITY }).records[0]!.cells).toHaveLength(100_001);
    expect(parseCsv(width(20_001), ';', { maxRecords: 10, maxRecordCells: Number.POSITIVE_INFINITY }).records[0]!.cells).toHaveLength(20_001);
  });

  it('lecture MPX (import et documents) : une ligne de 10 Mo de virgules est refusée tôt par la lecture commune (IMP-2)', () => {
    const t0 = performance.now();
    expect(refusal(() => mpxParagraphs(mpxCommas(TEN_MB))).message).toBe(tooWide(2, 'virgule', HUNDRED));
    expect(performance.now() - t0).toBeLessThan(1500);
  });

  it('un champ de 10 Mo (sans séparateur, ou guillemet jamais refermé) est lu par tranches, sans copie caractère par caractère (IMP-7)', () => {
    for (const [text, issues] of [
      ['a'.repeat(TEN_MB), 0],
      ['"' + ';'.repeat(TEN_MB - 1), 1],
      ['"' + 'ab\r\n'.repeat(TEN_MB / 4), 1],
    ] as const) {
      const t0 = performance.now();
      const t = readTable(text, ';', { maxRecords: 10_002 });
      expect(performance.now() - t0).toBeLessThan(800);
      expect(t.issues).toHaveLength(issues);
      expect(t.headers).toHaveLength(1);
    }
    // Valeurs exactes : guillemets doublés, fins de ligne d'un champ (CR, LF, CRLF → LF), texte après le guillemet fermant.
    expect(parseCsv(' "a""b\r\nc\rd\ne" x;"";z\r\n', ';').records[0]!.cells).toEqual(['a"b\nc\nd\ne x', '', 'z']);
    expect(parseCsv('"' + 'x'.repeat(100_000) + '"y', ';').records[0]!.cells[0]).toBe('x'.repeat(100_000) + 'y');
  });

  it('connecteurs : le tableur d’échange d’une ligne de 10 Mo de séparateurs est refusé par la lecture commune', () => {
    const bytes = new Uint8Array(Buffer.alloc(TEN_MB, ';'));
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
const timed = <T>(run: () => T): [T, number] => {
  const t0 = performance.now();
  const out = run();
  return [out, performance.now() - t0];
};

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
    // Seule une ligne sans valeur reste après la coupe : `blankTail`.
    const tail = sheet(extRows(3, 2) + '<row r="4"><extLst><ext uri="{x}" xmlns:y="urn:y"><y:row/></ext></extLst></row>');
    expect([read(tail, 3).truncated, read(tail, 3).blankTail]).toEqual([true, true]);
  });

  it('ligne = enfant direct de `sheetData` de nom local `row`, quel que soit le préfixe ou l’espace de noms (IMP-4, comme `cb19102`)', () => {
    const rows =
      extRow(1, 0) +
      '<y:row xmlns:y="urn:autre" r="2"><y:c r="A2"><y:v>7</y:v></y:c></y:row>' +
      '<row xmlns="urn:autre" r="3"><c r="A3"><v>8</v></c></row>' +
      '<k:row r="4"><k:c r="A4"><k:v>9</k:v></k:c></k:row>' +
      extRow(5, 0);
    const xml = sheet(rows);
    const full = read(xml);
    expect(full.records.map((r) => r.line)).toEqual([1, 2, 3, 4, 5]);
    expect(full.records.slice(1, 4).map((r) => r.cells)).toEqual([['7'], ['8'], ['9']]);
    for (let k = 0; k <= 6; k++) {
      expect(read(xml, k).records).toEqual(full.records.slice(0, k));
      expect(read(xml, k).truncated).toBe(k < 5 ? true : undefined);
    }
    // Une ligne préfixée compte pour la coupe : coupée juste après la ligne 1, la fin n'est pas vide (ligne 4), même si la
    // ligne préfixée qui suit la coupe est vide (une coupe plus tardive la relirait et dirait la fin vide à tort).
    const late = sheet(extRow(1, 0) + '<x:row r="2"/><row r="3"/>' + extRow(4, 0));
    expect(read(late, 1)).toEqual({ records: [{ line: 1, cells: ['L1'] }], issues: [], truncated: true });
    // `sheetData` préfixé sans déclaration, lignes sans préfixe : lues (aucune ligne ignorée en silence).
    const undeclared = `<worksheet><x:sheetData><row r="1"><c r="A1"><v>1</v></c></row><row r="2"><c r="A2"><v>2</v></c></row></x:sheetData></worksheet>`;
    expect(read(undeclared).records.map((r) => r.line)).toEqual([1, 2]);
    expect(read(undeclared, 1)).toMatchObject({ records: [{ line: 1 }], truncated: true });
    // Feuille sans déclaration d'espace de noms (écrite par certains outils) : lue comme avant.
    expect(read(sheet(extRows(3, 1), '<worksheet>')).records).toHaveLength(3);
  });

  it('éléments étrangers enfants directs de `sheetData` par millions (fichier fabriqué) : coupe quand même, sans analyse complète', () => {
    const xml = sheet(extRow(1, 0) + '<y:foo xmlns:y="urn:y"/>'.repeat(1_000_000), `<worksheet xmlns="${NS}" xmlns:y="urn:y">`);
    const [r, ms] = timed(() => read(xml, 10_002));
    expect(ms).toBeLessThan(1500);
    expect(r).toMatchObject({ records: [{ line: 1, cells: ['L1'] }], truncated: true, blankTail: true });
  });

  it('`sheetData` imbriqué dans un élément intermédiaire : la coupe referme tous les éléments ouverts (MC18-XLSX-2)', () => {
    const xml = sheet(extRows(5, 1), `<worksheet xmlns="${NS}"><wrap>`, '</wrap></worksheet>');
    const full = read(xml);
    expect(full.records).toHaveLength(5);
    for (let k = 0; k <= 6; k++) expect(read(xml, k).records).toEqual(full.records.slice(0, k));
  });

  it('ligne contenant une `row` non vide de même nom dans son `extLst` : sautée en entier, la coupe a lieu (IMP-5, profondeur)', () => {
    // Le texte après la coupe (ligne 4 mal formée) n'est jamais lu : seule une coupe juste évite l'erreur d'analyse.
    const nested = '<row r="1"><c r="A1"><v>1</v></c><extLst><ext uri="{x}" xmlns="urn:autre"><row><c><v>5</v></c></row><row/></ext></extLst></row>';
    const xml = sheet(nested + extRow(2, 0) + extRow(3, 0) + '<row r="4"><c r="A4"><v>1</v></row>');
    expect(() => read(xml)).toThrow();
    expect(read(xml, 2)).toEqual({ records: [{ line: 1, cells: ['1'] }, { line: 2, cells: ['L2'] }], issues: [], truncated: true });
  });

  it('coût linéaire : 17 000 éléments imbriqués déclarant chacun un préfixe, sous une seconde (IMP-1)', () => {
    const d = 17_000;
    const open = Array.from({ length: d }, (_, i) => `<w xmlns:q${i}="urn:q">`).join('');
    const xml = sheet(extRow(1, 0), `<worksheet xmlns="${NS}">${open}`, `${'</w>'.repeat(d)}</worksheet>`);
    for (const maxRows of [10_002, undefined]) {
      const [r, ms] = timed(() => read(xml, maxRows));
      expect(r.records).toEqual([{ line: 1, cells: ['L1'] }]);
      expect(ms).toBeLessThan(1000);
    }
  });

  it('coût linéaire : 10 000 préfixes sur la racine et 10 000 lignes qui en déclarent un (IMP-1, k × n)', () => {
    const k = 10_000;
    const n = 10_000;
    const roots = Array.from({ length: k }, (_, i) => ` xmlns:p${i}="urn:p${i}"`).join('');
    const rows = Array.from({ length: n }, (_, i) => `<row r="${i + 1}" xmlns:z="urn:z"><c r="A${i + 1}"><v>${i}</v></c></row>`).join('');
    const xml = sheet(rows, `<worksheet xmlns="${NS}"${roots}>`);
    for (const maxRows of [10_002, undefined]) {
      const [r, ms] = timed(() => read(xml, maxRows));
      expect(r.records).toHaveLength(n);
      expect(r.truncated).toBeUndefined();
      expect(ms).toBeLessThan(1500);
    }
  });

  it('noms lus dans le fichier : aucune expression régulière compilée par nom (IMP-3)', () => {
    // Un nom d'enfant de 100 000 caractères : lu sans erreur, comme à `cb19102`.
    const long = 'e' + 'x'.repeat(99_999);
    const xml = sheet(extRow(1, 0) + `<${long}>v</${long}>` + extRow(2, 0));
    for (const maxRows of [1, 10_002, undefined]) expect(read(xml, maxRows).records.length).toBe(maxRows === 1 ? 1 : 2);
    // 4 000 enfants aux noms distincts de 3 000 caractères (24 Mo) : coût de l'analyse seule.
    const distinct = Array.from({ length: 4000 }, (_, i) => {
      const t = `e${i}${'x'.repeat(3000)}`;
      return `<${t}>x</${t}>`;
    }).join('');
    const [r, ms] = timed(() => read(sheet(extRow(1, 0) + distinct), 10_002));
    expect(r.records).toHaveLength(1);
    expect(ms).toBeLessThan(1000);
  });

  it('`maxRows` hors domaine refusé (IMP-8, MC18-XLSX-2 (3))', () => {
    const xml = sheet(extRows(3, 0));
    for (const bad of [Number.NaN, 1.5, -1, Number.POSITIVE_INFINITY]) expect(() => read(xml, bad)).toThrow(TypeError);
    expect(read(xml, 0)).toMatchObject({ records: [], truncated: true });
  });
});

describe('parcours réels : import, connecteurs et documents reçoivent le refus ou la lecture', () => {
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
    writeFileSync(path, ';'.repeat(TEN_MB));
    await expect(preview(path)).rejects.toMatchObject({ code: 'VALIDATION', message: tooWide(1, 'point-virgule') });
  });

  it('import d’un `.csv` commençant par « MPX, » (lecture MPX) : une ligne de 10 Mo de virgules est refusée tôt (IMP-2)', async () => {
    const path = join(env.root, 'contourne.csv');
    writeFileSync(path, mpxCommas(TEN_MB));
    const t0 = performance.now();
    await expect(preview(path)).rejects.toMatchObject({ code: 'VALIDATION', message: tooWide(2, 'virgule', HUNDRED) });
    expect(performance.now() - t0).toBeLessThan(3000);
  });

  it('aperçu d’un document `.mpx` : la même ligne est refusée par la lecture commune, plus lue sans borne (IMP-2)', () => {
    const path = join(env.root, 'planning.mpx');
    writeFileSync(path, mpxCommas(TEN_MB));
    expect(() => mpxReader.paragraphs(path)).toThrow(tooWide(2, 'virgule', HUNDRED));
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
