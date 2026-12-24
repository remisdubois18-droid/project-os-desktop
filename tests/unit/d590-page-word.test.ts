/**
 * D-590 — écrire une page complète dans un vrai document Word : titres à niveaux, listes, cases, citation, encadré, code, trait, liens,
 * mises en forme combinées ; mise en forme d'un fichier écrit dans Word gardée à la réécriture ; colonnes de tableau ; ordre des blocs.
 */
import { describe, expect, it } from 'vitest';
import type { NativeBlock, NativeEditBlock } from '../../src/core/contracts/api/documents';
import { listNumbers, numberMark } from '../../src/core/documents/native-spans';
import { compareNativeVersions, mergeNativeVersions, nativeMergeEdits } from '../../src/core/documents/native-merge';
import { nativePdfObstacle, nativePrintDocument, printHtml } from '../../src/core/documents/print-html';
import { applyNativeEdits, nativeApiBlocks, nativeDocumentXml, NativeParts, readNativeBody } from '../../src/core/documents/wordml';
import { W_NS } from '../../src/core/documents/wordml-build';
import { parseXml } from '../../src/core/documents/xml';

type Files = Record<string, string>;
const TYPES = '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>';
const packageOf = (body: string, extra: Files = {}): Files => ({ '[Content_Types].xml': TYPES, 'word/document.xml': `<w:document xmlns:w="${W_NS}"><w:body>${body}<w:sectPr/></w:body></w:document>`, ...extra });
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
const text = (t: string, more: Partial<Extract<NativeEditBlock, { kind: 'text' }>> = {}): NativeEditBlock => ({ kind: 'text', text: t, spans: [{ kind: 'text', text: t }], ...more });
const keepAll = (n: number): NativeEditBlock[] => Array.from({ length: n }, (_, from) => ({ kind: 'keep', from }));

const FULL: NativeEditBlock[] = [
  { kind: 'title', text: 'Guide de reprise' },
  { kind: 'heading', text: 'Préparer', level: 1 },
  { kind: 'heading', text: 'Matériel', level: 2 },
  { kind: 'heading', text: 'Détail', level: 3 },
  { kind: 'text', text: '', spans: [{ kind: 'text', text: 'Voir ' }, { kind: 'strong', text: 'le guide', plus: ['em'] }, { kind: 's', text: 'ancien' }, { kind: 'link', text: 'la page', href: 'https://example.org/a?b=1&c=2' }] },
  text('Premier', { role: 'bullet' }),
  text('Dessous', { role: 'bullet', depth: 1 }),
  text('Un', { role: 'number' }),
  text('Deux', { role: 'number' }),
  text('À faire', { role: 'todo' }),
  text('Fait', { role: 'done', depth: 1 }),
  text('Une citation', { role: 'quote' }),
  text('Attention', { role: 'callout' }),
  text('ligne 1\nligne 2', { role: 'code' }),
  { kind: 'divider' },
  { kind: 'divider', page: true },
  text('Suite'),
];

describe('page complète écrite de zéro', () => {
  const written = save(packageOf(''), FULL);
  const read = blocksOf(written);

  it('chaque bloc se relit tel qu’il a été écrit, sans mise en forme cachée', () => {
    expect(read.map((b) => [b.kind, 'level' in b ? b.level : 'role' in b ? b.role : b.kind === 'divider' ? !!b.page : undefined, 'depth' in b ? b.depth : undefined])).toEqual([
      ['title', undefined, undefined], ['heading', 1, undefined], ['heading', 2, undefined], ['heading', 3, undefined], ['text', undefined, undefined],
      ['text', 'bullet', undefined], ['text', 'bullet', 1], ['text', 'number', undefined], ['text', 'number', undefined], ['text', 'todo', undefined], ['text', 'done', 1],
      ['text', 'quote', undefined], ['text', 'callout', undefined], ['text', 'code', undefined], ['divider', false, undefined], ['divider', true, undefined], ['text', undefined, undefined],
    ]);
    expect(read.filter((b) => 'styled' in b)).toEqual([]);
    expect(read[4]).toMatchObject({ spans: (FULL[4] as { spans: unknown }).spans });
    expect(read[9]).toMatchObject({ text: 'À faire' });
    expect(read[13]).toMatchObject({ text: 'ligne 1\nligne 2' });
  });

  it('ce sont de vrais éléments Word : niveaux de plan, listes numérotées par Word, cases cliquables, lien relié', () => {
    const xml = written['word/document.xml']!;
    expect(xml).toContain('<w:outlineLvl w:val="1"/>');
    expect(xml).toContain('<w14:checked w14:val="1"/>');
    expect(xml).toMatch(/<w:hyperlink [^>]*r:id="rId\d+"/);
    expect(written['word/numbering.xml']).toContain('w:numFmt w:val="bullet"');
    expect(written['[Content_Types].xml']).toContain('/word/numbering.xml');
    expect(written['word/_rels/document.xml.rels']).toContain('Target="https://example.org/a?b=1&amp;c=2" TargetMode="External"');
    // Le schéma veut les définitions avant les listes.
    const numbering = written['word/numbering.xml']!;
    expect(numbering.lastIndexOf('<w:abstractNum ')).toBeLessThan(numbering.indexOf('<w:num '));
  });

  it('tout réécrire sans rien changer rend le même document', () => {
    const again = save(written, read.map((b, from): NativeEditBlock => {
      if (b.kind === 'title') return { kind: 'title', text: b.text, from };
      if (b.kind === 'heading') return { kind: 'heading', text: b.text, level: b.level, from };
      if (b.kind === 'text') return { kind: 'text', text: b.text, spans: b.spans, ...(b.role ? { role: b.role } : {}), ...(b.depth ? { depth: b.depth } : {}), from };
      return { kind: 'keep', from };
    }));
    expect(bodyXml(again)).toBe(bodyXml(written));
    expect(again['word/numbering.xml']).toBe(written['word/numbering.xml']);
  });

  it('impression : tout est imprimable, dans l’ordre, numéros et cases compris', () => {
    expect(nativePdfObstacle(read, false)).toBeNull();
    const html = printHtml(nativePrintDocument('Guide', read, 'pied'));
    expect(html).toContain('<h1>Guide de reprise</h1>');
    expect(html).toMatch(/<h3[^>]*>Matériel<\/h3>/);
    expect(html).toContain('<strong><em>le guide</em></strong>');
    expect(html).toContain('la page (https://example.org/a?b=1&amp;c=2)');
    expect(html).toMatch(/>2\.<\/span>Deux/);
    expect(html).toMatch(/☒<\/span>Fait/);
  });
});

describe('listes', () => {
  it('deux listes numérotées séparées par un paragraphe recommencent chacune à 1 ; une ligne ajoutée au milieu suit sa liste', () => {
    const one = save(packageOf(''), [text('a', { role: 'number' }), text('b', { role: 'number' }), text('entre'), text('c', { role: 'number' })]);
    const read = blocksOf(one);
    expect(listNumbers(read)).toEqual([1, 2, null, 1]);
    const lists = read.map((b) => (b.kind === 'text' ? b.list : undefined));
    expect(lists[0]).toBe(lists[1]);
    expect(lists[3]).not.toBe(lists[0]);
    const two = save(one, [{ kind: 'keep', from: 0 }, text('a bis', { role: 'number' }), { kind: 'keep', from: 1 }, { kind: 'keep', from: 2 }, { kind: 'keep', from: 3 }]);
    expect(listNumbers(blocksOf(two))).toEqual([1, 2, 3, null, 1]);
  });

  it('repères selon le retrait : 1. puis a. puis i.', () => {
    expect([numberMark(3, 0), numberMark(28, 1), numberMark(9, 2)]).toEqual(['3.', 'ab.', 'ix.']);
  });

  it('cocher une case change la case et garde le reste', () => {
    const one = save(packageOf(''), [text('À faire', { role: 'todo' })]);
    const two = save(one, [text('À faire', { role: 'done', from: 0 })]);
    expect(blocksOf(two)[0]).toMatchObject({ role: 'done', text: 'À faire' });
    expect(two['word/document.xml']).toContain('☒');
  });
});

const STYLES = `<w:styles xmlns:w="${W_NS}"><w:style w:type="paragraph" w:styleId="Titre2"><w:name w:val="heading 2"/><w:basedOn w:val="Base"/></w:style><w:style w:type="paragraph" w:styleId="Base"><w:name w:val="Base"/><w:basedOn w:val="Titre2"/><w:pPr><w:outlineLvl w:val="1"/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="Puces"><w:name w:val="List Bullet"/><w:pPr><w:numPr><w:numId w:val="4"/></w:numPr></w:pPr></w:style></w:styles>`;
const NUMBERING = `<w:numbering xmlns:w="${W_NS}"><w:abstractNum w:abstractNumId="2"><w:nsid w:val="11111111"/><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/></w:lvl></w:abstractNum><w:num w:numId="4"><w:abstractNumId w:val="2"/></w:num></w:numbering>`;
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const RELS = `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${REL}/numbering" Target="numbering.xml"/><Relationship Id="rId3" Type="${REL}/hyperlink" Target="https://example.org/" TargetMode="External"/><Relationship Id="rId4" Type="${REL}/hyperlink" Target="file:///c:/secret" TargetMode="External"/></Relationships>`;
const wordFile = (body: string) => packageOf(body, { 'word/styles.xml': STYLES, 'word/numbering.xml': NUMBERING, 'word/_rels/document.xml.rels': RELS });

describe('fichier écrit dans Word', () => {
  it('titre, liste et lien se reconnaissent par leurs styles et relations ; un style qui se cite en boucle ne bloque rien', () => {
    const files = wordFile('<w:p><w:pPr><w:pStyle w:val="Titre2"/></w:pPr><w:r><w:t>Contexte</w:t></w:r></w:p><w:p><w:pPr><w:pStyle w:val="Puces"/></w:pPr><w:r><w:t>Un point</w:t></w:r></w:p><w:p><w:hyperlink xmlns:r="x" r:id="rId3" w:history="1"><w:r><w:rPr><w:rStyle w:val="Lien"/></w:rPr><w:t>ici</w:t></w:r></w:hyperlink></w:p>');
    expect(blocksOf(files)).toMatchObject([{ kind: 'heading', level: 2, styled: true }, { kind: 'text', role: 'bullet', styled: true }, { kind: 'text', spans: [{ kind: 'link', text: 'ici', href: 'https://example.org/' }], styled: true }]);
    const out = save(files, [{ kind: 'heading', text: 'Contexte et enjeux', level: 2, from: 0 }, text('Un autre point', { role: 'bullet', from: 1 }), { kind: 'text', text: 'là', spans: [{ kind: 'link', text: 'là', href: 'https://example.org/' }], from: 2 }]);
    expect(bodyXml(out)).toContain('<w:pPr><w:pStyle w:val="Titre2"/></w:pPr><w:r><w:t xml:space="preserve">Contexte et enjeux</w:t></w:r>');
    expect(bodyXml(out)).toContain('<w:pStyle w:val="Puces"/>');
    expect(bodyXml(out)).toContain('<w:rStyle w:val="Lien"/>');
    expect(bodyXml(out)).toContain('r:id="rId3"');
    expect(out['word/_rels/document.xml.rels']).toBe(RELS);
  });

  it('lien vers une adresse non permise, vers une ancre, ou d’une relation absente : verrouillé', () => {
    const link = (attrs: string) => `<w:p><w:hyperlink xmlns:r="x" ${attrs}><w:r><w:t>ici</w:t></w:r></w:hyperlink></w:p>`;
    expect(blocksOf(wordFile(link('r:id="rId4"') + link('r:id="rId9"') + link('w:anchor="haut"'))).map((b) => b.kind)).toEqual(['locked', 'locked', 'locked']);
  });

  it('couleur, alignement et gras « à la Word » (w:bCs) gardés quand le texte change', () => {
    const p = '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:bCs/><w:color w:val="FF0000"/></w:rPr><w:t>Rouge</w:t></w:r><w:r><w:rPr><w:color w:val="FF0000"/></w:rPr><w:t xml:space="preserve"> suite</w:t></w:r></w:p>';
    const files = wordFile(p);
    const [b] = blocksOf(files) as [Extract<NativeBlock, { kind: 'text' }>];
    expect(b.spans).toEqual([{ kind: 'strong', text: 'Rouge', color: 'FF0000' }, { kind: 'text', text: ' suite', color: 'FF0000' }]);
    expect(b).toMatchObject({ align: 'center' });
    expect(b.styled).toBeUndefined();
    expect(bodyXml(save(files, [{ kind: 'text', text: '', spans: b.spans, align: 'center', from: 0 }]))).toBe(p.replace('<w:t>Rouge', '<w:t xml:space="preserve">Rouge'));
    // Le PDF montre ces couleurs et cet alignement (D-608) : plus rien ne le refuse.
    expect(nativePdfObstacle([b], false)).toBeNull();
  });

  it('deux couleurs dans le même paragraphe se lisent et se gardent à l’octet (D-608)', () => {
    const p = '<w:p><w:r><w:rPr><w:color w:val="FF0000"/></w:rPr><w:t>a</w:t></w:r><w:r><w:rPr><w:color w:val="00FF00"/></w:rPr><w:t>b</w:t></w:r></w:p>';
    expect(blocksOf(wordFile(p))).toMatchObject([{ kind: 'text', spans: [{ text: 'a', color: 'FF0000' }, { text: 'b', color: '00FF00' }] }]);
    expect(bodyXml(save(wordFile(p), keepAll(1)))).toBe(p);
  });

  it('un saut de section porté par un paragraphe reste verrouillé', () => {
    expect(blocksOf(wordFile('<w:p><w:pPr><w:sectPr/></w:pPr></w:p>'))).toMatchObject([{ kind: 'locked', reason: 'saut de section' }]);
  });

  it('ajouter une liste ne touche pas aux listes du fichier', () => {
    const out = save(wordFile('<w:p><w:r><w:t>x</w:t></w:r></w:p>'), [{ kind: 'keep', from: 0 }, text('un', { role: 'number' })]);
    expect(out['word/numbering.xml']).toContain('<w:nsid w:val="11111111"/>');
    expect(blocksOf(out)[1]).toMatchObject({ role: 'number' });
    expect(out['[Content_Types].xml']).toBe(TYPES);
  });

  it('un paragraphe ajouté peut prendre la mise en forme de son voisin, jamais son signet', () => {
    const p = '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:bookmarkStart w:id="1" w:name="a"/><w:r><w:t>x</w:t></w:r><w:bookmarkEnd w:id="1"/></w:p>';
    const out = bodyXml(save(wordFile(p), [{ kind: 'keep', from: 0 }, text('y', { like: 0, align: 'center' })]));
    expect(out).toBe(`${p}<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t xml:space="preserve">y</w:t></w:r></w:p>`);
  });
});

describe('déplacer et transformer', () => {
  it('changer l’ordre garde les blocs à l’octet ; la fin d’un signet ne passe jamais devant son début', () => {
    const p = (t: string) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`;
    const files = packageOf(`<w:bookmarkStart w:id="1" w:name="z"/>${p('un')}${p('deux')}<w:bookmarkEnd w:id="1"/>`);
    const out = bodyXml(save(files, [{ kind: 'keep', from: 1 }, { kind: 'keep', from: 0 }]));
    expect(out).toBe(`${p('deux')}<w:bookmarkStart w:id="1" w:name="z"/><w:bookmarkEnd w:id="1"/>${p('un')}`);
  });

  it('un paragraphe devient un titre, un élément de liste redevient un paragraphe ; la langue suit', () => {
    const lang = '<w:lang w:val="en-US"/>';
    const files = wordFile(`<w:p><w:r><w:rPr>${lang}</w:rPr><w:t>Scope</w:t></w:r></w:p><w:p><w:pPr><w:pStyle w:val="Puces"/></w:pPr><w:r><w:t>point</w:t></w:r></w:p>`);
    const out = save(files, [{ kind: 'heading', text: 'Scope', level: 2, from: 0 }, text('point', { from: 1 })]);
    expect(blocksOf(out)).toMatchObject([{ kind: 'heading', level: 2 }, { kind: 'text', text: 'point' }]);
    expect(blocksOf(out)[1]).not.toHaveProperty('role');
    expect(bodyXml(out)).toContain(lang);
  });

  it('une valeur reliée ne se transforme pas ; un lien non permis est refusé ; rien n’est écrit', () => {
    const linked = packageOf('<w:p><w:sdt><w:sdtPr><w:tag w:val="pos:decision"/></w:sdtPr><w:sdtContent><w:r><w:t>ok</w:t></w:r></w:sdtContent></w:sdt></w:p>');
    expect(() => save(linked, [text('ok', { role: 'bullet', from: 0 })])).toThrow(/valeur reliée/);
    expect(() => save(packageOf(''), [{ kind: 'text', text: 'x', spans: [{ kind: 'link', text: 'x', href: 'javascript:alert(1)' }] }])).toThrow(/adresse permise/);
  });
});

describe('tableaux', () => {
  const cell = (t: string, w: number, rPr = '') => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr><w:p><w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${t}</w:t></w:r></w:p></w:tc>`;
  const table = `<w:tbl><w:tblPr><w:tblStyle w:val="Grille"/></w:tblPr><w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="6000"/></w:tblGrid><w:tr>${cell('Nom', 3000, '<w:b/><w:bCs/>')}${cell('Rôle', 6000, '<w:b/><w:bCs/>')}</w:tr><w:tr>${cell('Claire', 3000)}${cell('Pilote', 6000, '<w:color w:val="FF0000"/>')}</w:tr></w:tbl>`;

  it('tableau mis en forme dans Word : modifiable, la mise en forme de chaque cellule est gardée', () => {
    const files = wordFile(table);
    expect(blocksOf(files)).toMatchObject([{ kind: 'table', columns: ['Nom', 'Rôle'], styled: true }]);
    expect(bodyXml(save(files, [{ kind: 'table', columns: ['Nom', 'Rôle'], rows: [{ cells: ['Claire', 'Pilote'], from: 0 }], from: 0 }]))).toBe(table);
  });

  it('colonne ajoutée, retirée, déplacée : la largeur totale ne change pas, les textes suivent', () => {
    const files = wordFile(table);
    const out = save(files, [{ kind: 'table', columns: ['Rôle', 'Service', 'Nom'], columnsFrom: [1, null, 0], rows: [{ cells: ['Pilote', 'Études', 'Claire'], from: 0 }], from: 0 }]);
    expect(blocksOf(out)).toMatchObject([{ columns: ['Rôle', 'Service', 'Nom'], rows: [{ cells: ['Pilote', 'Études', 'Claire'] }] }]);
    const widths = [...bodyXml(out).matchAll(/<w:gridCol w:w="(\d+)"/g)].map((m) => Number(m[1]));
    expect(widths).toHaveLength(3);
    expect(Math.abs(widths.reduce((a, b) => a + b, 0) - 9000)).toBeLessThan(3);
    const one = save(files, [{ kind: 'table', columns: ['Nom'], columnsFrom: [0], rows: [{ cells: ['Claire'], from: 0 }], from: 0 }]);
    expect(blocksOf(one)).toMatchObject([{ columns: ['Nom'], rows: [{ cells: ['Claire'] }] }]);
  });

  it('colonnes incohérentes : refus', () => {
    const files = wordFile(table);
    const edit = (columnsFrom?: (number | null)[]): NativeEditBlock => ({ kind: 'table', columns: ['a', 'b', 'c'], rows: [], from: 0, ...(columnsFrom ? { columnsFrom } : {}) });
    expect(() => save(files, [edit()])).toThrow(/colonnes/);
    expect(() => save(files, [edit([0, 0, 1])])).toThrow(/déjà reprise/);
    expect(() => save(files, [edit([0, 1, 7])])).toThrow(/absente/);
  });
});

describe('comparer et fusionner', () => {
  it('un paragraphe devenu une puce, un niveau de titre changé, un lien ajouté : vus comme des modifications', () => {
    const before: NativeBlock[] = [{ kind: 'text', text: 'a', links: [], spans: [{ kind: 'text', text: 'a' }] }, { kind: 'heading', text: 'b', links: [], level: 1 }, { kind: 'text', text: 'c', links: [], spans: [{ kind: 'text', text: 'c' }] }];
    const after: NativeBlock[] = [{ ...before[0]!, role: 'bullet' } as NativeBlock, { ...before[1]!, level: 2 } as NativeBlock, { kind: 'text', text: 'c', links: [], spans: [{ kind: 'link', text: 'c', href: 'https://example.org/' }] }];
    expect(compareNativeVersions(before, after).counts).toMatchObject({ changed: 3, same: 0 });
  });

  it('modifié des deux côtés, mon texte choisi : la mise en forme de Word de la version arrivée est gardée', () => {
    const p = (t: string) => `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>${t}</w:t></w:r></w:p>`;
    const theirsFile = wordFile(p('leur texte'));
    const base = blocksOf(wordFile(p('texte')));
    const mine: NativeBlock = { kind: 'text', text: 'mon texte', align: 'center', links: [], spans: [{ kind: 'text', text: 'mon texte' }] };
    const merge = mergeNativeVersions(base, [{ from: 0, block: mine }], blocksOf(theirsFile));
    expect(merge.conflicts).toHaveLength(1);
    const result = nativeMergeEdits(merge, { [merge.conflicts[0]!]: 'mine' }, (_, from) => ({ kind: 'text', text: 'mon texte', align: 'center', ...(from === null ? {} : { from }) }));
    if (!('edits' in result)) throw new Error('choix attendu');
    expect(bodyXml(save(theirsFile, result.edits))).toBe(p('mon texte').replace('<w:t>', '<w:t xml:space="preserve">'));
  });
});
