/** Excel : une case vide d'une liste garde son cadre. Word : la description d'une image se lit telle qu'elle a été écrite (D-1279). */
import { describe, expect, it } from 'vitest';
import type { NativeEditBlock } from '../../src/core/contracts/api/documents';
import type { RenderCell } from '../../src/core/documents/wordml';
import { applyNativeEdits, nativeApiBlocks, nativeDocumentXml, NativeParts, readNativeBody } from '../../src/core/documents/wordml';
import { W_NS } from '../../src/core/documents/wordml-build';
import { parseXml } from '../../src/core/documents/xml';
import { renderXlsxTemplate } from '../../src/core/spreadsheets/xlsx-template';

describe('liste d’un classeur encadrée', () => {
  const WORKBOOK = '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheets><sheet name="Suivi" sheetId="1"/></sheets></workbook>';
  const cell = (ref: string, text: string, style: number) => `<c r="${ref}" s="${style}" t="inlineStr"><is><t>${text}</t></is></c>`;
  /** Titres, puis la ligne de liste : trois données encadrées, une case fixe vide et une case vide au bout, encadrées aussi. */
  const sheet = `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:E2"/><sheetData><row r="1">${cell('A1', 'Titre', 1)}</row><row r="2">${cell('A2', '{{l.titre}}', 4)}${cell('B2', '{{l.fin}}', 5)}<c r="C2" s="6"/>${cell('D2', '{{l.qui}}', 7)}<c r="E2" s="8"/></row></sheetData></worksheet>`;
  const blank = (label: string): RenderCell => ({ text: null, label, empty: 'blank' });
  const row = (key: string, cells: Record<string, string>) => ({ key, cells: Object.fromEntries(['titre', 'fin', 'qui'].map((c) => [c, cells[c] === undefined ? blank(c) : { text: cells[c]!, label: c }])) });
  const produce = (rows: ReturnType<typeof row>[]) =>
    renderXlsxTemplate([{ name: 'Suivi', path: 's1', xml: sheet }], { strings: [], dates: new Set(), date1904: false }, WORKBOOK, { scalars: {}, lists: { l: { label: 'Actions', rows } } }).sheets.get('s1')!;
  const looks = (xml: string, line: number) => [...xml.matchAll(new RegExp(`<c r="([A-Z]+)${line}"(?: s="(\\d+)")?`, 'g'))].map((m) => `${m[1]}${m[2]}`);

  it('chaque ligne a les mêmes cases que la première, remplies ou non', () => {
    const xml = produce([row('A-1', { titre: 'Une' }), row('A-2', { titre: 'Deux', qui: 'Ana' }), row('A-3', {}), row('A-4', { fin: '04/01/2027' })]);
    for (const line of [2, 3, 4, 5]) expect(looks(xml, line)).toEqual(['A4', 'B5', 'C6', 'D7', 'E8']);
    expect(xml).toContain('<c r="B3" s="5"/>');
    expect(xml).toContain('<dimension ref="A1:E5"/>');
  });
});

describe('description d’une image', () => {
  const RELS = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId7" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/></Relationships>';
  const body = (descr: string) =>
    `<w:p><w:r><w:drawing><wp:inline><wp:extent cx="3600000" cy="1800000"/><wp:docPr id="3" name="Image 3" descr="${descr}"/><a:graphic><a:graphicData><pic:pic><pic:blipFill><a:blip r:embed="rId7"/><a:stretch/></pic:blipFill><pic:spPr><a:xfrm><a:ext cx="3600000" cy="1800000"/></a:xfrm><a:prstGeom prst="rect"/></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  const open = (inside: string) => {
    const doc = parseXml(`<w:document xmlns:w="${W_NS}"><w:body>${inside}<w:sectPr/></w:body></w:document>`);
    const files: Record<string, string> = { 'word/_rels/document.xml.rels': RELS };
    return { doc, read: readNativeBody(doc, new NativeParts((n) => files[n] ?? null, (n) => (n === 'word/media/image1.png' ? { id: 'plan', mime: 'image/png' } : null))) };
  };
  const altOf = (inside: string) => nativeApiBlocks(open(inside).read)[0];

  it('lue une seule fois : un signe écrit en toutes lettres le reste', () => {
    expect(altOf(body('Le signe &amp;lt; et R&amp;D'))).toMatchObject({ kind: 'image', alt: 'Le signe &lt; et R&D' });
  });

  it('écrite puis relue autant de fois que l’on veut, elle ne change pas', () => {
    let inside = body('Plan');
    const alt = 'Écrire &amp; ou &lt; dans "une page" <b>';
    for (let k = 0; k < 3; k++) {
      const { doc, read } = open(inside);
      const edit: NativeEditBlock = { kind: 'image', picture: 'plan', alt, width: 100, height: 50, from: 0 };
      inside = /<w:body>(.*)<w:sectPr\/>/s.exec(nativeDocumentXml(doc, read, applyNativeEdits(read, [edit])))![1]!;
      expect(altOf(inside)).toMatchObject({ kind: 'image', alt });
    }
  });
});
