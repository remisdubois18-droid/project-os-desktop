/**
 * D-882 et D-883 — ce qui s'écrit pour une donnée vide, titres repris en haut de chaque page, montants d'une même colonne, frise étroite.
 * Noyau seul : le rendu de chaque format sur un petit document.
 */
import { describe, expect, it } from 'vitest';
import { isDashMarker, isMissingMarker, missingMarker } from '../../src/core/documents/missing-marker';
import { OdfRenderer, readOdfControls } from '../../src/core/documents/odf';
import { extractText, Renderer, readControls, type RenderCell, type RenderModel } from '../../src/core/documents/wordml';
import { parseXml, rootElement, elements, serializeXml } from '../../src/core/documents/xml';
import { fitToWidth, withPrintTitles } from '../../src/core/spreadsheets/print-setup';
import { timelineRoom, timelineShapes } from '../../src/core/presentations/timeline';
import { printHtml } from '../../src/core/documents/print-html';
import { buildRenderModel, type DataContext } from '../../src/core/documents/sources';
import type { Item, Project } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { sampleProcedure } from '../fixtures/schemas/models';

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const p = (text: string) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`;
const tr = (cells: string[], props = '') => `<w:tr>${props}${cells.map((c) => `<w:tc>${p(c)}</w:tc>`).join('')}</w:tr>`;
const body = (inside: string, root = 'w:document') => (root === 'w:document' ? `<w:document ${W}><w:body>${inside}</w:body></w:document>` : `<${root} ${W}>${inside}</${root}>`);
const vide = (empty?: RenderCell['empty']): RenderCell => ({ text: null, label: 'Échéance', ...(empty ? { empty } : {}) });
const model = (cell: RenderCell, scalar = vide()): RenderModel => ({ scalars: { date: scalar }, lists: { a: { label: 'Actions', rows: [1, 2].map((n) => ({ key: `A-${n}`, cells: { t: { text: `Tâche ${n}`, label: 'Titre' }, e: cell } })) } } });
const word = (xml: string, m: RenderModel) => {
  const doc = parseXml(xml);
  const r = new Renderer(m);
  r.renderPart(doc);
  return { doc, xml: serializeXml(doc), report: r.report };
};
const titled = body(`<w:tbl>${tr(['Titre', 'Échéance'])}${tr(['{{a.t}}', '{{a.e}}'])}</w:tbl>`);

describe('D-882 — donnée vide', () => {
  it('tiret : reconnu comme un repère, jamais compté comme à compléter', () => {
    const dash = word(titled, model(vide('dash')));
    const read = readControls(dash.doc).filter((c) => c.tag.endsWith('.e'));
    expect(read.map((c) => [isDashMarker(c.raw), isMissingMarker(c.raw), c.text])).toEqual([[true, true, null], [true, true, null]]);
    expect(dash.xml).not.toContain('w:highlight');
    expect(isMissingMarker('—')).toBe(false);
  });
  it('rien : case vide, toujours reliée, dite au compte rendu', () => {
    const blank = word(titled, model(vide('blank')));
    expect(extractText(blank.doc)).not.toContain('compléter');
    expect(readControls(blank.doc).filter((c) => c.tag.endsWith('.e')).map((c) => c.raw)).toEqual(['', '']);
    expect(blank.report.missing).toHaveLength(2);
  });
  it('« À compléter » garde son surlignage', () => {
    expect(word(titled, model(vide('mark'))).xml.match(/w:highlight/g)).toHaveLength(2);
  });
  it('en-tête : rien sans choix, sinon le choix ; corps : « À compléter » sans choix', () => {
    const page = (scalar: RenderCell, root: string) => extractText(word(body(p('Au {{date}}'), root), model(vide(), scalar)).doc);
    expect(page(vide(), 'w:hdr').trim()).toBe('Au');
    expect(page(vide(), 'w:ftr').trim()).toBe('Au');
    expect(page(vide('mark'), 'w:hdr')).toContain(missingMarker('Échéance'));
    expect(page(vide(), 'w:document')).toContain(missingMarker('Échéance'));
  });
  it('OpenDocument : un signet réduit à un point par LibreOffice reste une valeur vide', () => {
    const odt = '<office:document-content xmlns:office="o" xmlns:text="t"><office:body><office:text><text:p>Au {{date}}</text:p></office:text></office:body></office:document-content>';
    const doc = parseXml(odt);
    new OdfRenderer(model(vide(), vide('blank'))).renderPart(doc);
    expect(readOdfControls(doc).map((c) => [c.tag, c.raw])).toEqual([['pos:date', '']]);
    const joined = serializeXml(doc).replace(/<text:bookmark-start text:name="([^"]*)"\/><text:bookmark-end text:name="\1"\/>/, '<text:bookmark text:name="$1"/>');
    expect(joined).toContain('<text:bookmark ');
    expect(readOdfControls(parseXml(joined)).map((c) => [c.tag, c.raw])).toEqual([['pos:date', '']]);
  });
});

describe('D-883 — titres répétés', () => {
  const rows = (xml: string) => elements(elements(elements(rootElement(parseXml(xml)))[0]!)[0]!, 'w:tr').map((r) => [/w:cantSplit/.test(JSON.stringify(r)), /w:tblHeader/.test(JSON.stringify(r))]);
  it('Word : les titres reviennent, les lignes ne se coupent plus', () => {
    expect(rows(word(titled, model(vide())).xml)).toEqual([[true, true], [true, false], [true, false]]);
  });
  it('un réglage du modèle reste, même éteint ; un formulaire au-dessus de la liste ne se répète pas', () => {
    const off = body(`<w:tbl>${tr(['Titre', 'Échéance'], '<w:trPr><w:tblHeader w:val="0"/></w:trPr>')}${tr(['{{a.t}}', '{{a.e}}'])}</w:tbl>`);
    expect(word(off, model(vide())).xml.match(/w:tblHeader/g)).toHaveLength(1);
    const form = body(`<w:tbl>${[1, 2, 3].map((n) => tr([`Champ ${n}`, ''])).join('')}${tr(['{{a.t}}', '{{a.e}}'])}</w:tbl>`);
    expect(word(form, model(vide())).xml).not.toContain('w:tblHeader');
  });
  it('Excel : largeur ajustée, sauf échelle ou sauts de page choisis', () => {
    const sheet = (inside: string, before = '') => `<worksheet>${before}<sheetData/>${inside}</worksheet>`;
    expect(fitToWidth(sheet('<drawing r:id="r"/>'))).toBe('<worksheet><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetData/><pageSetup fitToHeight="0"/><drawing r:id="r"/></worksheet>');
    expect(fitToWidth(sheet('<pageSetup orientation="landscape"/>', '<sheetPr><tabColor/></sheetPr>'))).toBe('<worksheet><sheetPr><tabColor/><pageSetUpPr fitToPage="1"/></sheetPr><sheetData/><pageSetup orientation="landscape" fitToHeight="0"/></worksheet>');
    for (const kept of [sheet('<pageSetup scale="80"/>'), sheet('<rowBreaks/>')]) expect(fitToWidth(kept)).toBe(kept);
  });
  it('Excel : ligne de titres nommée pour sa feuille, apostrophe doublée ; celle du modèle reste', () => {
    const book = (names: string) => `<workbook><sheets><sheet name="Suivi"/><sheet name="Plan d'action"/></sheets><definedNames>${names}</definedNames></workbook>`;
    expect(withPrintTitles(book(''), new Map([["Plan d'action", 3]]))).toContain(`<definedName name="_xlnm.Print_Titles" localSheetId="1">'Plan d''action'!$3:$3</definedName>`);
    const own = book('<definedName name="_xlnm.Print_Titles" localSheetId="1">x</definedName>');
    expect(withPrintTitles(own, new Map([["Plan d'action", 3]]))).toBe(own);
  });
});

describe('SD-14 — frise dans un bloc étroit', () => {
  const item = (w: number) => {
    const xml = timelineShapes(1, { kind: 'timeline', x: 0, y: 0, w: 1, h: 1, label: '{{a.t}}', date: '{{a.d}}' }, { x: 0, y: 0, w, h: 2_000_000 });
    const groups = elements(rootElement(parseXml(`<r xmlns:p="p" xmlns:a="a">${xml}</r>`)));
    return elements(groups[0]!, 'p:grpSp')[0]!;
  };
  const date = [{ signs: 10, size: 14 }];
  it('moins de repères plutôt que des dates coupées ; douze sur toute la largeur', () => {
    expect(timelineRoom(item(10_972_800), 12, date).max).toBe(12);
    const narrow = timelineRoom(item(4_000_000), 12, date);
    expect(narrow.max).toBeLessThan(8);
    expect(10 * 14 * narrow.scale * 0.6).toBeLessThanOrEqual(4_000_000 / 12_700 / narrow.max);
  });
  it('peu de repères : le texte garde sa taille ; un mot démesuré ne vide pas la frise', () => {
    expect(timelineRoom(item(10_972_800), 3, date)).toEqual({ max: 3, scale: 1 });
    expect(timelineRoom(item(10_972_800), 12, [{ signs: 400, size: 14 }]).max).toBeGreaterThan(8);
  });
});

it('SD-16 — impression d’un schéma : dessin borné en hauteur, plan écrit au choix', () => {
  const print = (plan?: boolean) => printHtml({ title: 'T', tables: [], figures: [{ model: sampleProcedure(), ...(plan === undefined ? {} : { plan }) }], footer: 'F', orientation: 'landscape' });
  expect(print()).toContain('max-height: 130mm');
  expect(print()).toContain('Début : Réception de la demande');
  expect(print(false)).not.toContain('Début : Réception de la demande');
  expect(print(false)).toContain('Réception');
});

describe('SD-14 — montants d’une même colonne', () => {
  const lines = (amounts: (number | undefined)[], decimals?: number) => {
    const def = { name: 'M', version: '1.0.0', phases: [], workflows: [], objectTypes: [{ key: 'depense', label: 'Dépense', plural: 'Dépenses', fields: [{ key: 'm', label: 'Montant', type: 'number', format: 'amount', ...(decimals === undefined ? {} : { decimals }) }] }] } as unknown as MethodDefinition;
    const items = amounts.map((m, i) => ({ id: `i${i}`, typeKey: 'depense', ref: `D-${i}`, title: 'T', state: 'x', fields: m === undefined ? {} : { m }, deletedAt: null }) as unknown as Item);
    const ctx = { def, project: {} as Project, methodName: 'M', doc: null, docType: def.objectTypes[0], items, generation: { date: '2026-12-07', author: 'A', version: 1 } } as unknown as DataContext;
    const built = buildRenderModel([{ slot: 'l', kind: 'list', typeKey: 'depense', label: 'L', filter: 'all', columns: [{ column: 'm', source: 'fields.m', label: 'Montant' }] }], ctx);
    return built.model.lists.l!.rows.map((r) => r.cells.m!.text?.replace(/[\u00a0\u202f]/g, ' ') ?? null);
  };
  it('un seul montant a des centimes : tous en montrent ; sinon aucun ; un réglage de la méthode reste', () => {
    expect(lines([120, 9.49, undefined])).toEqual(['120,00 €', '9,49 €', null]);
    expect(lines([120, 9])).toEqual(['120 €', '9 €']);
    expect(lines([120, 9.49], 0)).toEqual(['120 €', '9 €']);
  });
});
