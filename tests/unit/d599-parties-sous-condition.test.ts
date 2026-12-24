/** D-599 — parties sous condition d'un modèle : lecture des repères, conditions, passage dans Word et dans ODF. */
import { describe, expect, it } from 'vitest';
import { inspectOdfPart, OdfRenderer } from '../../src/core/documents/odf';
import { parseSectionMarker, sectionHolds, type SectionTest } from '../../src/core/documents/sections';
import { inspectPart, Renderer, summarizeInspection, type PartInspection, type RenderModel } from '../../src/core/documents/wordml';
import { parseXml, serializeXml } from '../../src/core/documents/xml';
import { documentXml, headerXml, p } from '../fixtures/documents/docx-builder';
import { contentXml, tp } from '../fixtures/formats/odf-builder';

const model = (scalars: Record<string, string | null>, lists: Record<string, string[]> = {}): RenderModel => ({
  scalars: Object.fromEntries(Object.entries(scalars).map(([k, text]) => [k, { text, label: k }])),
  lists: Object.fromEntries(Object.entries(lists).map(([k, rows]) => [k, { label: k, rows: rows.map((r) => ({ key: r, cells: { titre: { text: r, label: 'titre' } } })) }])),
});
const word = (body: string, m: RenderModel, ...others: string[]) => {
  const r = new Renderer(m);
  const docs = [documentXml(body), ...others].map((x) => parseXml(x));
  for (const d of docs) r.renderPart(d);
  return { xml: serializeXml(docs[0]!), report: r.report };
};
/** Textes visibles, dans l'ordre. */
const texts = (xml: string) => [...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((x) => x[1]).join('|');
const problems = (body: string) => {
  const acc: PartInspection = { slots: new Map(), malformed: [] };
  inspectPart(parseXml(documentXml(body)), acc);
  const s = summarizeInspection(acc);
  return { slots: s.slots, messages: s.problems.map((x) => x.message) };
};
const tc = (inner: string) => `<w:tc>${inner}</w:tc>`;
const tr = (...cells: string[]) => `<w:tr>${cells.map(tc).join('')}</w:tr>`;
const tbl = (...rows: string[]) => `<w:tbl>${rows.join('')}</w:tbl>`;

describe('repères et conditions', () => {
  const test = (inner: string): SectionTest => {
    const m = parseSectionMarker(inner);
    if (m?.kind !== 'if') throw new Error(`pas une condition : ${inner}`);
    return m.test;
  };
  it('écritures acceptées', () => {
    expect(test(' SI  budget ')).toMatchObject({ slot: 'budget', negated: false, value: null });
    expect(test('si pas budget')).toMatchObject({ slot: 'budget', negated: true });
    expect(test('si pas')).toMatchObject({ slot: 'pas', negated: false });
    expect(test('si statut = « En cours »')).toMatchObject({ slot: 'statut', value: 'En cours', negated: false });
    expect(test('si statut ≠ Clos')).toMatchObject({ value: 'Clos', negated: true });
    expect(test('si pas risques.titre')).toMatchObject({ slot: 'risques', column: 'titre', negated: true });
    expect(test('si statut!=Clos')).toMatchObject({ value: 'Clos', negated: true });
    expect(parseSectionMarker('fin  si')).toEqual({ kind: 'end' });
    expect(parseSectionMarker('sinon')).toEqual({ kind: 'else' });
  });
  it('un nom ordinaire n’est pas un repère ; une condition fausse est dite', () => {
    for (const name of ['site', 'si', 'finsi', 'objectif', 'signature']) expect(parseSectionMarker(name)).toBeNull();
    for (const bad of ['si a b', 'si liste.colonne = X', 'si statut =', 'si pas statut = Clos', 'si a > 3']) expect(parseSectionMarker(bad)).toMatchObject({ kind: 'bad' });
  });
  it('remplie, vide, « Non », liste vide, valeur sans accents ni casse', () => {
    const signs = model({ langage: 'C++', ecart: '-5' });
    expect(sectionHolds(test('si langage = C'), signs)).toBe(false);
    expect(sectionHolds(test('si ecart = 5'), signs)).toBe(false);
    const m = model({ a: 'x', vide: null, blanc: '  ', non: 'Non', zero: '0', etat: 'À revoir' }, { risques: ['R1'], aucune: [] });
    const holds = (inner: string) => sectionHolds(test(inner), m);
    expect(['si a', 'si zero', 'si risques', 'si pas vide', 'si etat = a revoir', 'si etat ≠ clos', 'si vide ≠ clos'].map(holds)).toEqual(Array(7).fill(true));
    expect(['si vide', 'si blanc', 'si non', 'si aucune', 'si inconnu', 'si pas a', 'si etat = clos'].map(holds)).toEqual(Array(7).fill(false));
  });
});

describe('Word', () => {
  const body = [p('Avant'), p('{{si budget}}'), p('Budget : {{budget}}'), p('{{sinon}}'), p('Sans budget, voir {{contact}}'), p('{{fin si}}'), p('Après')].join('');
  it('la partie remplie paraît, l’autre non, et les repères disparaissent', () => {
    const yes = word(body, model({ budget: '12 k€', contact: null }));
    expect(texts(yes.xml)).toBe('Avant|Budget : |12 k€|Après');
    expect(yes.report).toMatchObject({ missing: [], leftover: [], parts: [{ condition: 'si budget', shown: true }], hidden: ['contact'] });
    const no = word(body, model({ budget: null, contact: 'Dana' }));
    expect(texts(no.xml)).toBe('Avant|Sans budget, voir |Dana|Après');
    // Une valeur absente d'une partie cachée n'est pas signalée comme manquante.
    expect(no.report).toMatchObject({ missing: [], leftover: [], hidden: ['budget'] });
  });
  it('un emplacement montré ailleurs, même dans l’en-tête, n’est pas caché', () => {
    expect(word(body, model({ budget: null, contact: 'Dana' }), headerXml('{{budget}}')).report.hidden).toEqual([]);
  });
  it('sans condition, rien ne change au compte rendu', () => {
    expect(word(p('{{budget}}'), model({ budget: '1' })).report).toEqual({ filled: ['budget'], missing: [], unbound: [], leftover: [] });
  });
  it('conditions imbriquées : celle d’une partie cachée n’est pas évaluée', () => {
    const nested = [p('{{si a}}'), p('A'), p('{{si b}}'), p('B'), p('{{fin si}}'), p('{{fin si}}'), p('Z')].join('');
    expect(texts(word(nested, model({ a: '1', b: '1' })).xml)).toBe('A|B|Z');
    expect(texts(word(nested, model({ a: '1', b: null })).xml)).toBe('A|Z');
    const hidden = word(nested, model({ a: null, b: '1' }));
    expect(texts(hidden.xml)).toBe('Z');
    expect(hidden.report.parts).toEqual([{ condition: 'si a', shown: false }]);
  });
  it('tableau entier, puis lignes d’un tableau ; un tableau vidé part', () => {
    const table = [p('{{si risques}}'), tbl(tr(p('{{risques.titre}}'))), p('{{fin si}}')].join('');
    expect(texts(word(table, model({}, { risques: ['R1', 'R2'] })).xml)).toBe('R1|R2');
    const none = word(table, model({}, { risques: [] }));
    expect(none.xml).not.toContain('w:tbl');
    expect(none.report.hidden).toEqual(['risques', 'risques.titre']);
    const rows = tbl(tr(p('Titre'), p('x')), tr(p('{{si a}}'), p('')), tr(p('A'), p('{{a}}')), tr(p('{{fin si}}'), p('')));
    expect(texts(word(rows, model({ a: '1' })).xml)).toBe('Titre|x|A|1');
    expect(texts(word(rows, model({ a: null })).xml)).toBe('Titre|x');
    const only = tbl(tr(p('{{si a}}')), tr(p('A')), tr(p('{{fin si}}')));
    expect(word(p('x') + only, model({ a: null })).xml).not.toContain('w:tbl');
  });
  it('le fichier reste valable : cellule jamais vide, tableaux jamais collés, saut de section et signet gardés', () => {
    const cell = tbl(tr(p('{{si a}}') + p('A') + p('{{fin si}}'), p('B')));
    expect(word(cell, model({ a: null })).xml).toContain('<w:tc><w:p/></w:tc>');
    const between = tbl(tr(p('1'))) + p('{{si a}}') + p('A') + p('{{fin si}}') + tbl(tr(p('2')));
    expect(word(between, model({ a: null })).xml).toContain('</w:tbl><w:p/><w:tbl>');
    const section = p('{{si a}}') + '<w:p><w:pPr><w:sectPr><w:pgSz w:w="1"/></w:sectPr></w:pPr><w:bookmarkStart w:id="7" w:name="s"/><w:r><w:t>A</w:t></w:r></w:p>' + p('{{fin si}}') + '<w:p><w:bookmarkEnd w:id="7"/></w:p>';
    const xml = word(section, model({ a: null })).xml;
    expect(xml).toContain('<w:pgSz w:w="1"/>');
    expect(xml.match(/bookmarkStart/g)).toHaveLength(1);
    expect(texts(xml)).toBe('');
  });
  it('contrôles de contenu : leurs lignes comptent, et ils ne restent jamais vides', () => {
    const sdt = (inner: string) => `<w:sdt><w:sdtPr/><w:sdtContent>${inner}</w:sdtContent></w:sdt>`;
    const cut = [tr(p('{{si a}}')), tr(p('A')), tr(p('{{fin si}}'))].join('');
    const m = model({ a: null });
    // Une ligne gardée dans un contrôle suffit à garder le tableau.
    expect(texts(word(tbl(cut, sdt(tr(p('Gardée')))), m).xml)).toBe('Gardée');
    expect(word(tbl(sdt(cut)), m).xml).not.toMatch(/w:tbl|w:sdt/);
    expect(word(tbl(tr(p('x')), sdt(cut)), m).xml).toContain('<w:tbl><w:tr><w:tc>');
    // Cellule ou en-tête faits d'un seul contrôle.
    expect(word(tbl(tr(sdt(p('{{si a}}') + p('A') + p('{{fin si}}')))), m).xml).toContain('<w:sdtContent><w:p/></w:sdtContent>');
    // Un tableau entier dans un contrôle à côté d'un texte : le texte reste.
    expect(texts(word(sdt(p('Texte') + tbl(cut)), m).xml)).toBe('Texte');
  });
  it('un repère qui porte un champ, un saut de page ou une note est refusé, et rien n’est perdu', () => {
    for (const run of ['<w:fldChar w:fldCharType="end"/>', '<w:br w:type="page"/>', '<w:footnoteReference w:id="2"/>']) {
      const xml = `<w:p><w:r>${run}</w:r><w:r><w:t>{{si a}}</w:t></w:r></w:p>` + p('A') + p('{{fin si}}');
      expect(problems(xml).messages.join()).toContain('« {{si a}} » doit être seul sur sa ligne, sans image, saut de page');
      expect(word(xml, model({ a: null })).xml).toContain(run);
    }
  });
  it('la note appelée par une partie cachée est vidée, ni remplie ni signalée', () => {
    const notes = '<w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:footnote w:id="2">' + p('Source {{x}}') + '</w:footnote><w:footnote w:id="3">' + p('Autre {{y}}') + '</w:footnote></w:footnotes>';
    const call = (id: number) => `<w:p><w:r><w:t>T</w:t><w:footnoteReference w:id="${id}"/></w:r></w:p>`;
    const r = word(p('{{si a}}') + call(2) + p('{{fin si}}') + call(3), model({ a: null, x: null, y: null }), notes);
    expect(r.report.missing.map((m) => m.slot)).toEqual(['y']);
    expect(r.report.hidden).toEqual(['a', 'x']);
  });
  it('saut de section dans un contrôle caché, tableaux séparés par un seul signet', () => {
    const inner = '<w:sdt><w:sdtContent><w:p><w:pPr><w:sectPr><w:pgSz w:w="1"/></w:sectPr></w:pPr></w:p></w:sdtContent></w:sdt>';
    expect(word(p('{{si a}}') + inner + p('{{fin si}}'), model({ a: null })).xml).toContain('<w:pgSz w:w="1"/>');
    const mark = tbl(tr(p('1'))) + p('{{si a}}') + '<w:p><w:bookmarkStart w:id="7" w:name="s"/></w:p>' + p('{{fin si}}') + tbl(tr(p('2') + '<w:p><w:bookmarkEnd w:id="7"/></w:p>'));
    expect(word(mark, model({ a: null })).xml).toMatch(/<\/w:tbl><w:bookmarkStart[^>]*\/><w:p\/><w:tbl>/);
  });
  it('gros fichiers : signets et repères par milliers, sans calcul qui s’emballe ni arrêt', () => {
    const marks = Array.from({ length: 20_000 }, (_, i) => `<w:p><w:bookmarkStart w:id="${i}" w:name="b${i}"/></w:p>`).join('');
    const start = performance.now();
    word(p('{{si a}}') + marks + p('{{fin si}}'), model({ a: null }));
    expect(problems(p('{{fin si}}').repeat(150_000)).messages).toHaveLength(1);
    expect(problems(p('{{si a}}').repeat(2_000) + p('{{fin si}}').repeat(2_000)).messages).toEqual([expect.stringContaining('50 au plus')]);
    expect(performance.now() - start).toBeLessThan(30_000);
  });
  it('repères coupés par Word en plusieurs morceaux', () => {
    const split = '<w:p><w:pPr><w:jc w:val="left"/></w:pPr><w:r><w:t>{{si </w:t></w:r><w:proofErr w:type="spellStart"/><w:r><w:t>a}}</w:t></w:r></w:p>';
    expect(texts(word(split + p('A') + p('{{fin si}}'), model({ a: null })).xml)).toBe('');
  });
  it('inspection : la donnée de la condition est un champ à relier, liste ou simple', () => {
    const r = problems([p('{{si urgent}}'), p('Vite'), p('{{fin si}}'), p('{{si risques}}'), tbl(tr(p('{{risques.titre}}'))), p('{{fin si}}')].join(''));
    expect(r.messages).toEqual([]);
    expect(r.slots).toEqual([{ slot: 'risques', kind: 'list', columns: ['titre'], occurrences: 2 }, { slot: 'urgent', kind: 'scalar', columns: [], occurrences: 1 }]);
  });
  it('une liste qui n’est nulle part ailleurs se dit avec une colonne ; elle ne se compare pas à une valeur', () => {
    const r = problems(p('{{si pas risques.titre}}') + p('Aucun') + p('{{fin si}}'));
    expect(r).toEqual({ messages: [], slots: [{ slot: 'risques', kind: 'list', columns: ['titre'], occurrences: 1 }] });
    expect(texts(word(p('{{si pas risques.titre}}') + p('Aucun') + p('{{fin si}}'), model({}, { risques: [] })).xml)).toBe('Aucun');
    expect(problems(p('{{si risques = X}}') + tbl(tr(p('{{risques.titre}}'))) + p('{{fin si}}')).messages).toEqual([expect.stringContaining('compare une liste')]);
  });
  it('repères mal posés : dits à l’import, laissés visibles au rendu', () => {
    expect(problems(p('{{si a}}') + p('A')).messages).toEqual([expect.stringContaining('n’est pas fermée')]);
    expect(problems(p('{{fin si}}')).messages).toEqual([expect.stringContaining('n’a pas de {{si …}}')]);
    expect(problems(p('Texte {{si a}} suite {{fin si}}')).messages).toEqual([expect.stringContaining('« {{si a}} » doit être seul'), expect.stringContaining('« {{fin si}} » doit être seul')]);
    expect(problems(p('{{si a > 3}}') + p('{{fin si}}')).messages[0]).toContain('Condition non comprise');
    expect(problems(p('{{si a}}') + p('{{sinon}}') + p('{{sinon}}') + p('{{fin si}}')).messages).toEqual([expect.stringContaining('deux {{sinon}}')]);
    expect(problems(p('{{si a}}') + p('{{sinon}} B') + p('{{fin si}}')).messages[0]).toContain('« {{sinon}} » doit être seul');
    expect(problems(tbl(tr(p('{{si a}}') + p('x'), p('{{fin si}}') + p('y')))).messages).toHaveLength(2);
    const field = '<w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r></w:p>';
    expect(problems(p('{{si a}}') + field + p('{{fin si}}')).messages).toEqual([expect.stringContaining('un champ Word')]);
    const open = word(p('{{si a}}') + p('A {{a}}'), model({ a: '1' }));
    expect(open.report.leftover).toEqual(['{{si a}}']);
    expect(texts(open.xml)).toContain('A |1');
  });
  it('« sinon » hors d’une partie reste un champ ordinaire', () => {
    expect(problems(p('{{sinon}}'))).toMatchObject({ messages: [], slots: [{ slot: 'sinon', kind: 'scalar' }] });
  });
});

describe('ODF', () => {
  const body = tp('Avant') + tp('{{si budget}}') + tp('Budget {{budget}}') + tp('{{sinon}}') + tp('Rien') + tp('{{fin si}}');
  const odt = (xml: string, m: RenderModel) => {
    const doc = parseXml(contentXml(xml));
    const r = new OdfRenderer(m, undefined, true, true);
    r.renderPart(doc);
    return { xml: serializeXml(doc), report: r.report };
  };
  it('même règle dans un texte', () => {
    expect(odt(body, model({ budget: '5' })).xml).not.toMatch(/Rien|\{\{/);
    const no = odt(body, model({ budget: null }));
    expect(no.xml).toContain('Rien');
    expect(no.xml).not.toContain('Budget');
    expect(no.report).toMatchObject({ missing: [], hidden: ['budget'], leftover: [] });
  });
  const inspect = (xml: string, text: boolean) => {
    const acc: PartInspection = { slots: new Map(), malformed: [] };
    inspectOdfPart(parseXml(contentXml(xml)), acc, text);
    return summarizeInspection(acc).problems.map((x) => x.message);
  };
  it('classeur et présentation : la limite est dite', () => {
    expect(inspect(body, true)).toEqual([]);
    expect(inspect(body, false)).toEqual([expect.stringContaining('n’est possible que dans un modèle Word')]);
  });
  it('changement de page porté par un paragraphe retiré : gardé ; saut de page sur un repère : refusé', () => {
    const styles = '<office:automatic-styles><style:style style:name="PM" style:family="paragraph" style:master-page-name="Garde"/><style:style style:name="PB" style:family="paragraph"><style:paragraph-properties fo:break-before="page"/></style:style></office:automatic-styles>';
    const withStyles = (x: string) => contentXml(x).replace('<office:body>', styles + '<office:body>');
    const doc = parseXml(withStyles('<text:p text:style-name="PM">{{si a}}</text:p>' + tp('A') + tp('{{fin si}}')));
    new OdfRenderer(model({ a: '1' }), undefined, true, true).renderPart(doc);
    expect(serializeXml(doc)).toContain('<text:p text:style-name="PM"/>');
    const acc: PartInspection = { slots: new Map(), malformed: [] };
    inspectOdfPart(parseXml(withStyles('<text:p text:style-name="PB">{{si a}}</text:p>' + tp('A') + tp('{{fin si}}'))), acc, true);
    expect(summarizeInspection(acc).problems.map((x) => x.message).join()).toContain('doit être seul');
  });
  it('un signet qui sort de la partie est signalé', () => {
    expect(inspect(tp('{{si a}}') + tp('<text:bookmark-start text:name="s"/>A') + tp('{{fin si}}') + tp('<text:bookmark-end text:name="s"/>'), true)).toEqual([expect.stringContaining('un signet')]);
  });
});
