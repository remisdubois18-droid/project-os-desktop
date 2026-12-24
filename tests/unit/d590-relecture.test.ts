/** D-590 — défauts trouvés à la relecture séparée : rien de ce que porte un fichier Word ne se perd ni ne se casse à la réécriture. */
import { describe, expect, it } from 'vitest';
import type { NativeBlock, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { draftEdit, draftForMerge, initialDraft, mergeDraft } from '../../src/core/documents/native-draft';
import { mergeNativeVersions, nativeMergeEdits } from '../../src/core/documents/native-merge';
import { applyNativeEdits, nativeApiBlocks, nativeDocumentXml, NativeParts, readNativeBody } from '../../src/core/documents/wordml';
import { W_NS } from '../../src/core/documents/wordml-build';
import { parseXml } from '../../src/core/documents/xml';

const W14 = 'xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml"';
type Files = Record<string, string>;
const lists = (levels: number, numbering = '7') => `<w:numbering xmlns:w="${W_NS}"><w:abstractNum w:abstractNumId="1">${Array.from({ length: levels }, (_, i) => `<w:lvl w:ilvl="${i}"><w:numFmt w:val="bullet"/></w:lvl>`).join('')}</w:abstractNum><w:num w:numId="${numbering}"><w:abstractNumId w:val="1"/></w:num></w:numbering>`;
const STYLES = `<w:styles xmlns:w="${W_NS}"><w:style w:type="paragraph" w:styleId="Puces"><w:name w:val="List Bullet"/><w:pPr><w:numPr><w:numId w:val="7"/></w:numPr></w:pPr></w:style></w:styles>`;
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const fileOf = (body: string, extra: Files = {}): Files => ({
  '[Content_Types].xml': '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
  'word/_rels/document.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/numbering" Target="numbering.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
  'word/numbering.xml': lists(3),
  'word/styles.xml': STYLES,
  ...extra,
  'word/document.xml': `<w:document xmlns:w="${W_NS}"><w:body>${body}<w:sectPr/></w:body></w:document>`,
});
const open = (files: Files) => {
  const doc = parseXml(files['word/document.xml']!);
  return { doc, body: readNativeBody(doc, new NativeParts((n) => files[n] ?? null)) };
};
const blocksOf = (files: Files): NativeBlock[] => nativeApiBlocks(open(files).body);
function save(files: Files, edits: NativeEditBlock[]): Files {
  const { doc, body } = open(files);
  const xml = nativeDocumentXml(doc, body, applyNativeEdits(body, edits));
  return { ...files, 'word/document.xml': xml, ...Object.fromEntries(body.parts.changes().map((c) => [c.name, c.text])) };
}
const bodyXml = (files: Files) => /<w:body>(.*)<w:sectPr\/>/s.exec(files['word/document.xml']!)![1]!;
const keep = (from: number): NativeEditBlock => ({ kind: 'keep', from });
const P = (t: string, pPr = '', rPr = '') => `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t>${t}</w:t></w:r></w:p>`;
const field = (type: string) => `<w:r><w:fldChar w:fldCharType="${type}"/></w:r>`;
const T = (t: string) => `<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="900"/></w:tblGrid><w:tr><w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>${t}</w:t></w:r></w:p></w:tc></w:tr></w:tbl>`;

describe('repères étalés sur plusieurs paragraphes', () => {
  const file = fileOf(`<w:p>${field('begin')}</w:p>${P('milieu')}<w:p>${field('end')}</w:p>${P('fin')}`);
  it('le début et la fin d’un sommaire le disent ; les croiser est refusé, déplacer un autre bloc reste permis', () => {
    expect(blocksOf(file).map((b) => (b.kind === 'locked' ? !!b.tied : null))).toEqual([true, null, true, null]);
    expect(() => save(file, [keep(2), keep(1), keep(0), keep(3)])).toThrow(/ont changé d’ordre/);
    expect(bodyXml(save(file, [keep(3), keep(0), keep(1), keep(2)]))).toContain('begin');
  });
  it('un signet ouvert et fermé dans deux paragraphes : même règle', () => {
    const marks = fileOf(`<w:p><w:bookmarkStart w:id="9" w:name="x"/><w:r><w:t>a</w:t></w:r></w:p><w:p><w:r><w:t>b</w:t></w:r><w:bookmarkEnd w:id="9"/></w:p>`);
    expect(() => save(marks, [keep(1), keep(0)])).toThrow(/ont changé d’ordre/);
  });
});

describe('signets posés entre les paragraphes', () => {
  const S = (id: number) => `<w:bookmarkStart w:id="${id}" w:name="s${id}"/>`;
  const E = (id: number) => `<w:bookmarkEnd w:id="${id}"/>`;
  const file = fileOf(`${S(1)}${P('Titre 1')}${P('a')}${P('b')}${E(1)}${S(2)}${P('Titre 2')}${P('c')}${E(2)}`);
  const marks = (files: Files) => (bodyXml(files).match(/<w:bookmark(?:Start|End) w:id="\d"|<w:t>[^<]*/g) ?? []).map((m) => m.replace(/<w:bookmark|<w:t>| w:id=|"/g, ''));
  it('supprimer un bloc laisse les signets de ses voisins', () => {
    expect(marks(save(file, [0, 1, 3, 4].map(keep)))).toEqual(['Start1', 'Titre 1', 'a', 'End1', 'Start2', 'Titre 2', 'c', 'End2']);
    expect(marks(save(file, [2, 3, 4].map(keep)))).toEqual(['Start1', 'b', 'End1', 'Start2', 'Titre 2', 'c', 'End2']);
    expect(marks(save(file, [0, 1, 2].map(keep)))).toEqual(['Start1', 'Titre 1', 'a', 'b', 'End1', 'Start2', 'End2']);
  });
  it('signet ouvert dans un paragraphe et fermé entre deux autres : tout déplacement reste possible', () => {
    const half = fileOf(`<w:p>${S(5)}<w:r><w:t>x</w:t></w:r></w:p>${P('y')}${E(5)}${P('z')}`);
    expect(blocksOf(half).some((b) => b.kind === 'locked' && b.tied)).toBe(false);
    expect(marks(save(half, [1, 0, 2].map(keep)))).toEqual(['y', 'Start5', 'x', 'End5', 'z']);
    const other = fileOf(`${P('w')}${S(6)}${P('y')}<w:p><w:r><w:t>x</w:t></w:r>${E(6)}</w:p>`);
    expect(marks(save(other, [2, 0, 1].map(keep)))).toEqual(['Start6', 'x', 'End6', 'w', 'y']);
  });
});

describe('listes du fichier', () => {
  const point = (depth: number): NativeEditBlock => ({ kind: 'text', text: 'Point', spans: [{ kind: 'text', text: 'Point' }], role: 'bullet', depth, from: 0 });
  it('liste portée par un style : le retrait s’écrit et se relit', () => {
    const out = save(fileOf(P('Point', '<w:pStyle w:val="Puces"/><w:jc w:val="left"/>')), [point(1)]);
    expect(bodyXml(out)).toContain('<w:pStyle w:val="Puces"/><w:numPr><w:ilvl w:val="1"/><w:numId w:val="7"/></w:numPr><w:jc');
    expect(blocksOf(out)[0]).toMatchObject({ kind: 'text', role: 'bullet', depth: 1 });
  });
  it('le retrait écrit sur le paragraphe ne cache pas le nouveau niveau', () => {
    const file = fileOf(P('Point', '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="7"/></w:numPr><w:ind w:left="720"/>'));
    expect(bodyXml(save(file, [point(1)]))).not.toContain('w:ind');
  });
  it('niveau absent de la liste : le paragraphe passe dans une liste de Project OS et reste modifiable', () => {
    const file = fileOf(P('Point', '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="7"/></w:numPr>'), { 'word/numbering.xml': lists(1) });
    expect(blocksOf(save(file, [point(1)]))[0]).toMatchObject({ kind: 'text', role: 'bullet', depth: 1 });
  });
});

describe('case à cocher d’un formulaire', () => {
  const box = (more = '') => fileOf(`<w:p><w:sdt><w:sdtPr><w:alias w:val="Accord"/><w:tag w:val="accord"/><w:id w:val="42"/>${more}<w14:checkbox ${W14}><w14:checked w14:val="0"/><w14:checkedState w14:val="00FE" w14:font="Wingdings"/><w14:uncheckedState w14:val="2610" w14:font="MS Gothic"/></w14:checkbox></w:sdtPr><w:sdtContent><w:r><w:rPr><w:rFonts w:ascii="MS Gothic" w:hAnsi="MS Gothic"/></w:rPr><w:t>☐</w:t></w:r></w:sdtContent></w:sdt><w:r><w:t xml:space="preserve"> Accord donné</w:t></w:r></w:p>`);
  it('cochée, elle garde son nom, son repère et son signe', () => {
    const xml = bodyXml(save(box(), [{ kind: 'text', text: 'Accord donné', spans: [{ kind: 'text', text: 'Accord donné' }], role: 'done', from: 0 }]));
    for (const part of ['<w:alias w:val="Accord"/>', '<w:tag w:val="accord"/>', '<w:id w:val="42"/>', '<w14:checked w14:val="1"/>', 'w:ascii="Wingdings"', '<w:t>þ</w:t>']) expect(xml).toContain(part);
  });
  const tick = (files: Files) => bodyXml(save(files, [{ kind: 'text', text: 'Accord donné', spans: [{ kind: 'text', text: 'Accord donné' }], role: 'done', from: 0 }]));
  const variant = (from: string, to: string): Files => ({ ...box(), 'word/document.xml': box()['word/document.xml']!.replace(from, to) });
  it('signe d’une police de symboles, police absente, ou état jamais écrit : la case reste celle du fichier', () => {
    expect(tick(variant('<w:rPr><w:rFonts w:ascii="MS Gothic" w:hAnsi="MS Gothic"/></w:rPr><w:t>☐</w:t>', '<w:sym w:font="Wingdings" w:char="F0A8"/>'))).toContain('<w:sym w:font="Wingdings" w:char="F0FE"/>');
    expect(tick(variant('<w:rPr><w:rFonts w:ascii="MS Gothic" w:hAnsi="MS Gothic"/></w:rPr>', ''))).toMatch(/<w:r><w:rPr><w:rFonts w:ascii="Wingdings"[^>]*\/><\/w:rPr><w:t>þ/);
    const never = tick(variant('<w14:checked w14:val="0"/>', ''));
    expect(never).toContain('<w14:checked w14:val="1"/><w14:checkedState');
    expect(never).toContain('<w:tag w:val="accord"/>');
  });
  it('reliée à une donnée du fichier, ou protégée : verrouillée', () => {
    expect(blocksOf(box('<w:dataBinding w:xpath="/a" w:storeItemID="{1}"/>'))[0]!.kind).toBe('locked');
    expect(blocksOf(box('<w:lock w:val="sdtContentLocked"/>'))[0]!.kind).toBe('locked');
  });
});

describe('tableaux', () => {
  it('deux tableaux ne se touchent jamais, sauf si le fichier était déjà ainsi', () => {
    const file = fileOf(`${T('A')}<w:p/>${T('B')}<w:p/>`);
    expect(bodyXml(save(file, [keep(0), keep(2), keep(3)]))).toMatch(/<\/w:tbl><w:p><\/w:p><w:tbl>/);
    expect(bodyXml(save(file, [keep(0), keep(1), keep(2)]))).toMatch(/<\/w:tbl><w:p><\/w:p>$/);
    const joined = fileOf(`${T('A')}${T('B')}<w:p/>`);
    expect(bodyXml(save(joined, [0, 1, 2].map(keep)))).toBe(bodyXml(joined));
  });
  it('une ligne ajoutée ne répète pas les signets de celle dont elle prend la forme', () => {
    const file = fileOf(`<w:tbl><w:tblPr/><w:tblGrid><w:gridCol w:w="900"/></w:tblGrid><w:tr><w:tc>${P('Titre', '', '<w:b/>')}</w:tc></w:tr><w:tr><w:tc><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:bookmarkStart w:id="3" w:name="ici"/><w:r><w:t>un</w:t></w:r><w:bookmarkEnd w:id="3"/></w:p></w:tc></w:tr></w:tbl><w:p/>`);
    const xml = bodyXml(save(file, [{ kind: 'table', columns: ['Titre'], rows: [{ cells: ['un'], from: 0 }, { cells: ['deux'] }], from: 0 }, keep(1)]));
    expect(xml.match(/w:name="ici"/g)).toHaveLength(1);
    expect(xml.match(/w:val="center"/g)).toHaveLength(2);
  });
});

describe('mise en forme', () => {
  it('« Note : » en gras puis du texte reste un paragraphe', () => {
    const out = save(fileOf('<w:p/>'), [{ kind: 'text', text: 'Note : relire', spans: [{ kind: 'strong', text: 'Note : ' }, { kind: 'text', text: 'relire' }] }]);
    expect(blocksOf(out)[0]).toMatchObject({ kind: 'text', text: 'Note : relire' });
  });
  it('un lien nouveau garde la police et la taille ; un paragraphe vidé les garde aussi, sans la couleur du texte parti', () => {
    const file = fileOf(P('Voir', '', '<w:rFonts w:ascii="Arial"/><w:color w:val="FF0000"/><w:sz w:val="40"/>'));
    expect(bodyXml(save(file, [{ kind: 'text', text: 'Voir', spans: [{ kind: 'link', text: 'Voir', href: 'https://example.org/' }], from: 0 }]))).toContain('<w:rFonts w:ascii="Arial"/><w:color w:val="0563C1"/><w:sz w:val="40"/>');
    const empty = save(file, [{ kind: 'text', text: '', spans: [], from: 0 }]);
    expect(bodyXml(save(empty, [{ kind: 'text', text: 'Neuf', spans: [{ kind: 'text', text: 'Neuf' }], from: 0 }]))).toMatch(/<w:r><w:rPr><w:rFonts w:ascii="Arial"\/><w:sz w:val="40"\/><\/w:rPr><w:t[^>]*>Neuf/);
  });
});

describe('fusion d’un brouillon où un bloc a été déplacé', () => {
  it('le paragraphe centré et le tableau déplacés gardent leur forme', () => {
    const file = fileOf(`${P('Centré', '<w:jc w:val="center"/>')}${T('A').replace('<w:tblPr/>', '<w:tblPr><w:tblStyle w:val="Grille"/></w:tblPr>')}${P('Autre')}${P('Autre 2')}${P('Autre 3')}${P('Fin')}`);
    const base = blocksOf(file);
    const theirs = save(file, [keep(0), keep(1), keep(2), keep(3), keep(4), { kind: 'text', text: 'Fin revue', from: 5 }]);
    const [a, b, ...others] = initialDraft({ blocks: base });
    const mine = mergeDraft([...others, a!, b!]);
    const merge = mergeNativeVersions(base, draftForMerge(mine), blocksOf(theirs));
    const result = nativeMergeEdits(merge, {}, (i, at) => draftEdit(mine[i]!, at));
    expect('edits' in result).toBe(true);
    const xml = bodyXml(save(theirs, (result as { edits: NativeEditBlock[] }).edits));
    expect(xml).toMatch(/Autre.*Fin revue.*<w:jc w:val="center"\/>.*Centré.*<w:tblStyle w:val="Grille"\/>/s);
  });
  it('un bloc déplacé que l’autre version a gardé ne disparaît pas quand on choisit l’ajout arrivé', () => {
    const file = fileOf(['A', 'B', 'C', 'D'].map((t) => P(t)).join(''));
    const base = blocksOf(file);
    const theirs = save(file, [...[0, 1, 2, 3].map(keep), { kind: 'text', text: 'N' }]);
    const [a, ...rest] = initialDraft({ blocks: base });
    const mine = mergeDraft([...rest, a!]);
    const merge = mergeNativeVersions(base, draftForMerge(mine), blocksOf(theirs));
    const choices = Object.fromEntries(merge.conflicts.map((id) => [id, 'theirs' as const]));
    const result = nativeMergeEdits(merge, choices, (i, at) => draftEdit(mine[i]!, at)) as { edits: NativeEditBlock[] };
    expect(bodyXml(save(theirs, result.edits)).match(/<w:t[^>]*>([^<]*)/g)!.map((t) => t.at(-1))).toEqual(['B', 'C', 'D', 'A', 'N']);
  });
});
