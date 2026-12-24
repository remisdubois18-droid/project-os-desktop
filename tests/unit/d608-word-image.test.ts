/** D-608 — ce que Word écrit : alignements, couleurs et images d'un fichier reçu, lus, changés, ou verrouillés quand ils ne se montrent pas. */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { NativeBlock, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { compareNativeVersions, mergeNativeVersions } from '../../src/core/documents/native-merge';
import { nativePdfObstacle, nativePrintDocument, printHtml } from '../../src/core/documents/print-html';
import { applyNativeEdits, nativeApiBlocks, nativeDocumentXml, NativeParts, readNativeBody } from '../../src/core/documents/wordml';
import { W_NS } from '../../src/core/documents/wordml-build';
import { shownPictures } from '../../src/backend/modules/documents/native-pictures';
import { makePng } from '../fixtures/visionneuse/image-builder';
import { parseXml } from '../../src/core/documents/xml';

const RELS = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId7" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image1.png"/></Relationships>';
const TYPES = '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>';
type Files = Record<string, string>;
const fileOf = (body: string, extra: Files = {}): Files => ({ '[Content_Types].xml': TYPES, 'word/_rels/document.xml.rels': RELS, 'word/document.xml': `<w:document xmlns:w="${W_NS}"><w:body>${body}<w:sectPr/></w:body></w:document>`, ...extra });
const open = (files: Files) => {
  const doc = parseXml(files['word/document.xml']!);
  return { doc, body: readNativeBody(doc, new NativeParts((n) => files[n] ?? null, (n) => (n === 'word/media/image1.png' ? { id: 'plan', mime: 'image/png' } : null))) };
};
const blocksOf = (body: string, extra?: Files) => nativeApiBlocks(open(fileOf(body, extra)).body);
const save = (body: string, edits: NativeEditBlock[], extra?: Files) => {
  const { doc, body: read } = open(fileOf(body, extra));
  return /<w:body>(.*)<w:sectPr\/>/s.exec(nativeDocumentXml(doc, read, applyNativeEdits(read, edits)))![1]!;
};
const P = (pPr: string, runs: string) => `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ''}${runs}</w:p>`;
const R = (t: string, rPr = '') => `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t>${t}</w:t></w:r>`;
const picture = ({ outer = 'inline', xfrm = '', crop = '', docPr = 'id="3" name="Image 3" descr="Plan"', around = '' } = {}) =>
  P('', `${around}<w:r><w:drawing><wp:${outer}><wp:extent cx="3600000" cy="1800000"/><wp:docPr ${docPr}/><a:graphic><a:graphicData><pic:pic><pic:blipFill><a:blip r:embed="rId7"/>${crop}<a:stretch/></pic:blipFill><pic:spPr><a:xfrm${xfrm}><a:off x="0" y="0"/><a:ext cx="3600000" cy="1800000"/></a:xfrm><a:prstGeom prst="rect"/></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:${outer}></w:drawing></w:r>`);

describe('alignement', () => {
  it('lu dans le paragraphe, dans son style et dans les réglages du fichier', () => {
    const styles = `<w:styles xmlns:w="${W_NS}"><w:style w:type="paragraph" w:styleId="Centre"><w:pPr><w:jc w:val="center"/></w:pPr></w:style></w:styles>`;
    const aligns = blocksOf(P('<w:jc w:val="right"/>', R('a')) + P('<w:pStyle w:val="Centre"/>', R('b')) + P('<w:jc w:val="both"/>', R('c')) + P('', R('d')), { 'word/styles.xml': styles }).map((b) => (b as { align?: string }).align);
    // Un style n'est lu que si le fichier le relie ; ici la relation manque, seul le paragraphe parle.
    expect([aligns[0], aligns[2], aligns[3]]).toEqual(['right', 'justify', undefined]);
  });
  it('changer l’alignement ne touche à rien d’autre du paragraphe', () => {
    const p = P('<w:keepNext/><w:jc w:val="center"/>', R('a', '<w:rFonts w:ascii="Arial"/>'));
    const [b] = blocksOf(p) as [Extract<NativeBlock, { kind: 'text' }>];
    const out = save(p, [{ kind: 'text', text: 'a', spans: b.spans, align: 'right', from: 0 }]);
    expect(out).toContain('<w:keepNext/>');
    expect(out).toContain('<w:jc w:val="right"/>');
    expect(out).toContain('w:ascii="Arial"');
    expect(save(p, [{ kind: 'text', text: 'a', spans: b.spans, from: 0 }])).not.toContain('w:val="center"');
  });
});

describe('couleurs', () => {
  it('couleur, trame et surligneur de Word se lisent ; le noir automatique n’est pas une couleur', () => {
    const [b] = blocksOf(P('', R('a', '<w:color w:val="C00000"/>') + R('b', '<w:shd w:val="clear" w:color="auto" w:fill="FFF2AB"/>') + R('c', '<w:highlight w:val="yellow"/>'))) as [Extract<NativeBlock, { kind: 'text' }>];
    expect(b.spans.map((s) => [s.color, s.fill])).toEqual([['C00000', undefined], [undefined, 'FFF2AB'], [undefined, 'FFFF00']]);
    expect(blocksOf(P('', R('d', '<w:color w:val="auto"/>')))[0]).toMatchObject({ spans: [{ kind: 'text', text: 'd' }] });
  });
  it('un texte coloré ici s’écrit en couleur dans Word et se relit', () => {
    const out = save(P('', R('x')), [{ kind: 'text', text: '', spans: [{ kind: 'text', text: 'a', color: '2E7D32' }, { kind: 'em', text: 'b', fill: 'CFE2FF' }], from: 0 }]);
    expect(out).toContain('<w:color w:val="2E7D32"/>');
    expect(blocksOf(out)[0]).toMatchObject({ spans: [{ kind: 'text', text: 'a', color: '2E7D32' }, { kind: 'em', text: 'b', fill: 'CFE2FF' }] });
  });
});

describe('images', () => {
  it('une image seule dans son paragraphe se lit avec sa description et sa taille', () => {
    expect(blocksOf(picture())).toEqual([{ kind: 'image', picture: 'plan', alt: 'Plan', width: 100, height: 50 }]);
  });
  it('flottante, rognée, tournée, ou au milieu d’un texte : verrouillée et gardée à l’octet', () => {
    for (const body of [picture({ outer: 'anchor' }), picture({ crop: '<a:srcRect l="10000"/>' }), picture({ xfrm: ' rot="5400000"' }), picture({ around: R('Voir ') })]) {
      expect(blocksOf(body)).toMatchObject([{ kind: 'locked' }]);
      expect(save(body, [{ kind: 'keep', from: 0 }])).toBe(body);
    }
  });
  it('redimensionnée : cadre et dessin ont la même taille ; citée deux fois, chaque dessin a son numéro', () => {
    const image: NativeEditBlock = { kind: 'image', picture: 'plan', alt: 'Hall "A" & B', width: 50, height: 25 };
    const out = save(picture(), [{ ...image, from: 0 }, image]);
    expect(out.match(/cx="1800000" cy="900000"/g)!.length).toBe(4);
    expect([...out.matchAll(/<wp:docPr id="(\d+)"/g)].map((m) => m[1])).toEqual(['3', '4']);
    expect(blocksOf(out)).toMatchObject([{ alt: 'Hall "A" & B', width: 50 }, { alt: 'Hall "A" & B', width: 50 }]);
  });
  it('relecture : retirée, une image emporte aussi son dessin vectoriel ; une relation que rien ne citait reste', () => {
    const rel = (id: string, target: string) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${target}"/>`;
    const files = fileOf(picture().replace('<a:blip r:embed="rId7"/>', '<a:blip r:embed="rId7"><a:extLst><a:ext uri="u"><asvg:svgBlip r:embed="rId8"/></a:ext></a:extLst></a:blip>') + P('', R('a')), {
      'word/_rels/document.xml.rels': RELS.replace('</Relationships>', `${rel('rId8', 'image2.svg')}${rel('rId9', 'image3.png')}</Relationships>`),
    });
    const { doc, body } = open(files);
    expect(nativeApiBlocks(body)[0]).toMatchObject({ kind: 'image' });
    const xml = nativeDocumentXml(doc, body, applyNativeEdits(body, [{ kind: 'keep', from: 1 }]));
    expect(body.parts.dropPictures(xml)).toEqual(['word/media/image1.png', 'word/media/image2.svg']);
    const rels = body.parts.changes().find((c) => c.name.endsWith('.rels'))!.text;
    expect([...rels.matchAll(/Id="(\w+)"/g)].map((m) => m[1])).toEqual(['rId9']);
  });
  it('relecture : un numéro de dessin déjà au plus haut ne fait pas dépasser la limite de Word', () => {
    const out = save(picture({ docPr: 'id="2147483647" name="Image" descr="Plan"' }), [{ kind: 'keep', from: 0 }, { kind: 'image', picture: 'plan', alt: '', width: 10, height: 5 }]);
    expect([...out.matchAll(/<wp:docPr id="(\d+)"/g)].map((m) => m[1])).toEqual(['2147483647', '1']);
  });
  it('relecture : une partie du paquet écrite avec un préfixe reçoit des balises qui le portent', () => {
    const { doc, body } = open(fileOf(P('', R('a')), {
      '[Content_Types].xml': '<ct:Types xmlns:ct="http://schemas.openxmlformats.org/package/2006/content-types"><ct:Default Extension="xml" ContentType="application/xml"/></ct:Types>',
      'word/_rels/document.xml.rels': '<r:Relationships xmlns:r="http://schemas.openxmlformats.org/package/2006/relationships"/>',
    }));
    body.parts.offer('new-1', { id: 'x', part: 'word/media/image-x.png', mime: 'image/png' });
    nativeDocumentXml(doc, body, applyNativeEdits(body, [{ kind: 'image', picture: 'new-1', alt: '', width: 10, height: 5 }]));
    const written = body.parts.changes().map((c) => c.text).join();
    expect(written).toContain('<ct:Default Extension="png"');
    expect(written).toContain('<r:Relationship Id=');
  });
  it('relecture : l’image d’un paquet se montre où qu’elle soit rangée', () => {
    const png = makePng();
    const entries = [{ name: 'images/plan', data: png }];
    const shown = shownPictures(entries, { blocks: [{ parsed: { kind: 'image', picture: createHash('sha256').update(png).digest('hex') } }] } as never).pictures;
    expect(Object.values(shown!)).toEqual([{ mime: 'image/png', data: png.toString('base64') }]);
  });
  it('une image inconnue du fichier et non fournie : refus', () => {
    expect(() => save(P('', R('x')), [{ kind: 'image', picture: 'ailleurs', alt: '', width: 10, height: 10 }])).toThrow(/image/i);
  });
});

describe('comparer, fusionner, imprimer', () => {
  const text = (extra: object = {}): NativeBlock => ({ kind: 'text', text: 'a', links: [], spans: [{ kind: 'text', text: 'a' }], ...extra });
  const image = (extra: object = {}): NativeBlock => ({ kind: 'image', picture: 'plan', alt: 'Plan', width: 100, height: 50, ...extra });
  it('un alignement, une couleur ou une taille d’image changés se voient', () => {
    const before = [text(), text({ text: 'b', spans: [{ kind: 'text', text: 'b' }] }), image()];
    const after = [text({ align: 'center' }), text({ text: 'b', spans: [{ kind: 'text', text: 'b', color: 'C00000' }] }), image({ width: 50, height: 25 })];
    expect(compareNativeVersions(before, after).counts).toMatchObject({ changed: 3, same: 0 });
  });
  it('image changée d’un côté, texte de l’autre : aucun conflit ; changée des deux côtés : à choisir', () => {
    const base = [text(), image()];
    expect(mergeNativeVersions(base, [{ from: 0, block: text() }, { from: 1, block: image({ alt: 'Hall' }) }], [text({ align: 'right' }), image()]).conflicts).toEqual([]);
    expect(mergeNativeVersions(base, [{ from: 0, block: text() }, { from: 1, block: image({ alt: 'Hall' }) }], [text(), image({ width: 20, height: 10 })]).conflicts).toHaveLength(1);
  });
  it('relecture : garder ma taille d’image garde aussi le cadre posé dans la version arrivée', () => {
    const base = [text(), image()];
    const mine = [{ from: 0, block: text() }, { from: 1, block: image({ width: 20, height: 10 }) }];
    const merged = mergeNativeVersions(base, mine, [text(), image({ alt: 'Hall', styled: true })]);
    const conflict = merged.pieces.find((p) => p.kind === 'conflict');
    expect(JSON.stringify(conflict)).toContain('"kind":"mine","mine":1,"from":1');
  });
  it('le PDF porte l’image, l’alignement et les couleurs ; une adresse d’image ne vient jamais du document', () => {
    const blocks = [text({ align: 'center', spans: [{ kind: 'text', text: 'a', color: 'C00000' }] }), image({ alt: '"><script>' })];
    expect(nativePdfObstacle(blocks, false)).toBeNull();
    const html = printHtml(nativePrintDocument('T', blocks, 'pied', undefined, { plan: { mime: 'image/png', data: 'AAAA' } }));
    expect(html).toContain('src="data:image/png;base64,AAAA"');
    expect(html).toContain('text-align: center');
    expect(html).toContain('color: #C00000');
    expect(html).not.toContain('<script>');
  });
});
