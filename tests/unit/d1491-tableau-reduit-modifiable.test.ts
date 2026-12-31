/** D-1491 : un tableau dont le texte a été réduit pour tenir dans la page (D-1422) reste modifiable dans l'éditeur, et garde sa taille. */
import { describe, expect, it } from 'vitest';
import type { NativeBlock, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { nativePdfObstacle } from '../../src/core/documents/print-html';
import { applyNativeEdits, nativeApiBlocks, nativeDocumentXml, NativeParts, readNativeBody, Renderer, type RenderModel } from '../../src/core/documents/wordml';
import { attr, parseXml, rootElement, serializeXml, walk } from '../../src/core/documents/xml';

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const HEADS = ['Référence', 'Titre', 'Statut', 'Priorité', 'Responsable', 'Début', 'Échéance', 'Commentaire'];
const VALUES = ['ACT-12', 'Préparer le dossier de consultation et le relire', 'En cours', 'Haute', 'Alex Martin', '12/01/2027', '28/02/2027', ''];
const cell = (text: string, w: number, rPr = '') => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr><w:p><w:r>${rPr}<w:t xml:space="preserve">${text}</w:t></w:r></w:p></w:tc>`;
const model = {
  scalars: {},
  lists: { a: { label: 'Actions', rows: [1, 2].map((n) => ({ key: `A-${n}`, cells: Object.fromEntries(VALUES.map((text, i) => [`c${i}`, { text, label: HEADS[i]! }])) })) } },
} as unknown as RenderModel;
/** Document produit depuis un modèle à `count` colonnes égales, relu du fichier écrit. */
function produced(count: number): string {
  const w = Math.floor(9072 / count);
  const heads = HEADS.slice(0, count);
  const doc = parseXml(
    `<w:document ${W}><w:body><w:tbl><w:tblPr/><w:tblGrid>${heads.map(() => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid><w:tr>${heads.map((h) => cell(h, w, '<w:rPr><w:b/></w:rPr>')).join('')}</w:tr><w:tr>${heads.map((_, i) => cell(`{{a.c${i}}}`, w)).join('')}</w:tr></w:tbl><w:p/></w:body></w:document>`,
  );
  new Renderer(model, undefined, undefined).renderPart(doc);
  return serializeXml(doc);
}
const open = (xml: string) => {
  const doc = parseXml(xml);
  return { doc, body: readNativeBody(doc, new NativeParts()) };
};
const blocksOf = (xml: string): NativeBlock[] => nativeApiBlocks(open(xml).body);
const save = (xml: string, edits: NativeEditBlock[]): string => {
  const o = open(xml);
  return nativeDocumentXml(o.doc, o.body, applyNativeEdits(o.body, edits));
};
/** Tailles des morceaux de texte : `''` pour un morceau sans taille. */
const sizes = (xml: string): string[] => {
  const found: string[] = [];
  walk(rootElement(parseXml(xml)), (e) => {
    if (e.name !== 'w:r') return;
    const own: string[] = [];
    walk(e, (x) => {
      if (x.name === 'w:sz' || x.name === 'w:szCs') own.push(`${x.name}=${attr(x, 'w:val')}`);
    });
    found.push(own.join(' '));
  });
  return [...new Set(found)];
};
type Table = Extract<NativeBlock, { kind: 'table' }>;

describe('tableau au texte réduit (D-1491)', () => {
  it('de cinq à huit colonnes, la liste d’un document produit se lit comme un tableau et s’imprime', () => {
    for (const count of [5, 6, 7, 8]) {
      const blocks = blocksOf(produced(count));
      expect(blocks[0], `${count} colonnes`).toMatchObject({ kind: 'table', columns: HEADS.slice(0, count) });
      expect((blocks[0] as Table).styled).toBeUndefined();
      expect((blocks[0] as Table).rows[0]!.cells).toEqual(VALUES.slice(0, count));
      expect((blocks[0] as Table).rows[0]!.links[1]).toHaveLength(1);
      expect(nativePdfObstacle(blocks, false)).toBeNull();
    }
    // L'essai porte bien sur un texte réduit.
    expect(sizes(produced(8))).toEqual([expect.stringMatching(/^w:sz=1[5-8] w:szCs=1[5-8]$/)]);
  });
  it('une case changée, une ligne et une colonne ajoutées : tout le tableau garde la même taille', () => {
    const xml = produced(8);
    const [size] = sizes(xml);
    const t = blocksOf(xml)[0] as Table;
    const rows = t.rows.map((r, from) => ({ from, cells: [...r.cells] }));
    rows[0]!.cells[7] = 'À relire & valider';
    const changed = save(xml, [{ kind: 'table', from: 0, columns: t.columns, rows: [...rows, { cells: t.columns.map((_, i) => `n${i}`) }] } as NativeEditBlock, { kind: 'keep', from: 1 }]);
    expect(sizes(changed)).toEqual([size]);
    const again = blocksOf(changed)[0] as Table;
    expect(again.rows.map((r) => r.cells[7])).toEqual(['À relire & valider', '', 'n7']);
    expect(again.rows[0]!.links[1]).toEqual(t.rows[0]!.links[1]);
    const wider = save(changed, [
      { kind: 'table', from: 0, columns: [...again.columns, 'Suite'], columnsFrom: [0, 1, 2, 3, 4, 5, 6, 7, null], rows: again.rows.map((r, from) => ({ from, cells: [...r.cells, 'x'] })), look: { fill: '1F3A8A' } } as NativeEditBlock,
      { kind: 'keep', from: 1 },
    ]);
    expect(sizes(wider)).toEqual([size]);
    expect(blocksOf(wider)[0]).toMatchObject({ kind: 'table', columns: [...HEADS, 'Suite'], look: { fill: '1F3A8A' } });
  });
  it('un tableau gardé tel quel ne change pas d’un signe', () => {
    const xml = produced(8);
    const body = (x: string) => x.slice(x.indexOf('<w:tbl>'), x.lastIndexOf('</w:tbl>'));
    expect(body(save(xml, [{ kind: 'keep', from: 0 }, { kind: 'keep', from: 1 }]))).toBe(body(xml));
  });
  it('deux tailles différentes dans le même tableau : il reste verrouillé', () => {
    const mixed = produced(8).replace(/<w:sz w:val="\d+"\/>/, '<w:sz w:val="30"/>');
    expect(blocksOf(mixed)[0]).toMatchObject({ kind: 'locked' });
  });
});
