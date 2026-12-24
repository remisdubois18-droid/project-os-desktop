/**
 * Relecture de la version 2, documents-28 : « ☐ », « ☑ » et « ☒ » en tête de paragraphe sont des cases ; un paragraphe mis en forme à la main dans
 * un texte OpenDocument est reconnu par son aspect, comme dans un fichier Word, et ce qui ne l'est pas est dit.
 */
import { describe, expect, it } from 'vitest';
import { parseHtml } from '../../src/core/documents/page-html';
import type { Lost } from '../../src/core/documents/page-import';
import { odtTree } from '../../src/core/documents/page-odt';
import { pageFromTree } from '../../src/core/documents/page-tree';
import { parseXml, rootElement } from '../../src/core/documents/xml';

const web = (html: string) => pageFromTree(parseHtml(html).root, null);
const NS = 'xmlns:office="o" xmlns:text="t" xmlns:table="b" xmlns:style="s" xmlns:fo="f" xmlns:svg="v"';
const style = (name: string, paragraph: string, text = '') => `<style:style style:name="${name}" style:family="paragraph"><style:paragraph-properties ${paragraph}/><style:text-properties ${text}/></style:style>`;
const span = (name: string, text: string) => `<style:style style:name="${name}" style:family="text"><style:text-properties ${text}/></style:style>`;
const STYLES = [
  style('Cadre', 'fo:background-color="#eef2ff"'), style('Blanc', 'fo:background-color="#FFFFFF"'), style('Filet', 'fo:border-left="1pt solid #aaaaaa" fo:border-right="none"'), style('Autour', 'fo:border="1pt solid #aaaaaa"'),
  style('Trait', 'fo:border="none" fo:border-bottom="1pt solid #aaaaaa"'), style('Retrait', 'fo:margin-left="1.27cm"'), style('Gros', '', 'fo:font-size="18pt" fo:font-weight="bold"'), style('Machine', '', 'style:font-name="Mono"'),
  span('Grand', 'fo:font-size="16pt" fo:font-weight="bold"'), span('Code', 'fo:font-family="Consolas, monospace"'),
].join('');
const odt = (body: string) => {
  const lost: Lost = new Set();
  const root = rootElement(parseXml(`<office:document-content ${NS}><office:font-face-decls><style:font-face style:name="Mono" svg:font-family="Inconnue" style:font-pitch="fixed"/></office:font-face-decls><office:automatic-styles>${STYLES}</office:automatic-styles><office:body><office:text>${body}</office:text></office:body></office:document-content>`));
  return pageFromTree(odtTree(root, null, lost), null, lost);
};
const p = (text: string, name?: string) => `<text:p${name ? ` text:style-name="${name}"` : ''}>${text}</text:p>`;
const seen = (page: ReturnType<typeof web>) => page.blocks.map((b) => (b.kind === 'text' ? [b.role ?? 'texte', b.depth ?? 0, b.text] : b.kind === 'table' ? b.rows.map((r) => r.cells) : [b.kind]));
const FONT = 'la taille et la police des caractères ne sont pas reprises';

describe('documents-28 — cases', () => {
  it('en tête de paragraphe : une case, dans une page web comme dans un texte OpenDocument', () => {
    expect(seen(web('<p>☐ À faire</p><p>☑&nbsp;Vu</p><p>☒ <b>Fait</b></p><p><input type="checkbox" checked> Lu</p>'))).toEqual([['todo', 0, 'À faire'], ['done', 0, 'Vu'], ['done', 0, 'Fait'], ['done', 0, 'Lu']]);
    expect(seen(odt(p('☐ À faire') + p('☑<text:tab/>Vu') + p('☒ Fait', 'Retrait') + p('☐<text:tab/>Suite', 'Retrait')))).toEqual([['todo', 0, 'À faire'], ['done', 0, 'Vu'], ['done', 1, 'Fait'], ['todo', 1, 'Suite']]);
  });
  it('plusieurs cases sur une ligne, un signe seul, une case dans un tableau ou une citation : le texte reste entier', () => {
    for (const read of [(t: string) => web(`<p>${t}</p>`), (t: string) => odt(p(t))]) for (const t of ['☐ Oui ☐ Non', '☐', 'Coché : ☒ oui']) expect(seen(read(t))).toEqual([['texte', 0, t]]);
    expect(seen(web('<table><tr><th>A<th>B<tr><td>☐ x<td><ul><li>☒ y</ul></table><blockquote>☐ z</blockquote>'))).toEqual([[['☐ x', '☒ y']], ['quote', 0, '☐ z']]);
  });
});

describe('documents-28 — aspect d’un paragraphe OpenDocument', () => {
  it('fond ou cadre, filet à gauche, trait : encadré, citation, code, séparation ; un fond blanc ne dit rien, un trait perdu est dit', () => {
    const page = odt(p('intro') + p('a', 'Cadre') + p('b', 'Filet') + p('<text:span text:style-name="Code">c</text:span>', 'Cadre') + p('', 'Trait') + p('d', 'Blanc') + p('e', 'Autour') + p('f', 'Trait'));
    expect(seen(page)).toEqual([['texte', 0, 'intro'], ['callout', 0, 'a'], ['quote', 0, 'b'], ['code', 0, 'c'], ['divider'], ['texte', 0, 'd'], ['callout', 0, 'e'], ['texte', 0, 'f']]);
    expect(page.losses).toEqual(['les traits placés autour d’un paragraphe ne sont pas repris']);
  });
  it('titre écrit à la main, en gras et en grand : celui de la page s’il vient en premier ; ailleurs, la perte est dite', () => {
    const page = odt(p('') + p('<text:span text:style-name="Grand">Guide</text:span>') + p('suite'));
    expect([page.title, seen(page), page.losses]).toEqual(['Guide', [['texte', 0, 'suite']], []]);
    expect(odt(p('Guide', 'Gros') + p('suite')).title).toBe('Guide');
    const later = odt(p('intro') + p('Partie', 'Gros'));
    expect([later.title, seen(later), later.losses]).toEqual([null, [['texte', 0, 'intro'], ['texte', 0, 'Partie']], [FONT]]);
  });
  it('police à chasse fixe sans fond : le texte est repris, la police est dite perdue', () => {
    expect(odt(p('x = 1', 'Machine')).losses).toEqual([FONT]);
    expect(odt(p('Lancer <text:span text:style-name="Code">npm</text:span>.')).losses).toEqual([FONT]);
    expect(odt(p('Bonjour')).losses).toEqual([]);
  });
});
