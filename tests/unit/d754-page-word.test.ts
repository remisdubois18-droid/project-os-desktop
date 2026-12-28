/** D-754 — page, image contournée par le texte, taille du texte, aspect des tableaux et en-têtes à plusieurs lignes : écrits, relus, inchangés s'ils ne changent pas. */
import { describe, expect, it } from 'vitest';
import type { NativeBlock, NativeEditBlock } from '../../src/core/contracts/api/documents';
import type { NativeTableLook } from '../../src/core/contracts/api/documents-native';
import { RUNNING_PAGE, RUNNING_PAGES, templatePageSchema, templateRunningSchema } from '../../src/core/contracts/api/documents-template-editor';
import { contentOf, draftEdit, initialDraft } from '../../src/core/documents/native-draft';
import { applyNativeEdits, nativeApiBlocks, nativeDocumentXml, NativeParts, readNativeBody } from '../../src/core/documents/wordml';
import { MAIN_PART_NAME, minimalPackageParts, W_NS } from '../../src/core/documents/wordml-build';
import { drawingXml } from '../../src/core/documents/wordml-image';
import { editPage, readPage } from '../../src/core/documents/wordml-page';
import { blankPageParts } from '../../src/core/documents/page-docx';
import { editRunning, readRunning } from '../../src/core/documents/wordml-running';
import { darkFill } from '../../src/core/documents/wordml-table';
import { parseXml, serializeXml } from '../../src/core/documents/xml';

const SECT = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>';
const xmlOf = (body: string) => `<w:document xmlns:w="${W_NS}"><w:body>${body}${SECT}</w:body></w:document>`;
const picture = () => ({ id: 'logo' });
const partsOf = () => new NativeParts((name) => (name.endsWith('.rels') ? '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/></Relationships>' : null), picture as never);
const open = (body: string) => {
  const doc = parseXml(xmlOf(body));
  return { doc, body: readNativeBody(doc, partsOf()) };
};
/** Écrit ces blocs dans le corps donné, et le relit. */
function round(body: string, edits: NativeEditBlock[]): { xml: string; blocks: NativeBlock[] } {
  const o = open(body);
  const xml = nativeDocumentXml(o.doc, o.body, applyNativeEdits(o.body, edits));
  const inner = xml.slice(xml.indexOf('<w:body>') + 8, xml.lastIndexOf('<w:sectPr>'));
  return { xml: inner, blocks: nativeApiBlocks(open(inner).body) };
}
const TABLE: NativeEditBlock = { kind: 'table', columns: ['Action', 'Pour qui'], rows: [{ cells: ['{{actions.titre}}', '{{actions.responsable}}'] }] };
const tableOf = (blocks: NativeBlock[]) => blocks.find((b) => b.kind === 'table') as Extract<NativeBlock, { kind: 'table' }>;

describe('D-754 — tableau', () => {
  const looks: NativeTableLook[] = [{ fill: '1F3A8A' }, { fill: 'EEF2FF', lines: 'rows' }, { lines: 'none', plain: true, widths: [30, 70] }, { widths: [25, 75] }, {}];
  it('un tableau nouveau garde son aspect à la relecture, et ne se dit pas mis en forme ailleurs', () => {
    for (const look of looks) {
      const t = tableOf(round('', [{ ...TABLE, look } as NativeEditBlock]).blocks);
      expect(t.look ?? {}).toEqual(look);
      expect(t.styled).toBeUndefined();
    }
  });
  it('passer d’un aspect à un autre, puis revenir à l’aspect ordinaire', () => {
    let body = round('', [TABLE]).xml;
    const ordinary = body;
    for (const look of looks) {
      const [t] = nativeApiBlocks(open(body).body);
      const edit = draftEdit({ ...initialDraft({ blocks: [t!] })[0]!, block: { ...t, look } as NativeBlock, dirty: true });
      const done = round(body, [edit, { kind: 'keep', from: 1 }]);
      expect(tableOf(done.blocks).look ?? {}).toEqual(look);
      expect(tableOf(done.blocks).rows[0]!.cells).toEqual(['{{actions.titre}}', '{{actions.responsable}}']);
      body = done.xml;
    }
    // Le texte blanc et le fond ne restent pas derrière.
    expect(body).not.toMatch(/FFFFFF|1F3A8A|nil/);
    expect(tableOf(nativeApiBlocks(open(ordinary).body))).toEqual(tableOf(nativeApiBlocks(open(body).body)));
  });
  it('sans aspect demandé, un tableau garde le sien ; un fond sombre met l’en-tête en blanc', () => {
    const dark = round('', [{ ...TABLE, look: { fill: '1F3A8A', lines: 'rows' } } as NativeEditBlock]).xml;
    expect(dark).toContain('<w:b/><w:color w:val="FFFFFF"/>');
    const kept = round(dark, [{ ...TABLE, from: 0, rows: [{ cells: ['x', 'y'], from: 0 }, { cells: ['a', 'b'] }] } as NativeEditBlock]);
    expect(tableOf(kept.blocks).look).toEqual({ fill: '1F3A8A', lines: 'rows' });
    expect([darkFill('1F3A8A'), darkFill('EEF2FF'), darkFill('000000'), darkFill('FFFFFF')]).toEqual([true, false, true, false]);
  });
  it('une ligne ajoutée sous un en-tête seul ne prend ni son fond ni son texte blanc', () => {
    const head = round('', [{ kind: 'table', columns: ['A', 'B'], rows: [], look: { fill: '1F3A8A' } }]).xml;
    const { xml } = round(head, [{ kind: 'table', columns: ['A', 'B'], from: 0, rows: [{ cells: ['x', 'y'] }] }]);
    expect(xml.slice(xml.indexOf('</w:tr>'))).not.toMatch(/1F3A8A|FFFFFF/);
  });
  it('une colonne ajoutée avec ses parts', () => {
    const start = round('', [{ ...TABLE, look: { widths: [30, 70] } } as NativeEditBlock]).xml;
    const { blocks } = round(start, [{ kind: 'table', from: 0, columns: ['A', 'B', 'C'], columnsFrom: [0, null, 1], rows: [{ cells: ['x', 'y', 'z'], from: 0 }], look: { widths: [20, 20, 60] } }]);
    expect(tableOf(blocks).look).toEqual({ widths: [20, 20, 60] });
  });
});

describe('D-754 — taille du texte', () => {
  it('plusieurs tailles dans un paragraphe se montrent, se changent et se relisent', () => {
    const spans = [{ kind: 'strong' as const, text: 'Grand ', size: 20 }, { kind: 'text' as const, text: 'petit', size: 8.5, color: '1F3A8A' }, { kind: 'text' as const, text: ' ordinaire' }];
    const { blocks, xml } = round('', [{ kind: 'text', text: 'Grand petit ordinaire', spans }]);
    expect(blocks[0]).toMatchObject({ kind: 'text', spans });
    expect(blocks[0]).not.toHaveProperty('styled');
    expect(xml).toContain('<w:sz w:val="17"/><w:szCs w:val="17"/>');
  });
  it('le texte ajouté dans un paragraphe d’une seule taille la prend', () => {
    const start = '<w:p><w:r><w:rPr><w:sz w:val="40"/></w:rPr><w:t>Grand</w:t></w:r></w:p>';
    const { blocks } = round(start, [{ kind: 'text', text: 'Grand mot', from: 0, spans: [{ kind: 'text', text: 'Grand', size: 20 }, { kind: 'text', text: ' mot' }] }]);
    expect(blocks[0]).toMatchObject({ spans: [{ kind: 'text', text: 'Grand mot', size: 20 }] });
  });
  it('un texte remis à la taille ordinaire le reste, seul ou à côté d’un texte qui garde la sienne', () => {
    const start = '<w:p><w:r><w:rPr><w:sz w:val="40"/></w:rPr><w:t>Grand mot</w:t></w:r></w:p>';
    expect(round(start, [{ kind: 'text', text: 'Grand mot', from: 0, spans: [{ kind: 'text', text: 'Grand mot' }] }]).blocks[0]).toMatchObject({ spans: [{ kind: 'text', text: 'Grand mot' }] });
    expect(round(start, [{ kind: 'text', text: 'Grand mot', from: 0, spans: [{ kind: 'text', text: 'Grand mot' }] }]).xml).not.toContain('w:sz');
    expect(round(start, [{ kind: 'text', text: 'Grand mot', from: 0, spans: [{ kind: 'text', text: 'Grand', size: 20 }, { kind: 'text', text: ' mot' }] }]).blocks[0]).toMatchObject({ spans: [{ kind: 'text', text: 'Grand', size: 20 }, { kind: 'text', text: ' mot' }] });
  });
  it('le code garde sa taille sans la dire', () => {
    const { blocks } = round('', [{ kind: 'text', text: 'a = 1', role: 'code' }]);
    expect(blocks[0]).toMatchObject({ role: 'code', spans: [{ kind: 'text', text: 'a = 1' }] });
    expect(blocks[0]).not.toHaveProperty('styled');
  });
});

describe('D-754 — image à côté du texte', () => {
  const at = (wrap?: 'left' | 'right') => `<w:p><w:r>${drawingXml({ width: 40, height: 20, alt: 'Plan', ...(wrap ? { wrap } : {}) }, 'rId1', 1)}</w:r></w:p>`;
  it('de la ligne au bord de la page et retour, sans perdre la taille ni la description', () => {
    let body = at();
    expect(nativeApiBlocks(open(body).body)[0]).toEqual({ kind: 'image', picture: 'logo', alt: 'Plan', width: 40, height: 20 });
    for (const wrap of ['right', 'left', undefined] as const) {
      const done = round(body, [{ kind: 'image', picture: 'logo', alt: 'Plan', width: 50, height: 25, from: 0, ...(wrap ? { wrap } : {}) }]);
      expect(done.blocks[0]).toEqual({ kind: 'image', picture: 'logo', alt: 'Plan', width: 50, height: 25, ...(wrap ? { wrap } : {}) });
      body = done.xml;
    }
    expect(body).not.toContain('anchor');
  });
  it('une image posée autrement sur la page reste un passage verrouillé', () => {
    expect(nativeApiBlocks(open(at('left')).body)[0]).toMatchObject({ kind: 'image', wrap: 'left' });
    expect(nativeApiBlocks(open(at('left').replace('behindDoc="0"', 'behindDoc="1"')).body)[0]).toMatchObject({ kind: 'locked' });
    expect(nativeApiBlocks(open(at('left').replace('<wp:posOffset>0<', '<wp:posOffset>90000<')).body)[0]).toMatchObject({ kind: 'locked' });
  });
  it('la place de l’image compte comme un changement', () => {
    const image = nativeApiBlocks(open(at()).body)[0]!;
    expect(contentOf({ ...image, wrap: 'left' } as NativeBlock)).not.toBe(contentOf(image));
  });
});

describe('D-754 — page', () => {
  const A4 = { width: 210, height: 297, margins: { top: 25, right: 25, bottom: 25, left: 25 } };
  it('une page relue puis réécrite ne change pas le fichier', () => {
    const doc = parseXml(xmlOf('<w:p/>'));
    const before = serializeXml(doc);
    expect(readPage(doc)).toEqual(A4);
    editPage(doc, A4);
    expect(serializeXml(doc)).toBe(before);
  });
  it('paysage : sens, marges, et le tableau pleine largeur suit', () => {
    const doc = parseXml(xmlOf(round('', [TABLE]).xml));
    const wide = { width: 297, height: 210, margins: { top: 15, right: 20, bottom: 15, left: 20 } };
    editPage(doc, wide);
    expect(readPage(doc)).toEqual(wide);
    const xml = serializeXml(doc);
    expect(xml).toContain('w:orient="landscape"');
    expect(Number(/<w:tblW w:w="(\d+)"/.exec(xml)![1])).toBeGreaterThan(14_000);
    editPage(doc, A4);
    expect(serializeXml(doc)).not.toContain('orient');
  });
  it('un tableau aux cellules fusionnées suit la page : chaque cellule prend les colonnes qu’elle couvre', () => {
    const cell = (w: number, more = '', type = 'dxa') => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="${type}"/>${more}</w:tcPr><w:p/></w:tc>`;
    const table = `<w:tbl><w:tblPr><w:tblW w:w="9072" w:type="dxa"/></w:tblPr><w:tblGrid>${'<w:gridCol w:w="3024"/>'.repeat(3)}</w:tblGrid><w:tr>${cell(6048, '<w:gridSpan w:val="2"/>')}${cell(3024)}</w:tr><w:tr><w:trPr><w:gridBefore w:val="1"/></w:trPr>${cell(3024)}${cell(1666, '', 'pct')}</w:tr></w:tbl>`;
    const doc = parseXml(xmlOf(table));
    editPage(doc, { ...A4, width: 297, height: 210 });
    const xml = serializeXml(doc);
    const column = Number(/<w:gridCol w:w="(\d+)"/.exec(xml)![1]);
    expect(column).toBeGreaterThan(4000);
    expect([...xml.matchAll(/<w:tcW w:w="(\d+)" w:type="(\w+)"/g)].map((m) => [Number(m[1]), m[2]])).toEqual([[2 * column, 'dxa'], [column, 'dxa'], [column, 'dxa'], [1666, 'pct']]);
  });
  it('un texte en colonnes ou des marges peu courantes se règlent dans Word', () => {
    const withSect = (from: string, to: string) => readPage(parseXml(xmlOf('<w:p/>').replace(from, to)));
    expect(withSect('</w:sectPr>', '<w:cols w:num="2"/></w:sectPr>')).toBeNull();
    expect(withSect('</w:sectPr>', '<w:cols w:space="708"/></w:sectPr>')).toEqual(A4);
    expect(withSect('w:left="1417"', 'w:left="7000"')).toBeNull();
    expect(withSect('w:left="1417"', 'w:left="-200"')).toBeNull();
  });
  it('plusieurs parties : la page se règle dans Word ; des marges qui mangent la page sont refusées', () => {
    const doc = parseXml(xmlOf(`<w:p><w:pPr>${SECT}</w:pPr></w:p>`));
    expect(readPage(doc)).toBeNull();
    expect(() => editPage(doc, A4)).toThrow(/plusieurs parties/);
    expect(templatePageSchema.safeParse({ ...A4, margins: { ...A4.margins, left: 100, right: 100 } }).success).toBe(false);
  });
});

describe('D-754 — en-tête à plusieurs lignes', () => {
  const files = () => new Map(minimalPackageParts(xmlOf('<w:p/>')).map((p) => [p.name, p.text]));
  const write = (zone: { left: string; center: string; right: string }) => {
    const parts = files();
    const read = (name: string) => parts.get(name) ?? null;
    for (const [name, text] of editRunning(read, [...parts.keys()], { header: zone, skipFirst: false }, () => null)) if (text === null) parts.delete(name); else parts.set(name, text);
    expect(parts.has(MAIN_PART_NAME)).toBe(true);
    return readRunning(read, () => null).header;
  };
  it('chaque ligne garde ses trois places', () => {
    for (const zone of [{ left: 'Direction', center: '', right: '{{projet_nom}}' }, { left: 'Direction\nService', center: 'Note', right: 'a\nb\nc' }, { left: '', center: '\nbas', right: '' }]) expect(write(zone)).toEqual(zone);
  });
  it('numéro de page : la forme que Word garde, et celle des fichiers déjà faits se relit', () => {
    const zone = { left: '', center: '', right: `Page ${RUNNING_PAGE} sur ${RUNNING_PAGES}` };
    const parts = files();
    const read = (name: string) => parts.get(name) ?? null;
    for (const [name, text] of editRunning(read, [...parts.keys()], { footer: zone, skipFirst: false }, () => null)) if (text !== null) parts.set(name, text);
    const [name, xml] = [...parts].find(([n]) => /footer\d+\.xml$/.test(n))!;
    expect(xml).toContain('w:instr=" PAGE \\* MERGEFORMAT "');
    expect(readRunning(read, () => null).footer).toEqual(zone);
    parts.set(name, xml.replaceAll(' \\* MERGEFORMAT', ''));
    expect(readRunning(read, () => null).footer).toEqual(zone);
  });
  it('un document neuf s’ouvre dans Word sans « Mode de compatibilité »', () => {
    for (const parts of [files(), new Map(blankPageParts().map((p) => [p.name, p.text]))]) {
      expect(parts.get('word/settings.xml')).toMatch(/w:name="compatibilityMode"[^>]* w:val="15"/);
      expect(parts.get('[Content_Types].xml')).toContain('PartName="/word/settings.xml"');
      expect(parts.get('word/_rels/document.xml.rels')!.match(/<Relationship /g)).toHaveLength(parts.has('word/styles.xml') ? 2 : 1);
    }
  });
  it('six lignes au plus', () => {
    expect(templateRunningSchema.safeParse({ header: { left: 'a\nb\nc\nd\ne\nf', center: '', right: '' }, skipFirst: false }).success).toBe(true);
    expect(templateRunningSchema.safeParse({ header: { left: 'a\nb\nc\nd\ne\nf\ng', center: '', right: '' }, skipFirst: false }).success).toBe(false);
  });
});
