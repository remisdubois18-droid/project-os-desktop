/** T7c, étape 12 — texte riche minimal : règle pure (blocs et passages de texte seulement, aucune sortie exécutable). */
import { describe, expect, it } from 'vitest';
import { MAX_RICH_BLOCKS, normalizeRichText, parseRichText, renderPlain, type RichBlock, type RichSpan } from '../../src/core/domain/rich-text';

const spansOf = (b: RichBlock | undefined): RichSpan[] => (b && b.kind !== 'list' ? b.spans : []);

describe('découpage en blocs', () => {
  it('paragraphe, titre, puces et numéros', () => {
    const blocks = parseRichText('## Objet\nUn texte\nsur deux lignes\n\n- un\n- deux\n\n1. premier\n2. second');
    expect(blocks.map((b) => b.kind)).toEqual(['heading', 'paragraph', 'list', 'list']);
    expect(blocks[2]).toMatchObject({ kind: 'list', ordered: false });
    expect(blocks[3]).toMatchObject({ kind: 'list', ordered: true });
    expect((blocks[2] as Extract<RichBlock, { kind: 'list' }>).items).toHaveLength(2);
    expect(spansOf(blocks[1])).toEqual([{ kind: 'text', text: 'Un texte\nsur deux lignes' }]);
  });
  it('une puce suivie d’un numéro ouvre deux listes', () => {
    expect(parseRichText('- a\n1. b').map((b) => b.kind === 'list' && b.ordered)).toEqual([false, true]);
  });
  it('un texte vide ou blanc ne donne aucun bloc', () => {
    expect(parseRichText('')).toEqual([]);
    expect(parseRichText('  \n\n ')).toEqual([]);
  });
  it('« ## » sans espace, « -x » et « 1.x » restent du texte', () => {
    for (const t of ['##Titre', '-x', '1.x', '#### niveau 4 ?']) {
      const blocks = parseRichText(t);
      expect(blocks).toHaveLength(1);
      expect(blocks[0]!.kind).toBe('paragraph');
    }
  });
});

describe('passages', () => {
  it('gras et italique', () => {
    const [p] = parseRichText('a **gras** b *ital* c');
    expect(spansOf(p)).toEqual([
      { kind: 'text', text: 'a ' },
      { kind: 'strong', text: 'gras' },
      { kind: 'text', text: ' b ' },
      { kind: 'em', text: 'ital' },
      { kind: 'text', text: ' c' },
    ]);
  });
  it('marques non fermées : du texte', () => {
    for (const t of ['**ouvert', '*ouvert', 'a ** b', '2 * 3 * 4 = 24 ?']) {
      const [p] = parseRichText(t);
      expect(spansOf(p).every((s) => s.kind === 'text' || t === '2 * 3 * 4 = 24 ?')).toBe(true);
      expect(renderPlain(t).length).toBeGreaterThan(0);
    }
    expect(spansOf(parseRichText('**ouvert')[0])).toEqual([{ kind: 'text', text: '**ouvert' }]);
  });
  it('une marque vide ne fait pas de passage', () => {
    expect(spansOf(parseRichText('a **** b')[0]).every((s) => s.kind === 'text')).toBe(true);
  });
  it('aucune imbrication : le contenu d’un passage est du texte', () => {
    const [p] = parseRichText('**gras avec *ital* dedans**');
    expect(spansOf(p).every((s) => typeof s.text === 'string')).toBe(true);
    expect(spansOf(p).map((s) => s.text).join('')).toContain('ital');
  });
});

describe('entrée hostile : tout reste du texte', () => {
  const hostile = [
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '[clic](javascript:alert(1))',
    'javascript:alert(1)',
    '![img](http://x/y.png)',
    '<b>x</b>',
    '- <a href="javascript:x">lien</a>',
  ];
  it('une balise écrite reste du texte, sans lien ni image', () => {
    for (const t of hostile) {
      const blocks = parseRichText(t);
      const json = JSON.stringify(blocks);
      expect(json).not.toMatch(/"kind":"(link|image|html|script)"/);
      const all = blocks.flatMap((b) => (b.kind === 'list' ? b.items.flat() : b.spans));
      expect(all.every((s) => s.kind === 'text' || s.kind === 'strong' || s.kind === 'em')).toBe(true);
      expect(all.map((s) => s.text).join('')).toContain(t.replace(/^- /, '').slice(0, 5));
    }
    expect(renderPlain('<b>x</b>')).toBe('<b>x</b>');
  });
  it('\\r\\n devient \\n ; les caractères de contrôle sont retirés', () => {
    expect(normalizeRichText('a\r\nb\rc')).toBe('a\nb\nc');
    expect(normalizeRichText('a\u0000b\u0007c\u202ed\td')).toBe('abcd\td');
    expect(normalizeRichText('a\u0000b\u0007c')).toBe('abc');
  });
  it('100 000 signes : temps borné, aucune perte de texte', () => {
    const cases = ['*a '.repeat(33_000), '**a '.repeat(25_000), '*'.repeat(100_000), '- '.repeat(50_000), 'a\n'.repeat(50_000), '**a*'.repeat(25_000)];
    for (const t of cases) {
      const t0 = Date.now();
      const blocks = parseRichText(t);
      expect(Date.now() - t0).toBeLessThan(1500);
      expect(blocks.length).toBeLessThanOrEqual(MAX_RICH_BLOCKS + 1);
      const t1 = Date.now();
      renderPlain(t);
      expect(Date.now() - t1).toBeLessThan(1500);
    }
  });
  it('au-delà de la borne de blocs, le reste est gardé en un dernier paragraphe', () => {
    const t = Array.from({ length: MAX_RICH_BLOCKS + 50 }, (_, i) => `ligne ${i}`).join('\n\n');
    const blocks = parseRichText(t);
    expect(blocks).toHaveLength(MAX_RICH_BLOCKS + 1);
    const last = blocks[blocks.length - 1]!;
    expect(spansOf(last).map((s) => s.text).join('')).toContain(`ligne ${MAX_RICH_BLOCKS + 49}`);
  });
  it('marques imbriquées profondes : sortie plate', () => {
    const t = '*'.repeat(500) + 'x' + '*'.repeat(500);
    const blocks = parseRichText(t);
    expect(blocks).toHaveLength(1);
    expect(JSON.stringify(blocks).length).toBeLessThan(5_000);
  });
});

describe('renderPlain et normalisation', () => {
  it('rend le texte sans marques', () => {
    expect(renderPlain('## Titre\n\n**gras** et *ital*\n\n- un\n1. deux')).toBe('Titre\n\ngras et ital\n\n- un\n\n1. deux');
  });
  it('un texte sans marque ressort identique', () => {
    for (const t of ['Bonjour', 'a\nb\n\nc', 'Prix : 3 € - net', 'x * y', 'a.b 1.']) expect(renderPlain(t)).toBe(t);
  });
  it('normaliser deux fois = une fois', () => {
    for (const t of ['a\r\nb', 'a\u0000b', '## x\r\n- y', '**a**']) expect(normalizeRichText(normalizeRichText(t))).toBe(normalizeRichText(t));
  });
});
