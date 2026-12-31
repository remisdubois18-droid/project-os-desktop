/** D-1494 (SDN-08) : le tableau de chiffres d'un graphique n'est plus annoncé comme un objet incorporé, une fois vérifié ; tout le reste l'est encore. */
import { describe, expect, it } from 'vitest';
import { packageParts, workbooksInside, type Entry } from '../../src/backend/modules/documents/package';
import { ZipWriter } from '../../src/backend/util/zip';
import { findActiveContent } from '../../src/core/documents/active-content';

const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const TYPES = 'http://schemas.openxmlformats.org/package/2006/content-types';
const S = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const SHEET = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const CHART = 'application/vnd.openxmlformats-officedocument.drawingml.chart+xml';
const override = (part: string, type: string) => `<Override PartName="/${part}" ContentType="${type}"/>`;
const types = (...inside: string[]) => `<Types xmlns="${TYPES}"><Default Extension="xlsx" ContentType="${SHEET}"/>${inside.join('')}</Types>`;
const rels = (type: string, target: string) => `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/${type}" Target="${target}"/></Relationships>`;
const entry = (name: string, text: string | Buffer): Entry => ({ name, data: Buffer.from(text as string) });
const zip = (entries: Entry[]): Buffer => {
  const w = new ZipWriter(null);
  for (const e of entries) w.add(e.name, e.data);
  w.finish();
  return w.bytes();
};

const DATA = 'ppt/embeddings/Microsoft_Excel_Sheet1.xlsx';
const book = (o: { main?: string; formula?: string; more?: Entry[] } = {}): Buffer =>
  zip([
    entry('[Content_Types].xml', types(override('xl/workbook.xml', o.main ?? `${SHEET}.main+xml`), override('xl/worksheets/sheet1.xml', 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml'))),
    entry('xl/workbook.xml', `<workbook xmlns="${S}"/>`),
    entry('xl/worksheets/sheet1.xml', `<worksheet xmlns="${S}"><sheetData><row r="1"><c r="A1">${o.formula ? `<f>${o.formula}</f>` : ''}<v>1</v></c></row></sheetData></worksheet>`),
    ...(o.more ?? []),
  ]);
const slides = (data: Buffer, o: { chartType?: string; relation?: string; more?: Entry[] } = {}): string[] => {
  const entries = [
    entry('[Content_Types].xml', types(override('ppt/charts/chart1.xml', o.chartType ?? CHART))),
    entry('ppt/charts/chart1.xml', '<c/>'),
    entry('ppt/charts/_rels/chart1.xml.rels', rels(o.relation ?? 'package', '../embeddings/Microsoft_Excel_Sheet1.xlsx')),
    { name: DATA, data },
    ...(o.more ?? []),
  ];
  return findActiveContent(packageParts(entries, /\.rels$|^\[Content_Types\]\.xml$/), workbooksInside(entries));
};
const ALERT = [`Objet incorporé (${DATA}) : il peut contenir un programme ou un autre fichier.`];

describe('tableau de chiffres d’un graphique (D-1494)', () => {
  it('graphique ordinaire, ancien ou récent : aucune alerte', () => {
    expect(slides(book())).toEqual([]);
    expect(slides(book({ formula: 'SUM(A2:A9)' }), { chartType: 'application/vnd.ms-office.chartex+xml' })).toEqual([]);
  });
  it('classeur avec macros, formule qui lit ailleurs, autre objet dedans, chiffré ou abîmé : l’alerte reste', () => {
    expect(slides(book({ main: 'application/vnd.ms-excel.sheet.macroEnabled.main+xml' }))).toEqual(ALERT);
    expect(slides(book({ more: [entry('xl/vbaProject.bin', 'x')] }))).toEqual(ALERT);
    expect(slides(book({ formula: 'WEBSERVICE(&quot;https://exemple.invalid&quot;)' }))).toEqual(ALERT);
    expect(slides(book({ more: [entry('xl/embeddings/oleObject1.bin', 'x')] }))).toEqual(ALERT);
    expect(slides(Buffer.from('ni archive, ni classeur'))).toEqual(ALERT);
    expect(slides(zip([entry('word/document.xml', '<x/>')]))).toEqual(ALERT);
  });
  it('le même classeur posé sur une diapositive, ou désigné autrement que par un graphique : l’alerte reste', () => {
    expect(slides(book(), { more: [entry('ppt/slides/_rels/slide1.xml.rels', rels('package', '../embeddings/Microsoft_Excel_Sheet1.xlsx'))] })).toEqual(ALERT);
    expect(slides(book(), { chartType: 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml' })).toEqual(ALERT);
    expect(slides(book(), { relation: 'oleObject' })).toEqual(ALERT);
  });
  it('sans lecture du contenu, rien ne change', () => {
    const entries = [entry('[Content_Types].xml', types(override('ppt/charts/chart1.xml', CHART))), entry('ppt/charts/_rels/chart1.xml.rels', rels('package', '../embeddings/Microsoft_Excel_Sheet1.xlsx')), { name: DATA, data: book() }];
    expect(findActiveContent(packageParts(entries, /\.rels$|^\[Content_Types\]\.xml$/))).toEqual(ALERT);
  });
});
