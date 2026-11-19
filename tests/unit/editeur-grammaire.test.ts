/**
 * EDITEUR, étape 4 — extension de la grammaire de T7c : `++souligné++` et `[texte](adresse sûre)`. La grammaire reste celle du
 * noyau (`parseRichText`) : structure plate, marque non fermée = texte, temps linéaire, une adresse refusée laisse tout en texte.
 */
import { describe, expect, it } from 'vitest';
import { normalizeRichText, parseRichText, renderPlain, type RichBlock, type RichSpan } from '../../src/core/domain/rich-text';
import { canonicalMarks } from '../../src/renderer/components/rich-editor/marks-text';
import { ADRESSES_PERMISES, ADRESSES_REFUSEES } from '../fixtures/editeur/adresses';

const spans = (text: string): RichSpan[] => {
  const blocks = parseRichText(text);
  expect(blocks).toHaveLength(1);
  const b = blocks[0] as Exclude<RichBlock, { kind: 'list' }>;
  return b.spans;
};
const allText = (text: string): void => {
  for (const s of spans(text)) expect(s.kind, text).toBe('text');
  expect(spans(text).map((s) => s.text).join('')).toBe(text);
};

describe('souligné : ++texte++', () => {
  it('un passage souligné', () => {
    expect(spans('un ++mot++ ici')).toEqual([{ kind: 'text', text: 'un ' }, { kind: 'u', text: 'mot' }, { kind: 'text', text: ' ici' }]);
    expect(spans('++tout++')).toEqual([{ kind: 'u', text: 'tout' }]);
    expect(spans('(++a b++).')).toEqual([{ kind: 'text', text: '(' }, { kind: 'u', text: 'a b' }, { kind: 'text', text: ').' }]);
  });
  it('C++ et i++ restent du texte', () => {
    for (const t of ['C++ et C++', 'i++ ; j++', 'le C++ puis le C++ encore', 'x++', 'a++b++c', '1++2++3']) allText(t);
  });
  it('une suite de + d’une autre longueur que 2 n’est jamais une marque', () => {
    for (const t of ['+++a+++', '+a+', '++++', '+++a++', '++a+++', '++++a++++']) allText(t);
  });
  it('non fermé, vide ou bordé d’un blanc : du texte', () => {
    for (const t of ['++ouvert', 'fermé++', '++ a++', '++a ++', '++ ++', '++++', 'a ++ b ++ c']) allText(t);
  });
  it('s’ouvre après un signe qui n’est ni lettre ni chiffre, se ferme avant un tel signe', () => {
    expect(spans('«++a++»').map((s) => s.kind)).toEqual(['text', 'u', 'text']);
    allText('é++a++');
    allText('++a++é');
    allText('9++a++');
  });
  it('aucune imbrication : la première marque ouvrante l’emporte, son contenu est du texte brut', () => {
    expect(spans('**gras ++dedans++**')).toEqual([{ kind: 'strong', text: 'gras ++dedans++' }]);
    expect(spans('++souligné **dedans**++')).toEqual([{ kind: 'u', text: 'souligné **dedans**' }]);
    expect(spans('*ital ++x++*')).toEqual([{ kind: 'em', text: 'ital ++x++' }]);
    expect(spans('++a [b](https://x.fr) c++')).toEqual([{ kind: 'u', text: 'a [b](https://x.fr) c' }]);
  });
  it('dans un titre et dans une liste', () => {
    const blocks = parseRichText('## Titre ++net++\n\n- puce ++nette++');
    expect(JSON.stringify(blocks)).toContain('{"kind":"u","text":"net"}');
    expect(JSON.stringify(blocks)).toContain('{"kind":"u","text":"nette"}');
  });
  it('sur deux lignes d’un même paragraphe, comme le gras', () => {
    expect(spans('++a\nb++')).toEqual([{ kind: 'u', text: 'a\nb' }]);
  });
});

describe('lien : [texte](adresse)', () => {
  it('un lien https, http ou mailto, avec son adresse normalisée', () => {
    expect(spans('voir [le site](https://exemple.fr) ici')).toEqual([
      { kind: 'text', text: 'voir ' },
      { kind: 'link', text: 'le site', href: 'https://exemple.fr/' },
      { kind: 'text', text: ' ici' },
    ]);
    expect(spans('[intranet](http://intranet/page)')).toEqual([{ kind: 'link', text: 'intranet', href: 'http://intranet/page' }]);
    expect(spans('[écrire](mailto:jean.dupont@structure.example)')).toEqual([{ kind: 'link', text: 'écrire', href: 'mailto:jean.dupont@structure.example' }]);
  });
  it.each(ADRESSES_PERMISES.filter(([a]) => !/[()`<>"\s]/.test(a)).map((a) => [...a]))('permise %j → %j', (adresse, href) => {
    expect(spans(`[x](${adresse as string})`)).toEqual([{ kind: 'link', text: 'x', href }]);
  });
  // Les caractères de contrôle sont retirés du texte avant le découpage (normalisation de T7c) : ces adresses-là sont essayées plus bas.
  it.each(ADRESSES_REFUSEES.filter((a) => normalizeRichText(a) === a && !a.includes('\n')).map((a) => [a]))('refusée %j : tout le passage reste du texte', (adresse) => {
    const text = `avant [x](${adresse}) après`;
    const json = JSON.stringify(parseRichText(text));
    expect(json).not.toContain('"kind":"link"');
    expect(json).not.toContain('"href"');
  });
  it('un caractère de contrôle écrit dans une adresse est retiré avec le reste du texte : l’adresse du lien n’en porte jamais', () => {
    expect(spans('[x](https://exemple.fr/\u202egnp.exe)')).toEqual([{ kind: 'link', text: 'x', href: 'https://exemple.fr/gnp.exe' }]);
    expect(spans('[x](https://exemple.fr/\u0000)')).toEqual([{ kind: 'link', text: 'x', href: 'https://exemple.fr/' }]);
    expect(spans('[x](java\u0000script:alert(1))').every((s) => s.kind === 'text')).toBe(true);
  });
  it('une adresse nue reste du texte : aucun lien automatique', () => {
    for (const t of ['https://exemple.fr', 'voir https://exemple.fr/x?y=1 et mailto:a@b.fr', 'www.exemple.fr', '<https://exemple.fr>']) allText(t);
  });
  it('le texte d’un lien est du texte brut, non vide, sur une ligne, sans crochet fermant', () => {
    expect(spans('[**gras** ++u++ *i*](https://x.fr)')).toEqual([{ kind: 'link', text: '**gras** ++u++ *i*', href: 'https://x.fr/' }]);
    expect(spans('[a[b](https://x.fr)')).toEqual([{ kind: 'link', text: 'a[b', href: 'https://x.fr/' }]);
    for (const t of ['[](https://x.fr)', '[a\nb](https://x.fr)', '[a] (https://x.fr)', '[a](https://x.fr', '[a]https://x.fr', 'a](https://x.fr)']) {
      expect(JSON.stringify(parseRichText(t)), t).not.toContain('"kind":"link"');
    }
    // Le crochet fermant termine le texte : ce qui suit n'est pas une adresse.
    expect(JSON.stringify(parseRichText('[a]b](https://x.fr)'))).not.toContain('"kind":"link"');
  });
  it('l’adresse : sans blanc, parenthèse, chevron, guillemet ni accent grave', () => {
    for (const a of ['https://x.fr/a b', 'https://x.fr/(a', 'https://x.fr/<a>', 'https://x.fr/"a"', 'https://x.fr/`a`', 'https://x.fr/a\tb']) {
      expect(JSON.stringify(parseRichText(`[t](${a})`)), a).not.toContain('"kind":"link"');
    }
    // Une parenthèse fermante termine l'adresse : le reste est du texte.
    expect(spans('[t](https://x.fr/a)b)')).toEqual([{ kind: 'link', text: 't', href: 'https://x.fr/a' }, { kind: 'text', text: 'b)' }]);
    // Écrites codées, les parenthèses passent.
    expect(spans('[t](https://x.fr/a%28b%29)')).toEqual([{ kind: 'link', text: 't', href: 'https://x.fr/a%28b%29' }]);
  });
  it('une image écrite à la façon de Markdown reste du texte (P6 : ni image)', () => {
    allText('![img](https://exemple.fr/y.png)');
    allText('voir ![img](http://x/y.png) ici');
  });
  it('un texte qui ressemble à une adresse garde son adresse réelle', () => {
    expect(spans('[https://banque.fr](https://autre.fr)')).toEqual([{ kind: 'link', text: 'https://banque.fr', href: 'https://autre.fr/' }]);
  });
  it('aucune imbrication : un lien dans du gras est du texte', () => {
    expect(spans('**[a](https://x.fr)**')).toEqual([{ kind: 'strong', text: '[a](https://x.fr)' }]);
    expect(spans('*[a](https://x.fr)*')).toEqual([{ kind: 'em', text: '[a](https://x.fr)' }]);
  });
});

describe('garanties gardées', () => {
  it('structure plate : chaque passage est un texte, avec au plus une adresse', () => {
    const blocks = parseRichText('## T ++u++\n\na **b** *c* ++d++ [e](https://x.fr)\n\n- [f](mailto:a@b.fr)\n1. ++g++');
    const all = blocks.flatMap((b) => (b.kind === 'list' ? b.items.flat() : b.spans));
    for (const s of all) {
      expect(typeof s.text).toBe('string');
      expect(Object.keys(s).sort()).toEqual(s.kind === 'link' ? ['href', 'kind', 'text'] : ['kind', 'text']);
    }
    expect(all.map((s) => s.kind)).toEqual(['text', 'u', 'text', 'strong', 'text', 'em', 'text', 'u', 'text', 'link', 'link', 'u']);
  });
  it('100 000 signes hostiles : temps borné, aucune perte de texte', () => {
    const cases = [
      '[a'.repeat(50_000), '[a]('.repeat(25_000), '[a](https://x.fr/'.repeat(6_000), '++a '.repeat(25_000), '++'.repeat(50_000), '+'.repeat(100_000),
      '[a](https://x.fr) '.repeat(5_500), '++a++ '.repeat(16_000), '['.repeat(100_000), ']('.repeat(50_000), '[a](' + 'x'.repeat(99_990), '[a]\n'.repeat(25_000),
      '++a'.repeat(33_000), 'a++ '.repeat(25_000), '[' + 'a'.repeat(99_990) + '](https://x.fr)',
    ];
    for (const t of cases) {
      const t0 = Date.now();
      const blocks = parseRichText(t);
      expect(Date.now() - t0, t.slice(0, 20)).toBeLessThan(1500);
      const all = blocks.flatMap((b) => (b.kind === 'list' ? b.items.flat() : b.spans));
      expect(all.map((s) => s.text).join('').length).toBeGreaterThan(0);
      const t1 = Date.now();
      renderPlain(t);
      canonicalMarks(t);
      expect(Date.now() - t1, t.slice(0, 20)).toBeLessThan(3000);
    }
  });
  it('`renderPlain` : le texte d’un lien sans son adresse, le souligné sans ses marques', () => {
    expect(renderPlain('voir [le site](https://exemple.fr) et ++ceci++')).toBe('voir le site et ceci');
    expect(renderPlain('- [a](mailto:a@b.fr)\n- ++b++')).toBe('- a\n- b');
    expect(renderPlain('C++ et [x](javascript:alert(1))')).toBe('C++ et [x](javascript:alert(1))');
  });
});

describe('écriture canonique (éditeur)', () => {
  it('souligné et lien ressortent identiques ; l’adresse est écrite normalisée', () => {
    for (const t of ['++souligné++', 'un [lien](https://exemple.fr/) ici', '[écrire](mailto:a@b.fr)', '## T ++u++\n\n- [a](http://intranet/)']) expect(canonicalMarks(t)).toBe(t);
    expect(canonicalMarks('[site](HTTPS://Exemple.FR)')).toBe('[site](https://exemple.fr/)');
    expect(canonicalMarks('[site](https://é.fr/a/../b)')).toBe('[site](https://xn--9ca.fr/b)');
  });
  it('un lien refusé ressort tel qu’il est écrit', () => {
    for (const t of ['[x](javascript:alert(1))', '![img](https://x.fr/y.png)', '[x](https://a.fr@b.fr)']) expect(canonicalMarks(t)).toBe(t);
  });
});
