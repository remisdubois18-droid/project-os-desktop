/** D-609 — partir d'une page web ou d'un texte OpenDocument : balises, tableaux, listes, pertes dites, fichiers piégés. */
import { describe, expect, it } from 'vitest';
import type { NativeBlock, NativeEditBlock } from '../../src/core/contracts/api/documents-native';
import { pageHtml, pageOdtParts } from '../../src/core/documents/open-formats';
import { decodeEntities, parseHtml } from '../../src/core/documents/page-html';
import type { Lost } from '../../src/core/documents/page-import';
import { odtTree } from '../../src/core/documents/page-odt';
import { pageFromTree } from '../../src/core/documents/page-tree';
import { joinSpans, spanOf } from '../../src/core/documents/native-spans';
import { parseXml, rootElement } from '../../src/core/documents/xml';

const web = (html: string) => {
  const { root, title } = parseHtml(html);
  return pageFromTree(root, title);
};
const odt = (content: string, styles?: string) => {
  const lost: Lost = new Set();
  return pageFromTree(odtTree(rootElement(parseXml(content)), styles ? rootElement(parseXml(styles)) : null, lost), null, lost);
};
const NS = 'xmlns:office="o" xmlns:text="t" xmlns:table="b" xmlns:style="s" xmlns:fo="f" xmlns:draw="d" xmlns:svg="v" xmlns:xlink="x"';
const odtBody = (body: string, automatic = '') => odt(`<office:document-content ${NS}><office:automatic-styles>${automatic}</office:automatic-styles><office:body><office:text>${body}</office:text></office:body></office:document-content>`);
const texts = (blocks: readonly NativeEditBlock[]) => blocks.map((b) => ('text' in b ? b.text : b.kind));
const text = (t: string, more: object = {}): NativeBlock => ({ kind: 'text', text: t, links: [], spans: t ? [{ kind: 'text', text: t }] : [], ...more }) as NativeBlock;
const asEdit = (b: NativeBlock): NativeEditBlock => {
  if (b.kind === 'table') return { kind: 'table', columns: b.columns, rows: b.rows.map((r) => ({ cells: r.cells })) };
  const { links: _l, ...rest } = b as Extract<NativeBlock, { kind: 'text' }>;
  return rest as NativeEditBlock;
};

const PAGE: NativeBlock[] = [
  { kind: 'heading', text: 'Étapes & suite', links: [], level: 1 },
  { kind: 'text', text: 'Un mot gras puis un lien\nsuite', links: [], spans: [spanOf('Un ', []), spanOf('mot gras', ['strong', 'u']), spanOf(' puis ', ['em']), spanOf('un lien', [], 'https://exemple.org/a?b=1&c=2'), spanOf('\nsuite', [])] },
  { kind: 'heading', text: 'Listes', links: [], level: 2 },
  text('a', { role: 'bullet' }),
  text('b', { role: 'number', depth: 1 }),
  text('c', { role: 'number', depth: 1 }),
  text('d', { role: 'bullet' }),
  text('à faire', { role: 'todo' }),
  text('fait', { role: 'done', depth: 1 }),
  text('citation', { role: 'quote' }),
  text('encadré', { role: 'callout' }),
  text('x = 1;\n  y  = 2;', { role: 'code' }),
  { kind: 'divider' },
  { kind: 'table', columns: ['Lieu', 'Heure'], rows: [{ cells: ['Hall', '9 h'], links: [[], []] }, { cells: ['', 'midi\nou 13 h'], links: [[], []] }] },
  { kind: 'divider', page: true },
  text('Fin'),
];

describe('aller et retour', () => {
  it('page web écrite par Project OS', () => {
    const page = web(pageHtml('Guide', PAGE));
    expect(page.title).toBe('Guide');
    expect(page.blocks).toEqual(PAGE.map(asEdit));
    expect(page.losses).toEqual([]);
  });
  it('OpenDocument écrit par Project OS', () => {
    const parts = pageOdtParts('Guide', PAGE);
    const page = odt(parts.find((p) => p.name === 'content.xml')!.text, parts.find((p) => p.name === 'styles.xml')!.text);
    expect(page.title).toBe('Guide');
    expect(page.blocks).toEqual(PAGE.map(asEdit));
    expect(page.losses).toEqual([]);
  });
  it('pages tirées au hasard, dans les deux formats', () => {
    let seed = 609;
    const pick = (k: number) => (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) % k;
    const words = ['mot', 'à', '<b>', '&amp;', '"', 'C#', '1.', '-', '>', '\u00a0x'];
    for (let k = 0; k < 1500; k++) {
      const blocks = Array.from({ length: 1 + pick(5) }, (): NativeBlock => {
        const spans = joinSpans(Array.from({ length: 1 + pick(4) }, () => spanOf(Array.from({ length: 1 + pick(3) }, () => words[pick(words.length)]).join(pick(2) ? ' ' : ''), (['strong', 'em', 'u', 's'] as const).filter(() => pick(4) === 0), pick(6) === 0 ? 'https://exemple.org/x' : undefined)));
        const role = ([undefined, 'bullet', 'number', 'todo', 'done', 'quote', 'callout'] as const)[pick(7)];
        return { kind: 'text', text: spans.map((s) => s.text).join(''), links: [], spans, ...(role ? { role } : {}) };
      });
      // Un lien porte déjà son souligné : le sien n'est pas distingué dans une page web.
      const parts = pageOdtParts('T', blocks);
      expect(odt(parts[1]!.text, parts[2]!.text).blocks, parts[1]!.text.slice(-3000)).toEqual(blocks.map(asEdit));
      expect(web(pageHtml('T', blocks)).blocks, pageHtml('T', blocks)).toEqual(blocks.map(asEdit));
    }
  });
});

describe('page web d’un autre outil', () => {
  it('site : contenu principal seul, titre, aspect venu des classes et des styles', () => {
    const page = web(`<!doctype html><html><head><title>Onglet</title><style>.c1{font-weight:700} p.c2, .c3 { font-style: italic }</style><script>if (a<b) document.write("<p>non</p>")</script></head>
      <body><nav><a href="/">Accueil</a></nav><main><h1>Accueil des agents</h1><h2>Avant</h2><p>Du <span class="c1">gras</span>, de l&rsquo;<span class=c3>italique</span>
      et <a href="https://exemple.org" onclick="x()">un <b>lien</b></a>.<p align=center>Au centre<br>deux lignes</main><footer>Pied</footer></body></html>`);
    expect(page.title).toBe('Accueil des agents');
    expect(page.blocks).toEqual([
      { kind: 'heading', text: 'Avant', level: 1 },
      { kind: 'text', text: 'Du gras, de l’italique et un lien.', spans: [spanOf('Du ', []), spanOf('gras', ['strong']), spanOf(', de l’', []), spanOf('italique', ['em']), spanOf(' et ', []), spanOf('un ', [], 'https://exemple.org/'), spanOf('lien', ['strong'], 'https://exemple.org/'), spanOf('.', [])] },
      { kind: 'text', text: 'Au centre\ndeux lignes', spans: [{ kind: 'text', text: 'Au centre\ndeux lignes' }], align: 'center' },
    ]);
    expect(page.losses.join()).toContain('le menu');
  });
  it('titre de l’onglet, balises non fermées, listes imbriquées, tâches', () => {
    const page = web('<title>Mes&nbsp;notes</title>Début<ul><li>a<ul><li>b</ul><li><p>c<p>d</ul><ol start=3><li>e</ol><ul class="inline-task-list"><li class="checked">fait<li>à faire</ul><blockquote><p>cité</blockquote>');
    expect(page.title).toBe('Mes notes');
    expect(page.blocks).toMatchObject([{ text: 'Début' }, { text: 'a', role: 'bullet' }, { text: 'b', role: 'bullet', depth: 1 }, { text: 'c\nd', role: 'bullet' }, { text: 'e', role: 'number' }, { text: 'fait', role: 'done' }, { text: 'à faire', role: 'todo' }, { text: 'cité', role: 'quote' }]);
    expect(page.losses.join()).toContain('recommence à 1');
  });
  it('tableaux : cellules fusionnées, cadre d’une cellule, tableau dans un tableau', () => {
    const page = web('<table><tr><th colspan=2>A<th>B<tr><td rowspan=2>1<td>2<td><b>3</b><tr><td>4<td>5<table><tr><td>6</table></table><table><tr><td><h2>Cadre</h2><p>dedans</table>');
    expect(page.blocks[0]).toEqual({ kind: 'table', columns: ['A', '', 'B'], rows: [{ cells: ['1', '2', '3'] }, { cells: ['', '4', '5\n6'] }] });
    expect(texts(page.blocks.slice(1))).toEqual(['Cadre', 'dedans']);
    for (const part of ['fusionnées', 'seul le texte']) expect(page.losses.join()).toContain(part);
  });
  it('rien ne disparaît sans être dit', () => {
    const lost = (html: string) => web(`<p>x</p>${html}`).losses.join();
    expect(lost('<img src="https://exemple.org/p.png" alt="Plan">')).toContain('images');
    expect(texts(web('<p>Voir <img alt="Plan"> ici</p>').blocks)).toEqual(['Voir Plan ici']);
    expect(lost('<iframe src="https://exemple.org"></iframe>')).toContain('vidéos');
    expect(lost('<p style="display:none">y</p>')).toContain('masqués');
    expect(web('<p style="color:#f00">y <span style="color:rgb(1, 2, 3);background-color:#FFF2AB">z</span></p>').blocks[0]).toMatchObject({ spans: [{ text: 'y ', color: 'FF0000' }, { text: 'z', fill: 'FFF2AB' }] });
    expect(lost('<p style="color:#ff0000">y</p>')).toBe('');
    expect(lost('<p style="color:var(--rouge)">y</p>')).toContain('couleurs');
    expect(lost('<p style="color:#172b4d">y</p>')).toBe('');
    expect(lost('<a href="javascript:alert(1)">y</a>')).toContain('adresses');
    expect(lost('<input type=text>')).toContain('formulaire');
    expect(JSON.stringify(web('<a href="javascript:alert(1)">y</a><img src=x onerror=alert(1)>').blocks)).not.toMatch(/javascript|onerror/);
  });
  it('relecture : une lettre qui s’allonge en minuscule ne décale rien', () => {
    expect(web('<p>İİİİİİ</p><h2>Suite</h2><style>.x{}</style><p title="A">fin</p>').blocks).toMatchObject([{ text: 'İİİİİİ' }, { kind: 'heading', text: 'Suite' }, { text: 'fin' }]);
  });
  it('relecture : un en-tête jamais fermé ne cache pas la page', () => {
    for (const html of ['<html><head><title>T</title><meta charset=utf-8><body><p>un</p>', '<head><title>T</title><p>un</p>', '<head><title>T</title><style>p{}</style>un']) {
      const page = web(html);
      expect([page.title, texts(page.blocks)]).toEqual(['T', ['un']]);
    }
  });
  it('relecture : règles d’impression ignorées, « avoid-page » n’est pas un saut, commentaires d’une feuille passés', () => {
    const style = '<style>/* .c { font-weight:bold } */ @import "a.css"; .c{font-style:italic} @media print { .c{display:none} .d{font-weight:bold} } .e{font-weight:bold}</style>';
    expect(web(`${style}<p class=c>x</p><p class=d>y</p><p class=e>z</p>`).blocks).toMatchObject([{ spans: [{ kind: 'em' }] }, { spans: [{ kind: 'text' }] }, { spans: [{ kind: 'strong' }] }]);
    expect(texts(web('<p style="break-after:avoid-page">a</p><p style="break-after:page">b</p><p>c</p>').blocks)).toEqual(['a', 'b', 'divider', 'c']);
  });
  it('relecture : zone de saisie, texte brut, contenu sans script et balises au nom piégé', () => {
    expect(web('<p>x</p><textarea>saisi</textarea>').losses.join()).toContain('formulaire');
    expect(web('<xmp><b>brut</b></xmp>').blocks).toMatchObject([{ role: 'code', text: '<b>brut</b>' }]);
    expect(web('<p>x</p><noscript><p>Activez les scripts</p></noscript>').losses.join()).toContain('masqués');
    expect(web('<p>x</p><noscript><img src=m.gif></noscript>').losses).toEqual([]);
    expect(texts(web('<constructor>a</constructor><p>b</p><toString>c</toString>').blocks)).toEqual(['a', 'b', 'c']);
  });
  it('signes écrits par leur nom ou leur numéro', () => {
    expect(decodeEntities('&eacute;&Eacute;&euro;&#146;&#x2019;&#0;&amp;lt; &inconnu; &copy &')).toBe('éÉ€’’&lt; &inconnu; &copy &');
  });
});

describe('OpenDocument d’un autre outil', () => {
  it('styles hérités, listes numérotées par leur style, sauts de page, espaces, notes, images, sommaire', () => {
    const page = odtBody(
      '<text:tracked-changes><text:changed-region/></text:tracked-changes><text:table-of-content><text:index-body><text:p>Sommaire</text:p></text:index-body></text:table-of-content>'
      + '<text:list text:style-name="N"><text:list-item><text:h text:outline-level="1">Partie</text:h></text:list-item></text:list>'
      + '<text:p text:style-name="P2">Un<text:s text:c="3"/>mot<text:note><text:note-citation>1</text:note-citation><text:note-body><text:p>voir annexe</text:p></text:note-body></text:note></text:p>'
      + '<text:list text:style-name="L"><text:list-item><text:p>un</text:p><text:list><text:list-item><text:p>puce</text:p></text:list-item></text:list></text:list-item><text:list-item><text:p>deux</text:p></text:list-item></text:list>'
      + '<text:p text:style-name="P3">Page 2 <draw:frame><draw:image xlink:href="Pictures/1.png"/><svg:desc>Plan du site</svg:desc></draw:frame></text:p>',
      '<style:style style:name="P1" style:family="paragraph"><style:text-properties fo:font-weight="bold"/></style:style><style:style style:name="P2" style:family="paragraph" style:parent-style-name="P1"><style:paragraph-properties fo:text-align="end"/></style:style>'
      + '<style:style style:name="P3" style:family="paragraph"><style:paragraph-properties fo:break-before="page"/></style:style><text:list-style style:name="L"><text:list-level-style-number text:level="1" style:num-format="1"/><text:list-level-style-bullet text:level="2"/></text:list-style>',
    );
    expect(page.title).toBe('Partie');
    expect(page.blocks).toMatchObject([
      { text: 'Un   mot (voir annexe)', spans: [{ kind: 'strong' }], align: 'right' },
      { text: 'un', role: 'number' }, { text: 'puce', role: 'bullet', depth: 1 }, { text: 'deux', role: 'number' },
      { kind: 'divider', page: true }, { text: 'Page 2 Plan du site' },
    ]);
    for (const part of ['images', 'notes', 'sommaire', 'suivies']) expect(page.losses.join()).toContain(part);
  });
  it('tableau : cellules répétées et couvertes', () => {
    const cell = (t: string, more = '') => `<table:table-cell ${more}><text:p>${t}</text:p></table:table-cell>`;
    const page = odtBody(`<table:table><table:table-row>${cell('A', 'table:number-columns-spanned="2"')}<table:covered-table-cell/></table:table-row><table:table-row>${cell('x', 'table:number-columns-repeated="2"')}</table:table-row></table:table>`);
    expect(page.blocks).toEqual([{ kind: 'table', columns: ['A', ''], rows: [{ cells: ['x', 'x'] }] }]);
  });
});

it('relecture : des milliers de paragraphes dans un seul élément de liste se lisent vite', () => {
  const started = Date.now();
  const [item] = web(`<ul><li>${'<p>a <b>b</b></p>'.repeat(20_000)}</ul>`).blocks;
  expect((item as { text: string }).text.length).toBe(20_000 * 4 - 1);
  expect(Date.now() - started).toBeLessThan(5_000);
});

it('relecture : tableaux et espaces répétés les uns dans les autres, refusés au lieu de grandir sans fin', () => {
  let nested = '<text:p>x<text:s text:c="1000"/></text:p>';
  for (let k = 0; k < 8; k++) nested = `<table:table><table:table-row table:number-rows-repeated="100"><table:table-cell table:number-columns-repeated="100">${nested}</table:table-cell></table:table-row></table:table>`;
  const started = Date.now();
  expect(() => odtBody(nested)).toThrow(/trop de texte/);
  expect(() => odtBody(`<table:table>${`<table:table-row>${'<table:table-cell table:number-columns-repeated="100"/>'.repeat(100)}</table:table-row>`.repeat(100)}</table:table>`)).toThrow(/trop de texte/);
  expect(Date.now() - started).toBeLessThan(5_000);
});

it('fichier piégé : lu vite', () => {
  const n = 100_000;
  const started = Date.now();
  for (const s of ['<div>', '<p>', '<table><tr><td>', '<ul><li>', '<b>', '</x>', '<!--', '<a b="', "<a b='x", '<a b=\'"', '<', '&', '&#', '<style>', '.a{', '<a ' + 'x '.repeat(20), '<script', '<td>', '<li>', '<h1>', '<br>', '<main>', '<pre>', '<table><tr><td colspan=100 rowspan=100>'].map((x) => x.repeat(n / x.length * 5)).concat('<style>' + '.a{'.repeat(n), '<a ' + ' '.repeat(n * 5), '<p style="' + 'a:b;'.repeat(n) + '">x')) web(s);
  expect(Date.now() - started).toBeLessThan(20_000);
});
