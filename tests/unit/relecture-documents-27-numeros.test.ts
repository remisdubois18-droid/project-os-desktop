/**
 * Relecture de la version 2, documents-27 : la page numérote à la suite les éléments voisins. Quand un numéro du fichier de départ change,
 * l'écran le dit ; quand il ne change pas, rien n'est dit.
 */
import { describe, expect, it } from 'vitest';
import type { NativeBlock } from '../../src/core/contracts/api/documents-native';
import { pageHtml, pageMarkdown, pageOdtParts } from '../../src/core/documents/open-formats';
import { parseHtml } from '../../src/core/documents/page-html';
import { pageFromMarkdown, type Lost } from '../../src/core/documents/page-import';
import { odtTree } from '../../src/core/documents/page-odt';
import { pageFromTree } from '../../src/core/documents/page-tree';
import { parseXml, rootElement } from '../../src/core/documents/xml';

const web = (html: string) => pageFromTree(parseHtml(html).root, null);
const odt = (content: string) => {
  const lost: Lost = new Set();
  return pageFromTree(odtTree(rootElement(parseXml(content)), null, lost), null, lost);
};
const NS = 'xmlns:office="o" xmlns:text="t" xmlns:style="s" xmlns:xml="x"';
const STYLE = '<text:list-style style:name="N"><text:list-level-style-number text:level="1" style:num-format="1"/><text:list-level-style-number text:level="2" style:num-format="a"/></text:list-style><text:list-style style:name="Cinq"><text:list-level-style-number text:level="1" style:num-format="1" text:start-value="5"/></text:list-style>';
const lists = (body: string) => odt(`<office:document-content ${NS}><office:automatic-styles>${STYLE}</office:automatic-styles><office:body><office:text>${body}</office:text></office:body></office:document-content>`).losses;
const item = (t: string, more = '') => `<text:list-item${more}><text:p>${t}</text:p></text:list-item>`;
const list = (inner: string, more = '') => `<text:list text:style-name="N"${more}>${inner}</text:list>`;

const FOLLOWS = ['certains numéros de liste changent : la page numérote à la suite les éléments qui se suivent'];
const RESTARTS = ['une liste numérotée interrompue recommence à 1'];

describe('documents-27 — page web', () => {
  it('deux listes numérotées à la suite n’en font qu’une : dit', () => {
    const page = web('<ol><li>Un<li>Deux</ol><ol><li>Alpha<li>Beta</ol>');
    expect(page.blocks).toMatchObject(['Un', 'Deux', 'Alpha', 'Beta'].map((text) => ({ text, role: 'number' })));
    expect(page.losses).toEqual(FOLLOWS);
    expect(web('<ol><li>Un</ol><ul><li>puce</ul><ol><li>Alpha</ol>').losses).toEqual(FOLLOWS);
    expect(web('<ol><li>Un<li value="7">Sept</ol>').losses).toEqual(FOLLOWS);
  });
  it('dans un tableau, seul le texte est repris : les numéros ne sont pas en cause', () => {
    expect(web('<table><tr><th>A<th>B<tr><td><ol start="3"><li>x</ol><ol><li>y</ol><td>z</table>').losses).toEqual([expect.stringContaining('seul le texte')]);
  });
  it('numéros gardés : rien n’est dit', () => {
    for (const html of [
      '<ol><li>Un<li>Deux</ol><p>x</p><ol><li>Alpha</ol>',
      '<ol><li>Un<li>Deux</ol><ol start="3"><li>Trois</ol>',
      '<ol><li>Un<ol><li>a<li>b</ol><li>Deux<ol><li>a</ol></ol>',
      '<ul><li>x<ol><li>a</ol><li>y<ol><li>a</ol></ul>',
    ]) expect(web(html).losses, html).toEqual([]);
  });
  it('une liste qui commence plus loin recommence à 1 : dit', () => {
    expect(web('<ol><li>Un</ol><p>x</p><ol start="2"><li>Deux</ol>').losses).toEqual(RESTARTS);
    expect(web('<ol start="4"><li>Quatre</ol>').losses).toEqual(RESTARTS);
  });
});

describe('documents-27 — OpenDocument', () => {
  it('deux listes à la suite : dit ; une liste reprise là où elle s’était arrêtée : rien', () => {
    expect(lists(list(item('Un') + item('Deux')) + list(item('Alpha')))).toEqual(FOLLOWS);
    expect(lists(list(item('Un')) + list(item('Deux'), ' text:continue-numbering="true"'))).toEqual([]);
    expect(lists(list(item('Un'), ' xml:id="l1"') + list(item('Deux'), ' text:continue-list="l1"'))).toEqual([]);
  });
  it('liste reprise après un paragraphe, ou qui commence à 5 : elle recommence à 1, et c’est dit', () => {
    expect(lists(list(item('Un')) + '<text:p>x</text:p>' + list(item('Deux'), ' text:continue-numbering="true"'))).toEqual(RESTARTS);
    expect(lists('<text:list text:style-name="Cinq">' + item('Cinq') + '</text:list>')).toEqual(RESTARTS);
    expect(lists(list(item('Un')) + '<text:p>x</text:p>' + list(item('Un'), ' text:continue-numbering="true"').replace('<text:list-item>', '<text:list-item text:start-value="1">'))).toEqual([]);
  });
  it('liste dans une liste', () => {
    const inner = (t: string) => `<text:list-item><text:p>${t}</text:p><text:list>${item('a')}${item('b')}</text:list></text:list-item>`;
    expect(lists(list(inner('Un') + inner('Deux')))).toEqual([]);
  });
});

describe('documents-27 — Markdown', () => {
  it('numéros changés : dit ; gardés : rien', () => {
    expect(pageFromMarkdown('1. Un\n2. Deux\n\n1) Alpha\n').losses).toEqual(FOLLOWS);
    expect(pageFromMarkdown('- x\n\n3. Trois\n').losses).toEqual(RESTARTS);
    expect(pageFromMarkdown('1. Un\n\ntexte\n\n2. Deux\n').losses).toEqual(RESTARTS);
    for (const source of ['1. Un\n1. Deux\n1. Trois\n', '1. Un\n   1. a\n   2. b\n2. Deux\n   1. a\n', '1. Un\n\ntexte\n\n1. Alpha\n']) expect(pageFromMarkdown(source).losses, source).toEqual([]);
  });
});

it('documents-27 — deux listes d’un document Word l’une après l’autre, exportées puis reprises : dit dans les trois formats', () => {
  const n = (text: string, list: string, depth = 0): NativeBlock => ({ kind: 'text', text, links: [], spans: [{ kind: 'text', text }], role: 'number', list, ...(depth ? { depth } : {}) });
  const deep: NativeBlock = { kind: 'text', text: 'puce', links: [], spans: [{ kind: 'text', text: 'puce' }], role: 'bullet' };
  for (const blocks of [[n('Un', '1'), n('Deux', '1'), n('Alpha', '2')], [deep, n('a', '1', 1), n('b', '1', 1), n('x', '2', 1)]]) {
    expect(odt(pageOdtParts('T', blocks)[1]!.text).losses).toEqual(FOLLOWS);
    expect(web(pageHtml('T', blocks)).losses).toEqual(FOLLOWS);
    expect(pageFromMarkdown(pageMarkdown('T', blocks)).losses, pageMarkdown('T', blocks)).toEqual(FOLLOWS);
  }
});

it('documents-27 — une page écrite par Project OS puis reprise : jamais un avis faux', () => {
  let seed = 27;
  const pick = (k: number) => (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) % k;
  for (let k = 0; k < 600; k++) {
    let depth = 0;
    const blocks = Array.from({ length: 1 + pick(8) }, (_, i): NativeBlock => {
      const role = ([undefined, 'bullet', 'number', 'number', 'number', 'todo'] as const)[pick(6)];
      depth = role ? pick(Math.min(depth + 2, 4)) : 0;
      return { kind: 'text', text: `t${i}`, links: [], spans: [{ kind: 'text', text: `t${i}` }], ...(role ? { role } : {}), ...(depth ? { depth } : {}) };
    });
    const parts = pageOdtParts('T', blocks);
    expect(odt(parts[1]!.text).losses, parts[1]!.text.slice(-2000)).toEqual([]);
    expect(web(pageHtml('T', blocks)).losses, pageHtml('T', blocks)).toEqual([]);
    expect(pageFromMarkdown(pageMarkdown('T', blocks)).losses, pageMarkdown('T', blocks)).toEqual([]);
  }
});
