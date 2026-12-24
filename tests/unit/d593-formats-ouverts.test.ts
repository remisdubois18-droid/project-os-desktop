/** D-593 — page écrite en Markdown, HTML, OpenDocument et texte, et page tirée d'un fichier Markdown ou texte. */
import { describe, expect, it } from 'vitest';
import type { NativeBlock, NativeEditBlock, NativeSpan } from '../../src/core/contracts/api/documents-native';
import { openFormatLosses, pageHtml, pageMarkdown, pageOdtParts, pageText } from '../../src/core/documents/open-formats';
import { markdownSpans, pageFromMarkdown, pageFromText, pageTooLong } from '../../src/core/documents/page-import';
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
    expect(page.losses).toHaveLength(3);
  });

  it('mises en forme : emboîtées, au milieu d’un mot, signes sans fin gardés tels quels', () => {
    const bold = (t: string, plus?: NativeSpan['plus']): NativeSpan => ({ kind: 'strong', text: t, ...(plus ? { plus } : {}) });
    expect(markdownSpans('**a *b* c**')).toEqual([bold('a '), bold('b', ['em']), bold(' c')]);
    expect(markdownSpans('***tout***')).toEqual([bold('tout', ['em'])]);
    expect(markdownSpans('nom_de_fichier 2 * 3 * 4 `**code**` a**b')).toEqual(plain('nom_de_fichier 2 * 3 * 4 **code** a**b'));
    expect(markdownSpans('&amp;lt; \\*x\\* <https://exemple.org/>')).toEqual([{ kind: 'text', text: '&lt; *x* ' }, { kind: 'link', text: 'https://exemple.org/', href: 'https://exemple.org/' }]);
  });

  it('fichier piégé : lu en un temps court', () => {
    const n = 200_000;
    for (const s of ['*a '.repeat(n), '[a'.repeat(n), '`'.repeat(n), '<b>'.repeat(n), '['.repeat(n), '**a*'.repeat(n / 10), '> '.repeat(n), '| '.repeat(n) + '\n' + '|-'.repeat(n), '- '.repeat(n), '_a_'.repeat(n), '![a]('.repeat(n), '\\'.repeat(n), '`a``'.repeat(n / 10), 'a\n'.repeat(n), '-'.repeat(n) + 'x', '~~a'.repeat(n)]) {
      const started = performance.now();
      pageFromMarkdown(s);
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
