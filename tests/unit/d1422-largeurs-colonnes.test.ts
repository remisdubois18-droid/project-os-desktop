/** D-1422 : dans un document produit, les colonnes égales d'un tableau rempli par une liste prennent la place de leur contenu. */
import { describe, expect, it } from 'vitest';
import { shareWidths, styleSizes } from '../../src/core/documents/column-widths';
import { Renderer, type RenderModel } from '../../src/core/documents/wordml';
import { dressTable, readTableLook } from '../../src/core/documents/wordml-table';
import { attr, elements, firstElement, parseXml, rootElement, serializeXml, walk, type XmlElement } from '../../src/core/documents/xml';

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const COLUMNS = ['Référence', 'Titre', 'Statut', 'Priorité', 'Responsable', 'Début', 'Échéance', 'Avancement', 'Commentaire'];
const VALUES = ['ACT-12', 'Préparer le dossier de consultation des entreprises et le relire', 'En cours', 'Haute', 'Alex Martin', '12/01/2027', '28/02/2027', '40 %', ''];
const cell = (text: string, width: number | null, props = '') => `<w:tc>${width === null && !props ? '' : `<w:tcPr>${width === null ? '' : `<w:tcW w:w="${width}" w:type="dxa"/>`}${props}</w:tcPr>`}<w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:tc>`;
const row = (cells: string[]) => `<w:tr>${cells.join('')}</w:tr>`;
const table = (widths: readonly (number | null)[], opts: { layout?: string; before?: string; cellProps?: string } = {}) =>
  `<w:document ${W}><w:body><w:tbl><w:tblPr>${opts.layout ?? ''}</w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w ?? 1100}"/>`).join('')}</w:tblGrid>${opts.before ?? ''}${row(COLUMNS.map((c, i) => cell(c, widths[i]!)))}${row(COLUMNS.map((_, i) => cell(`{{a.c${i}}}`, widths[i]!, opts.cellProps)))}</w:tbl></w:body></w:document>`;
const model: RenderModel = {
  scalars: {},
  lists: { a: { label: 'Actions', rows: [1, 2].map((n) => ({ key: `A-${n}`, cells: Object.fromEntries(VALUES.map((text, i) => [`c${i}`, { text, label: COLUMNS[i]! }])) })) } },
} as RenderModel;
const EVEN = COLUMNS.map(() => 1100);

const rendered = (xml: string, styles?: string): XmlElement => {
  const doc = parseXml(xml);
  new Renderer(model, undefined, styles === undefined ? undefined : styleSizes(parseXml(styles))).renderPart(doc);
  // Relu du fichier écrit, comme Word le lit.
  let found: XmlElement | undefined;
  walk(rootElement(parseXml(serializeXml(doc))), (e) => {
    if (e.name === 'w:tbl') found ??= e;
  });
  return found!;
};
const grid = (t: XmlElement) => elements(firstElement(t, 'w:tblGrid')!, 'w:gridCol').map((c) => Number(attr(c, 'w:w')));
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
/** Place d'un texte en Arial, une police large, en vingtièmes de point, avec les marges d'une case. */
const room = (text: string, points: number) => [...text].reduce((n, c) => n + (/[ilj]/.test(c) ? 0.222 : /[ft/]/.test(c) ? 0.278 : c === 'r' ? 0.333 : /[cksvxyz]/.test(c) ? 0.5 : /[A-Z]/.test(c) ? 0.72 : /m/.test(c) ? 0.83 : 0.556), 0) * points * 20 + 216;
const sizes = (t: XmlElement) => {
  const found = new Set<string>();
  walk(t, (e) => {
    if (e.name === 'w:sz' || e.name === 'w:szCs') found.add(attr(e, 'w:val')!);
  });
  return [...found];
};

describe('largeurs selon le contenu (D-1422)', () => {
  it('neuf colonnes égales : la référence et les dates ne se coupent plus, la largeur du tableau ne change pas', () => {
    const t = rendered(table(EVEN));
    const widths = grid(t);
    expect(widths).toHaveLength(9);
    expect(Math.abs(sum(widths) - sum(EVEN))).toBeLessThanOrEqual(9);
    // Avec 1 100 par colonne, en 11 points, une date et « Référence » n'entraient pas : le texte se réduit, et elles entrent.
    expect(room('12/01/2027', 11)).toBeGreaterThan(1100);
    const points = Number(sizes(t)[0]) / 2;
    expect(sizes(t)).toHaveLength(1);
    expect(points).toBeGreaterThanOrEqual(7.5);
    expect(points).toBeLessThan(9);
    for (const [i, word] of [[0, 'Référence'], [1, 'consultation'], [4, 'Responsable'], [5, '12/01/2027'], [6, '28/02/2027'], [7, 'Avancement']] as const) expect(widths[i]!, word).toBeGreaterThan(room(word, points));
    for (const r of elements(t, 'w:tr')) expect(elements(r, 'w:tc').map((c) => Number(attr(firstElement(firstElement(c, 'w:tcPr')!, 'w:tcW')!, 'w:w')))).toEqual(widths);
  });
  it('cinq colonnes : la place en trop va aux textes longs', () => {
    const five = (w: number) => table(EVEN).replace(/<w:gridCol w:w="1100"\/>/g, '').replace('<w:tblGrid>', `<w:tblGrid>${`<w:gridCol w:w="${w}"/>`.repeat(5)}`).replace(/(<w:tr>)(.*?)(<\/w:tr>)/g, (_, a: string, inside: string, z: string) => `${a}${inside.split('</w:tc>').slice(0, 5).join('</w:tc>')}</w:tc>${z}`).replaceAll('w:tcW w:w="1100"', `w:tcW w:w="${w}"`);
    const widths = grid(rendered(five(1980)));
    expect(widths).toHaveLength(5);
    expect(widths[1]!).toBe(Math.max(...widths));
    expect(widths[0]!).toBeGreaterThan(room('Référence', 11));
  });
  it('un montant ne se coupe ni dans ses milliers ni avant son « € » (D-1491)', () => {
    const amount = '1\u202f234\u202f942,47\u00a0€';
    const money: RenderModel = { scalars: {}, lists: { a: { label: 'Lignes', rows: [{ key: 'L-1', cells: Object.fromEntries(COLUMNS.map((label, i) => [`c${i}`, { text: i === 5 ? amount : i === 8 ? 'Un texte long qui prend toute la place disponible du tableau' : VALUES[i]!, label }])) }] } } } as RenderModel;
    const doc = parseXml(table(EVEN));
    new Renderer(money).renderPart(doc);
    const tbl = elements(firstElement(rootElement(doc), 'w:body')!, 'w:tbl')[0]!;
    const at = Math.max(...sizes(tbl).map(Number), 0) / 2 || 11;
    expect(grid(tbl)[5]!).toBeGreaterThanOrEqual(room(amount.replace(/[\u00a0\u202f]/g, 'i'), at) - 1);
    expect(Math.abs(sum(grid(tbl)) - sum(EVEN))).toBeLessThan(COLUMNS.length); // Arrondis de chaque colonne.
  });

  it('le texte ne se réduit que s\'il le faut, et jamais quand une taille ou un style est choisi', () => {
    const wide = COLUMNS.map(() => 1600);
    expect(sizes(rendered(table(wide)))).toEqual([]);
    const sized = rendered(table(EVEN).replace('<w:r><w:t>Titre', '<w:r><w:rPr><w:sz w:val="24"/></w:rPr><w:t>Titre'));
    expect(sizes(sized)).toEqual(['24']);
    expect(grid(sized)).not.toEqual(EVEN);
    const styled = rendered(table(EVEN).replaceAll('<w:p><w:r>', '<w:p><w:pPr><w:pStyle w:val="Case"/></w:pPr><w:r>'));
    expect(sizes(styled)).toEqual([]);
  });
  it('un peu serré : le texte passe à 9 points, pas plus bas', () => {
    expect(sizes(rendered(table(COLUMNS.map(() => 1250))))).toEqual(['18']);
  });
  it('un texte déjà petit dans les styles du fichier n’est jamais agrandi', () => {
    const sheet = (small: number) => `<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="table" w:styleId="Base"><w:rPr><w:sz w:val="${small}"/></w:rPr></w:style><w:style w:type="table" w:styleId="Fin"><w:basedOn w:val="Base"/></w:style></w:styles>`;
    const styled = table(EVEN).replace('<w:tblPr>', '<w:tblPr><w:tblStyle w:val="Fin"/>');
    expect(sizes(rendered(styled, sheet(14)))).toEqual([]);
    expect(grid(rendered(styled, sheet(14)))).not.toEqual(EVEN);
    expect(Number(sizes(rendered(styled, sheet(19)))[0])).toBeLessThan(19);
    expect(sizes(rendered(styled, `<w:styles ${W}/>`))).toEqual(sizes(rendered(styled)));
    const sizeOf = styleSizes(parseXml(sheet(14)));
    expect([sizeOf('Fin'), sizeOf('Inconnu'), sizeOf(undefined)]).toEqual([14, 22, 22]);
  });
  it('un tableau au suivi des modifications garde l’ordre voulu par Word', () => {
    const t = rendered(table(EVEN, { cellProps: '<w:tcPrChange w:id="1" w:author="A"><w:tcPr/></w:tcPrChange>' }).replaceAll('<w:tcW w:w="1100" w:type="dxa"/><w:tcPrChange', '<w:tcPrChange').replace('<w:r><w:t>Titre', '<w:r><w:rPr><w:rPrChange w:id="2" w:author="A"><w:rPr/></w:rPrChange></w:rPr><w:t>Titre'));
    const xml = JSON.stringify(t);
    expect(xml.lastIndexOf('"w:tcW"')).toBeLessThan(xml.lastIndexOf('"w:tcPrChange"'));
    walk(t, (e) => {
      if (e.name === 'w:tcPr' || e.name === 'w:rPr') {
        const names = elements(e).map((c) => c.name);
        const change = names.findIndex((n) => n.endsWith('PrChange'));
        expect(change === -1 || change === names.length - 1, names.join(' ')).toBe(true);
      }
    });
  });
  it('des largeurs choisies restent telles quelles', () => {
    const chosen = [1600, 2000, 900, 900, 1000, 900, 900, 800, 900];
    expect(grid(rendered(table(chosen)))).toEqual(chosen);
  });
  it('un tableau « largeurs fixes », ou en pourcentage, ou aux cases réunies, ne bouge pas', () => {
    expect(grid(rendered(table(EVEN, { layout: '<w:tblLayout w:type="fixed"/>' })))).toEqual(EVEN);
    expect(grid(rendered(table(EVEN, { cellProps: '<w:vMerge/>' })))).toEqual(EVEN);
    expect(grid(rendered(table(EVEN, { before: row([cell('Titre du tableau', 9900, '<w:gridSpan w:val="9"/>')]) })))).toEqual(EVEN);
    expect(grid(rendered(table(EVEN).replaceAll('w:type="dxa"', 'w:type="pct"')))).toEqual(EVEN);
  });
  it('une case avec une image ou un autre tableau : rien ne bouge', () => {
    const inside = table(EVEN).replace('<w:t>Avancement</w:t>', '<w:drawing/>');
    expect(grid(rendered(inside))).toEqual(EVEN);
  });
  it('un tableau sans liste ne bouge pas', () => {
    const plain = table(EVEN).replace(/\{\{a\.c\d\}\}/g, 'x');
    expect(grid(rendered(plain))).toEqual(EVEN);
  });
  it('partage : les colonnes courtes gardent leur place quand tout ne tient pas', () => {
    expect(shareWidths([100, 100, 900], [100, 100, 900], 600)).toEqual([100, 100, 400]);
    expect(shareWidths([900, 900], [900, 900], 600)).toEqual([300, 300]);
    expect(sum(shareWidths([100, 200], [100, 800], 1000))).toBeGreaterThan(997);
    for (let n = 0; n < 200; n++) {
      const least = Array.from({ length: 1 + (n % 9) }, (_, i) => 60 + ((n * 37 + i * 101) % 900));
      const total = 300 + ((n * 131) % 9000);
      const out = shareWidths(least, least.map((w, i) => w + ((i * 211) % 1500)), total);
      expect(out.every((w) => w > 0)).toBe(true);
      expect(sum(out)).toBeLessThanOrEqual(total);
      expect(sum(out)).toBeGreaterThan(total - least.length - 1);
    }
  });
  it('éditeur de modèles : « Colonnes égales » se garde dans le fichier, et se retire', () => {
    const doc = parseXml(table(EVEN));
    const t = elements(elements(rootElement(doc), 'w:body')[0]!, 'w:tbl')[0]!;
    expect(readTableLook(t, [])?.even).toBeUndefined();
    dressTable(t, {}, { even: true });
    expect(readTableLook(t, [])).toMatchObject({ even: true });
    expect(grid(rendered(serializeXml(doc)))).toEqual(EVEN);
    dressTable(t, { even: true }, {});
    expect(serializeXml(doc)).not.toContain('w:tblLayout');
  });
});
