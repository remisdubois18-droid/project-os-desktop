/** D-593 — page écrite en Markdown, HTML, OpenDocument et texte, et page tirée d'un fichier Markdown ou texte. */
import { describe, expect, it } from 'vitest';
import type { NativeBlock, NativeEditBlock, NativeSpan } from '../../src/core/contracts/api/documents-native';
import { openFormatLosses, pageHtml, pageMarkdown, pageOdtParts, pageText } from '../../src/core/documents/open-formats';
import { markdownSpans, pageFromMarkdown, pageFromText, pageTooLong } from '../../src/core/documents/page-import';
import { joinSpans, spanOf } from '../../src/core/documents/native-spans';
import { W_NS } from '../../src/core/documents/wordml-build';
import { lockedFullText, readNativeBody } from '../../src/core/documents/wordml-native';
import { parseXml } from '../../src/core/documents/xml';

const plain = (text: string): NativeSpan[] => (text ? [{ kind: 'text', text }] : []);
const text = (t: string, more: Partial<Extract<NativeBlock, { kind: 'text' }>> = {}): NativeBlock => ({ kind: 'text', text: t, links: [], spans: plain(t), ...more });
const rich = (...spans: NativeSpan[]) => text(spans.map((s) => s.text).join(''), { spans });

const PAGE: NativeBlock[] = [
  { kind: 'title', text: 'Mode d’emploi & <suite>', links: [] },
  { kind: 'heading', text: 'But * du_jour_', links: [], level: 1 },
  rich({ kind: 'text', text: 'Un mot ' }, { kind: 'strong', text: 'gras', plus: ['em'] }, { kind: 'text', text: ', un ' }, { kind: 'u', text: 'souligné' }, { kind: 'text', text: ' et un ' }, { kind: 'link', text: 'lien', href: 'https://exemple.org/a?b=1' }, { kind: 'text', text: '.\nSeconde ligne' }),
  rich({ kind: 'text', text: 'colle' }, { kind: 'strong', text: '(x)' }, { kind: 'em', text: 'suite' }, { kind: 's', text: 'fin' }),
  { kind: 'heading', text: 'Étapes', links: [], level: 2 },
  text('Premier', { role: 'number' }),
  text('Dedans', { role: 'bullet', depth: 1 }),
  text('Second', { role: 'number' }),
  text('À faire', { role: 'todo' }),
  text('Fait', { role: 'done' }),
  text('1. pas une liste'),
  text('# pas un titre\n- ni une puce'),
  text('Citation\nsur deux lignes', { role: 'quote' }),
  text('Attention', { role: 'callout' }),
  text('si a < b {\n    ```\n  _x_\n}', { role: 'code' }),
  { kind: 'table', columns: ['Critère', 'A | B'], rows: [{ cells: ['Coût\nannuel', '*12*'], links: [[], []] }] },
  { kind: 'divider' },
  text('Fin'),
];
const asEdit = (b: NativeBlock): NativeEditBlock =>
  b.kind === 'text' ? { kind: 'text', text: b.text, spans: b.spans, ...(b.role ? { role: b.role } : {}), ...(b.depth ? { depth: b.depth } : {}) }
    : b.kind === 'heading' ? { kind: 'heading', text: b.text, level: b.level! }
      : b.kind === 'table' ? { kind: 'table', columns: b.columns, rows: b.rows.map((r) => ({ cells: r.cells })) } : { kind: 'divider' };

describe('Markdown', () => {
  it('une page écrite puis relue est la même', () => {
    const back = pageFromMarkdown(pageMarkdown('Autre', PAGE));
    expect(back.title).toBe('Mode d’emploi & <suite>');
    expect(back.blocks).toEqual(PAGE.slice(1).map(asEdit));
    expect(back.losses).toEqual([]);
  });

  it('fichier d’un autre outil : réglages de tête, titres soulignés, listes emboîtées, suite d’élément, image, adresse refusée', () => {
    const page = pageFromMarkdown('---\ntitle: "Du fichier"\ntags: [a]\n---\nIntro\n=====\n\nUne ligne\nqui continue.\n\n* un\n  suite\n    * deux\n* trois\n\n![Schéma](a.png) et [piège](javascript:alert(1)) <script>x</script>\n\nA | B\n--|--\n1 | **2**\n\n#### Bas\n');
    expect(page.title).toBe('Intro');
    expect(page.blocks).toEqual([
      { kind: 'text', text: 'Une ligne qui continue.', spans: plain('Une ligne qui continue.') },
      { kind: 'text', text: 'un suite', spans: plain('un suite'), role: 'bullet' },
      { kind: 'text', text: 'deux', spans: plain('deux'), role: 'bullet', depth: 1 },
      { kind: 'text', text: 'trois', spans: plain('trois'), role: 'bullet' },
      { kind: 'text', text: 'Schéma et piège <script>x</script>', spans: plain('Schéma et piège <script>x</script>') },
      { kind: 'table', columns: ['A', 'B'], rows: [{ cells: ['1', '2'] }] },
      { kind: 'heading', text: 'Bas', level: 1 },
    ]);
    expect(page.losses).toHaveLength(4);
  });

  it('mises en forme : emboîtées, au milieu d’un mot, signes sans fin gardés tels quels', () => {
    const bold = (t: string, plus?: NativeSpan['plus']): NativeSpan => ({ kind: 'strong', text: t, ...(plus ? { plus } : {}) });
    expect(markdownSpans('**a *b* c**')).toEqual([bold('a '), bold('b', ['em']), bold(' c')]);
    expect(markdownSpans('***tout***')).toEqual([bold('tout', ['em'])]);
    expect(markdownSpans('nom_de_fichier 2 * 3 * 4 `**code**` a**b')).toEqual(plain('nom_de_fichier 2 * 3 * 4 **code** a**b'));
    expect(markdownSpans('&amp;lt; \\*x\\* <https://exemple.org/>')).toEqual([{ kind: 'text', text: '&lt; *x* ' }, { kind: 'link', text: 'https://exemple.org/', href: 'https://exemple.org/' }]);
  });

  it('rien ne disparaît sans être dit : code sur une ligne, commentaires, listes interrompues, titres et tableaux', () => {
    const texts = (source: string) => pageFromMarkdown(source).blocks.map((b) => ('text' in b ? b.text : b.kind));
    const lost = (source: string) => pageFromMarkdown(source).losses.join();
    expect(texts('Lancer :\n\n```npm install```\n\nPuis.')).toEqual(['Lancer :', 'npm install', 'Puis.']);
    expect(texts('<!-- note --> Texte utile\n\n<!-- sans fin\nsuite')).toEqual(['Texte utile', '<!-- sans fin suite']);
    expect(lost('<!-- note --> Texte')).toContain('commentaires');
    expect(pageFromMarkdown('1. Ouvrir\n\n   Détail\n\n2. Fermer').blocks).toMatchObject([{ role: 'number', text: 'Ouvrir\nDétail' }, { role: 'number', text: 'Fermer' }]);
    expect(lost('1. Ouvrir\n\n   Détail\n\n2. Fermer')).toBe('');
    expect(lost('1. Ouvrir\n\nPhrase.\n\n2. Fermer')).toContain('recommence à 1');
    expect(lost('## [a](https://exemple.org)')).toContain('seul le texte');
    expect(lost('A|B\n-|-\n1|2|3')).toContain('cellules en trop');
    expect(texts('> Intro\n> - a\n> - b')).toEqual(['Intro\n- a\n- b']);
    expect(pageFromMarkdown('---\ntitle:\ntags: [a]\n---\nx').title).toBeNull();
    expect(pageTooLong(pageFromMarkdown('*a* '.repeat(4900)).blocks)).toMatch(/mise en forme plus de/);
  });

  it('ce que d’autres lecteurs liraient de travers : marques dans un mot, `!` avant un lien, titre en `#`, listes voisines, élément 100', () => {
    const md = (...blocks: NativeBlock[]) => pageMarkdown('T', blocks).slice(5);
    expect(md(rich({ kind: 'text', text: 'mot' }, { kind: 'em', text: 'b', plus: ['u'] }, { kind: 'text', text: 'fin' }))).toBe('mot<em><u>b</u></em>fin\n');
    expect(md(rich({ kind: 'text', text: 'Voir!' }, { kind: 'link', text: 'l', href: 'https://exemple.org/' }))).toBe('Voir\\![l](https://exemple.org/)\n');
    expect(md({ kind: 'heading', text: 'C #', links: [], level: 1 })).toBe('## C \\#\n');
    const n = (t: string, list: string, depth?: number) => text(t, { role: 'number', list, ...(depth ? { depth } : {}) });
    expect(md(n('x', 'a'), n('y', 'a'), n('z', 'b'))).toBe('1. x\n2. y\n\n<!-- -->\n\n1. z\n');
    expect(md(...Array.from({ length: 100 }, (_, i) => n(`${i}`, 'a')), text('p', { role: 'bullet', depth: 1 }))).toContain('\n100. 99\n     - p\n');
  });

  it('pages tirées au hasard : écrites puis relues, les mêmes', () => {
    let seed = 593;
    const pick = (k: number) => (seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648) % k;
    const words = ['mot', 'à', 'C#', '*', '_a_', '!', '(x)', '1.', '-', '<b>', '`', '|', '[z]', '~~', '\\', '&amp;', '#', 'x*y'];
    const formats = ['strong', 'em', 'u', 's'] as const;
    const spans = () => joinSpans(Array.from({ length: 1 + pick(5) }, () => {
      const t = Array.from({ length: 1 + pick(3) }, () => words[pick(words.length)]!).join(pick(2) ? ' ' : '');
      return spanOf(t, formats.filter(() => pick(4) === 0), pick(5) === 0 ? 'https://exemple.org/a_b*c?d=1' : undefined);
    }));
    for (let k = 0; k < 3000; k++) {
      const blocks = Array.from({ length: 1 + pick(4) }, (): NativeBlock => {
        const role = ([undefined, 'bullet', 'todo', 'done', 'quote', 'callout'] as const)[pick(6)];
        const s = spans();
        // Les espaces au bord d'un paragraphe n'y sont pas visibles : Markdown ne les garde pas.
        s[0]!.text = s[0]!.text.trimStart();
        s[s.length - 1]!.text = s[s.length - 1]!.text.trimEnd();
        return rich(...joinSpans(s)).kind === 'text' ? { ...(rich(...joinSpans(s)) as Extract<NativeBlock, { kind: 'text' }>), ...(role ? { role } : {}) } : { kind: 'divider' };
      }).filter((b) => b.kind !== 'text' || b.text);
      const source = pageMarkdown('T', blocks);
      expect(pageFromMarkdown(source).blocks, source).toEqual(blocks.map(asEdit));
    }
  });

  it('fichier piégé : lu en un temps court', () => {
    const n = 200_000;
    for (const s of ['*a '.repeat(n), '[a'.repeat(n), '`'.repeat(n), '<b>'.repeat(n), '['.repeat(n), '**a*'.repeat(n / 10), '> '.repeat(n), '| '.repeat(n) + '\n' + '|-'.repeat(n), '- '.repeat(n), '_a_'.repeat(n), '![a]('.repeat(n), '\\'.repeat(n), '`a``'.repeat(n / 10), 'a\n'.repeat(n), ...['# a§x', '---\ntitle§x\n---', 'a|b\n§x', 'a§x\nb', '`§a§`', '> §x', '- §x', '§x', '|§|\n|-|', '<!--§', '# §#x', '*§x*', '[§](§)'].map((x) => x.replaceAll('§', ' '.repeat(n * 5))), '# a\n'.repeat(n), '\\'.repeat(n) + '\nb', '```a\n'.repeat(n), '<!--\n'.repeat(n), '*[a](b'.repeat(n), '*<a'.repeat(n), '-'.repeat(n) + 'x', '~~a'.repeat(n)]) {
      const started = performance.now();
      pageFromMarkdown(s);
      pageFromText(s);
      expect(performance.now() - started, s.slice(0, 6)).toBeLessThan(4000);
    }
  });
});

describe('HTML, OpenDocument et texte', () => {
  it('HTML : tout texte est échappé, les listes s’emboîtent, rien ne se charge de l’extérieur', () => {
    const html = pageHtml('Autre', PAGE);
    expect(html).toContain('<h1>Mode d’emploi &amp; &lt;suite&gt;</h1>');
    expect(html).toContain('<strong><em>gras</em></strong>');
    expect(html).toMatch(/<ol>\n<li value="1">Premier<ul>\n<li>Dedans<\/li><\/ul>\n<\/li>\n<li value="2">Second<\/li><\/ol>/);
    expect(html).toContain('<input type="checkbox" disabled checked> Fait');
    expect(html).toContain("default-src 'none'");
    for (const tag of ['ul', 'ol', 'li', 'table', 'p']) expect(html.match(new RegExp(`<${tag}[ >]`, 'g'))?.length, tag).toBe(html.match(new RegExp(`</${tag}>`, 'g'))?.length);
  });

  it('OpenDocument : parties bien formées, `mimetype` en premier, espaces et sauts gardés', () => {
    const parts = pageOdtParts('Autre', PAGE);
    expect(parts[0]).toEqual({ name: 'mimetype', text: 'application/vnd.oasis.opendocument.text' });
    for (const p of parts.slice(1)) expect(() => parseXml(p.text), p.name).not.toThrow();
    const content = parts.find((p) => p.name === 'content.xml')!.text;
    expect(content).toContain('<text:line-break/><text:s text:c="4"/>```');
    expect(content).toContain('text:start-value="2"');
    const used = new Set([...content.matchAll(/text:style-name="([^"]+)"/g)].map((m) => m[1]!));
    const styles = parts.map((p) => p.text).join('');
    for (const name of used) expect(styles, name).toContain(`style:name="${name}"`);
  });

  it('texte : repères de liste, adresse d’un lien, fins de ligne de Windows', () => {
    const out = pageText('Autre', PAGE);
    expect(out).toContain('1. Premier\r\n    – Dedans\r\n2. Second\r\n☐ À faire\r\n☒ Fait\r\n');
    expect(out).toContain('lien (https://exemple.org/a?b=1)');
    expect(out.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/);
  });

  it('passage verrouillé : tout son texte, une ligne par paragraphe ou ligne de tableau', () => {
    const p = (t: string) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`;
    const long = 'mot '.repeat(200).trim();
    const xml = `<w:document xmlns:w="${W_NS}"><w:body><w:sdt><w:sdtContent>${p(long)}${p('fin')}</w:sdtContent></w:sdt><w:tbl><w:tr><w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr>${p('a')}${p('b')}</w:tc><w:tc>${p('c')}</w:tc></w:tr><w:tr><w:tc>${p('d')}</w:tc></w:tr></w:tbl></w:body></w:document>`;
    const body = readNativeBody(parseXml(xml));
    expect(body.blocks.map(lockedFullText)).toEqual([`${long}\nfin`, 'a\nb ; c\nd']);
  });

  it('ce qui est perdu est dit', () => {
    const blocks: NativeBlock[] = [{ kind: 'locked', reason: 'image ou objet', preview: 'Logo' }, text('x', { styled: true })];
    expect(openFormatLosses({ blocks, header: { part: 'a', lines: [] } }, 'md')).toHaveLength(3);
    expect(openFormatLosses({ blocks: [text('x')] }, 'odt')).toEqual([]);
    expect(pageMarkdown('T', blocks)).toContain('Logo');
  });
});

describe('Texte simple et limites', () => {
  it('une ligne vide sépare deux paragraphes ; rien n’est interprété', () => {
    expect(pageFromText('\ufeffUn\r\ndeux\r\n\r\n\r\n**trois**\u0007\r\n').blocks.map((b) => 'text' in b && b.text)).toEqual(['Un\ndeux', '**trois**']);
  });
  it('fichier trop long : refus en une phrase', () => {
    expect(pageTooLong(pageFromText('a\n\n'.repeat(3000)).blocks)).toMatch(/3.000 paragraphes/);
    expect(pageTooLong(pageFromText('a'.repeat(20_001)).blocks)).toMatch(/20.000 caractères/);
    expect(pageTooLong(PAGE.map(asEdit))).toBeNull();
  });
});
