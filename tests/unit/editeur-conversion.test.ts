/**
 * EDITEUR, étape E1 — conversion entre les marques de T7c (`parseRichText`, seule grammaire) et les nœuds de Lexical, sans DOM
 * (`createEditor`). Propriétés de l'étude (§ 3.2) : un texte sans marque ressort identique ; un texte canonique ressort identique et
 * l'écriture est idempotente ; une entrée hostile ne produit ni lien, ni image, ni balise ; rien n'est écrit tant que la personne
 * n'a rien changé. Pertes connues écrites et essayées.
 */
import { $createTextNode, $getRoot, $isElementNode, $isTextNode, $setSelection, CONTROLLED_TEXT_INSERTION_COMMAND, createEditor, type LexicalEditor } from 'lexical';
import { describe, expect, it } from 'vitest';
import { canonicalMarks } from '../../src/renderer/components/rich-editor/marks-text';

// Chemin non littéral : les fichiers de l'écran qui portent des nœuds (types DOM) restent hors de la configuration Node des essais.
const MODULES = ['../../src/renderer/components/rich-editor/marks-lexical', '../../src/renderer/components/rich-editor/guards', '../../src/renderer/components/rich-editor/RichLinkNode'];
interface LinkNodeLike { append(...nodes: unknown[]): LinkNodeLike; getAddress(): string }
interface Guards { registerRichGuards(editor: LexicalEditor): () => void }
interface LinkNodes {
  RichLinkNode: new (address?: string) => LinkNodeLike;
  $createRichLinkNode(address: string): LinkNodeLike | null;
}
interface MarksLexical {
  RICH_EDITOR_NODES: never[];
  $loadMarks(text: string): void;
  $readMarks(): string;
  $insertMarks(text: string): void;
  bindMarks(editor: LexicalEditor, onChange: (text: string) => void): { load(text: string): void; text(): string };
}
const lib = (await import(/* @vite-ignore */ MODULES[0]!)) as MarksLexical;
const guards = (await import(/* @vite-ignore */ MODULES[1]!)) as Guards;
const links = (await import(/* @vite-ignore */ MODULES[2]!)) as LinkNodes;

function editor(): LexicalEditor {
  return createEditor({ namespace: 'essai', nodes: lib.RICH_EDITOR_NODES, onError: (e) => { throw e; } });
}
/** Charge puis relit, comme l'éditeur le fait après une modification. */
function roundTrip(text: string): string {
  const e = editor();
  e.update(() => lib.$loadMarks(text), { discrete: true });
  return e.getEditorState().read(() => lib.$readMarks());
}
const typesOf = (e: LexicalEditor): string[] => {
  const types = new Set<string>();
  const walk = (n: { type: string; children?: unknown[] }): void => {
    types.add(n.type);
    for (const c of n.children ?? []) walk(c as { type: string; children?: unknown[] });
  };
  walk(e.getEditorState().toJSON().root as never);
  return [...types].sort();
};

const SANS_MARQUE = [
  'Bonjour',
  'Deux lignes\ndu même paragraphe',
  'Un paragraphe\n\nUn autre\nsur deux lignes',
  'nom_de_fichier.txt et __init__.py',
  'prix 3 * 4 = 12',
  'un **gras non fermé',
  'accents graves `code` et \\ barre',
  '##Titre sans espace, -x, 1.x, + plus, # dièse, ### trois',
  '  retrait gardé\n\tet tabulation',
  '<b>balise</b> &amp; <script>alert(1)</script>',
  'espaces de fin   ',
  'C++ et i++ ; [crochets] (parenthèses) https://exemple.fr',
];
const CANONIQUE = [
  '## Objet\n\nUn **point net** et *doux*\n\n- première puce\n- seconde puce\n\n1. un\n2. deux',
  '**gras**',
  '*italique* puis **gras**',
  '**gras\nsur deux lignes**',
  '- a\n\n1. b',
  '## Titre **gras**\n\n- puce *ital*',
  'mot coupé ré**union**',
  '++souligné++',
  'un [lien](https://exemple.fr/) ici, puis ++ceci++',
  '[écrire](mailto:jean.dupont@structure.example)',
  '## Titre ++net++\n\n- [intranet](http://intranet/page)\n- ++deux++',
  '++a\nb++',
];

describe('E1 : un texte sans marque ressort identique', () => {
  it.each(SANS_MARQUE)('%j', (text) => {
    expect(roundTrip(text)).toBe(text);
  });
});

describe('E1 : un texte canonique ressort identique, et l’écriture est idempotente', () => {
  it.each(CANONIQUE)('%j', (text) => {
    expect(roundTrip(text)).toBe(text);
    expect(canonicalMarks(text)).toBe(text);
  });
  it('idempotence sur 3 000 textes tirés d’un alphabet de marques (graine fixe)', () => {
    const alphabet = ['a', 'b', ' ', '*', '**', '\n', '\n\n', '- ', '1. ', '## ', '7. ', '+', '++', '[', '](', ')', 'https://x.fr', '_', '<b>', '\t'];
    let seed = 20261119;
    const next = (): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff);
    for (let n = 0; n < 3000; n++) {
      let text = '';
      for (let k = 0; k < 1 + (next() % 14); k++) text += alphabet[next() % alphabet.length];
      const once = roundTrip(text);
      expect(roundTrip(once), JSON.stringify(text)).toBe(once);
      expect(canonicalMarks(once), JSON.stringify(text)).toBe(once);
      expect(canonicalMarks(text), JSON.stringify(text)).toBe(once);
    }
  });
});

describe('E1 : une entrée hostile ne produit ni lien, ni image, ni balise', () => {
  const hostile = [
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '[clic](javascript:alert(1))',
    'javascript:alert(1)',
    '![img](http://x/y.png)',
    '<b>x</b>',
    '- <a href="javascript:x">lien</a>',
    '<iframe src="https://exemple.fr"></iframe>',
    '[x](data:text/html,<script>alert(1)</script>)',
    '[x](file:///etc/passwd)',
  ];
  it.each(hostile)('%j', (text) => {
    const e = editor();
    e.update(() => lib.$loadMarks(text), { discrete: true });
    for (const t of typesOf(e)) expect(['root', 'paragraph', 'text', 'linebreak', 'heading', 'list', 'listitem', 'tab']).toContain(t);
    expect(JSON.stringify(e.getEditorState().toJSON())).not.toMatch(/"(url|href|src|address)"/);
    expect(e.getEditorState().read(() => $getRoot().getTextContent())).toContain(text.replace(/^- /, ''));
    expect(roundTrip(text)).toBe(text);
  });
});

describe('E1 : rien n’est écrit tant que la personne n’a rien changé', () => {
  const NON_CANONIQUE = '## Objet\nligne\n\n\n\n3. trois\n4. quatre';
  it('chargement, sélection seule et rechargement n’appellent rien ; un changement de contenu appelle une fois', () => {
    const e = editor();
    const calls: string[] = [];
    const bound = lib.bindMarks(e, (t) => calls.push(t));
    bound.load(NON_CANONIQUE);
    expect(calls).toEqual([]);
    expect(bound.text()).toBe(NON_CANONIQUE);
    // Sélection seule : aucun contenu changé.
    e.update(() => { $getRoot().selectEnd(); }, { discrete: true });
    e.update(() => { $setSelection(null); }, { discrete: true });
    expect(calls).toEqual([]);
    // Valeur venue de l'extérieur : rechargée sans appel.
    bound.load('autre texte');
    expect(calls).toEqual([]);
    bound.load(NON_CANONIQUE);
    expect(calls).toEqual([]);
    // La personne ajoute un signe au dernier élément : une écriture, canonique.
    e.update(() => {
      const last = $getRoot().getLastDescendant();
      if ($isTextNode(last)) last.setTextContent(`${last.getTextContent()} !`);
    }, { discrete: true });
    expect(calls).toEqual(['## Objet\n\nligne\n\n1. trois\n2. quatre !']);
    expect(bound.text()).toBe(calls[0]);
  });
  it('un changement qui rend le texte déjà connu n’appelle pas deux fois', () => {
    const e = editor();
    const calls: string[] = [];
    const bound = lib.bindMarks(e, (t) => calls.push(t));
    bound.load('abc');
    const setText = (t: string): void => e.update(() => {
      const n = $getRoot().getFirstDescendant();
      if ($isTextNode(n)) n.setTextContent(t);
    }, { discrete: true });
    setText('abcd');
    setText('abc');
    expect(calls).toEqual(['abcd', 'abc']);
  });
});

describe('E1 : pertes connues d’une réécriture après modification', () => {
  it('lignes vides multiples réduites à une', () => {
    expect(roundTrip('a\n\n\n\nb')).toBe('a\n\nb');
    expect(roundTrip('\n\na\n\n')).toBe('a');
  });
  it('liste numérotée renumérotée à partir de 1', () => {
    expect(roundTrip('3. trois\n9. neuf')).toBe('1. trois\n2. neuf');
  });
  it('un bloc est séparé du suivant par une ligne vide', () => {
    expect(roundTrip('## Titre\ntexte\n- puce')).toBe('## Titre\n\ntexte\n\n- puce');
  });
  it('éléments de liste et titres vides retirés', () => {
    expect(roundTrip('- a\n- \n- b')).toBe('- a\n- b');
    expect(roundTrip('## \n\ntexte')).toBe('texte');
  });
  it('une seule marque par passage : dans l’ordre gras, italique, souligné', () => {
    // Bits de Lexical : gras 1, italique 2, souligné 8.
    for (const [format, expected] of [[3, '**mot**'], [11, '**mot**'], [10, '*mot*'], [8, '++mot++'], [9, '**mot**']] as const) {
      const e = editor();
      e.update(() => {
        lib.$loadMarks('mot');
        const n = $getRoot().getFirstDescendant();
        if ($isTextNode(n)) n.setFormat(format);
      }, { discrete: true });
      expect(e.getEditorState().read(() => lib.$readMarks())).toBe(expected);
    }
  });
  it('l’adresse d’un lien est réécrite normalisée', () => {
    expect(roundTrip('[site](HTTPS://Exemple.FR)')).toBe('[site](https://exemple.fr/)');
    expect(roundTrip('[site](https://é.fr/a/../b?x=1)')).toBe('[site](https://xn--9ca.fr/b?x=1)');
  });
  it('un lien l’emporte sur les autres marques : son texte est du texte brut', () => {
    const e = editor();
    guards.registerRichGuards(e);
    e.update(() => {
      lib.$loadMarks('[mot](https://exemple.fr/)');
      const n = $getRoot().getLastDescendant();
      if ($isTextNode(n)) n.setFormat(1);
    }, { discrete: true });
    expect(e.getEditorState().read(() => lib.$readMarks())).toBe('[mot](https://exemple.fr/)');
  });
  it('deux passages gras voisins n’en font qu’un', () => {
    expect(roundTrip('**a****b**')).toBe('**ab**');
  });
  it('un retour à la ligne dans un titre ou un élément de liste devient une espace', () => {
    const e = editor();
    e.update(() => {
      lib.$loadMarks('- un');
      const item = $getRoot().getFirstChild();
      const li = $isElementNode(item) ? item.getFirstChild() : null;
      if ($isElementNode(li)) li.append($createTextNode('\n'), $createTextNode('deux'));
    }, { discrete: true });
    expect(e.getEditorState().read(() => lib.$readMarks())).toBe('- un deux');
  });
});

describe('étape 4 : liens et gardes, sans DOM', () => {
  const guarded = (): LexicalEditor => {
    const e = editor();
    guards.registerRichGuards(e);
    return e;
  };
  const marks = (e: LexicalEditor): string => e.getEditorState().read(() => lib.$readMarks());

  it('toute création de lien passe par la règle du noyau : une adresse refusée ne crée aucun nœud', () => {
    const e = editor();
    e.update(() => {
      for (const a of ['javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,x', 'https://banque.fr@autre.fr', '//exemple.fr', '']) expect(links.$createRichLinkNode(a)).toBeNull();
      expect(links.$createRichLinkNode('HTTPS://Exemple.fr')?.getAddress()).toBe('https://exemple.fr/');
    }, { discrete: true });
  });
  it('un nœud de lien forgé avec une adresse non sûre est défait : son texte reste, sans lien', () => {
    for (const address of ['javascript:alert(1)', 'https://banque.fr@autre.fr', 'file:///c:/x.exe', '']) {
      const e = guarded();
      e.update(() => {
        lib.$loadMarks('avant ');
        const p = $getRoot().getFirstChild();
        if ($isElementNode(p)) p.append(new links.RichLinkNode(address).append($createTextNode('PIEGE')) as never);
      }, { discrete: true });
      expect(typesOf(e)).not.toContain('rich-link');
      expect(marks(e)).toBe('avant PIEGE');
    }
  });
  it('même sans les gardes, l’écriture ne rend jamais une adresse non sûre comme un lien', () => {
    const e = editor();
    e.update(() => {
      lib.$loadMarks('avant ');
      const p = $getRoot().getFirstChild();
      if ($isElementNode(p)) p.append(new links.RichLinkNode('javascript:alert(1)').append($createTextNode('PIEGE')) as never);
    }, { discrete: true });
    expect(typesOf(e)).toContain('rich-link');
    expect(marks(e)).toBe('avant PIEGE');
  });
  it('un lien dont le texte porte un crochet fermant est défait ; une adresse est gardée normalisée', () => {
    const e = guarded();
    e.update(() => {
      lib.$loadMarks('[a](https://exemple.fr/)');
      const n = $getRoot().getLastDescendant();
      if ($isTextNode(n)) n.setTextContent('a]b');
    }, { discrete: true });
    expect(typesOf(e)).not.toContain('rich-link');
    expect(marks(e)).toBe('a]b');
    const f = guarded();
    f.update(() => {
      lib.$loadMarks('x');
      const p = $getRoot().getFirstChild();
      if ($isElementNode(p)) p.append(new links.RichLinkNode('HTTPS://EXEMPLE.fr/a(b)').append($createTextNode('t')) as never);
    }, { discrete: true });
    expect(marks(f)).toBe('x[t](https://exemple.fr/a%28b%29)');
  });
  it('formats hors grammaire, style, alignement et retrait retirés par les transformations', () => {
    const e = guarded();
    e.update(() => {
      lib.$loadMarks('mot\n\n## titre');
      const n = $getRoot().getFirstDescendant();
      // 4 barré, 16 code, 32 indice, 64 exposant, 128 surlignage ; 1 gras.
      if ($isTextNode(n)) n.setFormat(1 | 4 | 16 | 32 | 64 | 128).setStyle('color: red; font-size: 40px');
      for (const block of $getRoot().getChildren()) if ($isElementNode(block)) block.setFormat('center').setIndent(3);
    }, { discrete: true });
    const json = JSON.stringify(e.getEditorState().toJSON());
    expect(json).not.toMatch(/color|font-size|"format":"center"|"indent":3/);
    expect(json).toContain('"format":1');
    expect(marks(e)).toBe('**mot**\n\n## titre');
  });
  it('un état Lexical forgé (lien javascript:, nœud barré) relu par l’éditeur ne garde aucune adresse', () => {
    const e = guarded();
    const forged = {
      root: { type: 'root', version: 1, direction: null, format: '', indent: 0, children: [
        { type: 'paragraph', version: 1, direction: null, format: '', indent: 0, textFormat: 0, textStyle: '', children: [
          { type: 'rich-link', version: 1, direction: null, format: '', indent: 0, address: 'javascript:alert(1)', children: [
            { type: 'text', version: 1, text: 'PIEGE', format: 4, style: '', mode: 'normal', detail: 0 },
          ] },
        ] },
      ] },
    };
    e.setEditorState(e.parseEditorState(JSON.stringify(forged)));
    expect(JSON.stringify(e.getEditorState().toJSON())).not.toContain('javascript:');
    expect(marks(e)).toBe('PIEGE');
  });
});

describe('relance 1 : ce qui est vu est ce qui est stocké (souligné, lien après « ! »)', () => {
  const guarded = (): LexicalEditor => {
    const e = editor();
    guards.registerRichGuards(e);
    return e;
  };
  const marks = (e: LexicalEditor): string => e.getEditorState().read(() => lib.$readMarks());
  /** Forme des nœuds : par bloc, la suite des feuilles [genre, format, texte] (liens compris, avec leur adresse). */
  const shape = (e: LexicalEditor): unknown => {
    const leaves = (n: { type: string; text?: string; format?: number; address?: string; children?: unknown[] }): unknown[] =>
      n.type === 'text' ? [['text', n.format, n.text]]
      : n.type === 'linebreak' ? [['br']]
      : n.type === 'rich-link' ? [['link', n.address, (n.children ?? []).flatMap((c) => leaves(c as never))]]
      : (n.children ?? []).flatMap((c) => leaves(c as never));
    const root = e.getEditorState().toJSON().root as unknown as { children: { type: string; children?: unknown[] }[] };
    return root.children.map((b) => [b.type, leaves(b as never)]);
  };
  /** Nœuds → marques → nœuds : l'état de l'éditeur, relu depuis ce qu'il écrit, est le même. */
  const stable = (e: LexicalEditor): void => {
    const again = guarded();
    again.update(() => lib.$loadMarks(marks(e)), { discrete: true });
    expect(shape(again)).toEqual(shape(e));
    expect(marks(again)).toBe(marks(e));
  };
  /** Charge `text`, puis pose le format `format` (8 = souligné) sur la tranche [from, to) du premier nœud de texte. */
  const formatSlice = (text: string, from: number, to: number, format = 8): LexicalEditor => {
    const e = guarded();
    e.update(() => {
      lib.$loadMarks(text);
      const n = $getRoot().getFirstDescendant();
      if (!$isTextNode(n)) return;
      const parts = n.splitText(...[from, to].filter((k) => k > 0 && k < text.length));
      const target = parts.find((p) => p.getTextContent() === text.slice(from, to));
      target?.setFormat(format);
    }, { discrete: true });
    return e;
  };

  it('souligner « union » dans « réunion » ne souligne rien (un ++ collé à une lettre n’est pas une marque)', () => {
    const e = formatSlice('réunion', 2, 7);
    expect(marks(e)).toBe('réunion');
    expect(shape(e)).toEqual([['paragraph', [['text', 0, 'réunion']]]]);
    stable(e);
  });
  it('souligner « ré » dans « réunion », ou « 12 » dans « 123 », ne souligne rien', () => {
    expect(marks(formatSlice('réunion', 0, 2))).toBe('réunion');
    expect(marks(formatSlice('123', 0, 2))).toBe('123');
    stable(formatSlice('réunion', 0, 2));
  });
  it('les blancs de bord sortent du souligné : « mot » et son espace finale', () => {
    const e = formatSlice('mot fin', 0, 4);
    expect(marks(e)).toBe('++mot++ fin');
    expect(shape(e)).toEqual([['paragraph', [['text', 8, 'mot'], ['text', 0, ' fin']]]]);
    stable(e);
    const f = formatSlice('un mot', 2, 6);
    expect(marks(f)).toBe('un ++mot++');
    stable(f);
  });
  it('un souligné fait seulement de blancs, ou collé à un « + », est retiré', () => {
    expect(marks(formatSlice('a b', 1, 2))).toBe('a b');
    expect(marks(formatSlice('a+b', 2, 3))).toBe('a+b');
    expect(marks(formatSlice('C++ code', 0, 3))).toBe('C++ code');
    expect(marks(formatSlice('a++ b', 0, 5))).toBe('a++ b');
  });
  it('un souligné valide reste : « Jean » devant une espace, entre ponctuations', () => {
    const e = formatSlice('Jean Dupont', 0, 4);
    expect(marks(e)).toBe('++Jean++ Dupont');
    stable(e);
    const f = formatSlice('(mot)', 1, 4);
    expect(marks(f)).toBe('(++mot++)');
    stable(f);
  });
  it('un lien collé derrière « ! » reçoit une espace : il reste un lien à la relecture', () => {
    const e = guarded();
    e.update(() => {
      lib.$loadMarks('Attention!');
      const p = $getRoot().getFirstChild();
      if ($isElementNode(p)) p.append(new links.RichLinkNode('https://exemple.fr/').append($createTextNode('x')) as never);
    }, { discrete: true });
    expect(marks(e)).toBe('Attention! [x](https://exemple.fr/)');
    expect(typesOf(e)).toContain('rich-link');
    stable(e);
  });
  it('à l’écriture seule (sans gardes) : mêmes règles', () => {
    const e = editor();
    e.update(() => {
      lib.$loadMarks('réunion Attention!');
      const n = $getRoot().getFirstDescendant();
      if ($isTextNode(n)) n.splitText(2, 7)[1]!.setFormat(8);
      const p = $getRoot().getFirstChild();
      if ($isElementNode(p)) p.append(new links.RichLinkNode('https://exemple.fr/').append($createTextNode('x')) as never);
    }, { discrete: true });
    expect(marks(e)).toBe('réunion Attention! [x](https://exemple.fr/)');
  });
  it('à l’écriture seule : les blancs de bord sortent du souligné, qui reste', async () => {
    const { spansToMarks } = await import('../../src/renderer/components/rich-editor/marks-text');
    expect(spansToMarks([{ kind: 'u', text: ' mot ' }, { kind: 'text', text: 'fin' }])).toBe(' ++mot++ fin');
    expect(spansToMarks([{ kind: 'text', text: 'ré' }, { kind: 'u', text: 'union' }])).toBe('réunion');
    expect(spansToMarks([{ kind: 'u', text: 'C++' }])).toBe('C++');
    expect(spansToMarks([{ kind: 'u', text: 'a+b' }])).toBe('++a+b++');
  });
});

describe('relance 1 : insertion collée et remplacement du correcteur normalisés', () => {
  it('un collage fait seulement de blancs et de signes de contrôle n’insère aucun signe de contrôle', () => {
    const e = editor();
    guards.registerRichGuards(e);
    e.update(() => {
      lib.$loadMarks('a');
      $getRoot().selectEnd();
      lib.$insertMarks(' \u202e\u0007 ');
    }, { discrete: true });
    const text = e.getEditorState().read(() => $getRoot().getTextContent());
    expect(text).not.toMatch(/[\u202e\u0007]/);
    expect(text).toBe('a  ');
  });
  it('le remplacement du correcteur n’insère aucun signe de contrôle', () => {
    const e = editor();
    guards.registerRichGuards(e);
    e.update(() => {
      lib.$loadMarks('a');
      $getRoot().selectEnd();
    }, { discrete: true });
    e.update(() => {
      e.dispatchCommand(CONTROLLED_TEXT_INSERTION_COMMAND, { inputType: 'insertReplacementText', data: 'b\u202ec\u0000d\r\ne' } as never);
    }, { discrete: true });
    expect(e.getEditorState().read(() => $getRoot().getTextContent())).toBe('abcd e');
  });
});

describe('relance 1 : tirage — ce qui est écrit se relit avec le même texte visible', () => {
  it('4 000 suites de passages (texte, gras, italique, souligné, lien) autour de lettres, chiffres, blancs, « + » et « ! » (graine fixe)', async () => {
    const { spansToMarks } = await import('../../src/renderer/components/rich-editor/marks-text');
    const { parseRichText } = await import('../../src/core/domain/rich-text');
    type Span = Parameters<typeof spansToMarks>[0][number];
    let seed = 20261120;
    const next = (): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff);
    const pieces = ['a', 'é', '1', ' ', '+', '!', '.', 'mot', '𝔸'];
    const word = (): string => {
      let w = '';
      for (let k = 0; k < 1 + (next() % 4); k++) w += pieces[next() % pieces.length];
      return w;
    };
    for (let n = 0; n < 4000; n++) {
      const spans: Span[] = [];
      for (let k = 0; k < 1 + (next() % 5); k++) {
        const kind = (['text', 'text', 'u', 'u', 'strong', 'em', 'link'] as const)[next() % 7]!;
        const text = word();
        // Hors de ce tirage, limites connues sans échappement : un texte qui porte lui-même `++` ou une marque.
        if (text.includes('++') && kind !== 'u') continue;
        // Limite connue et dite au guide : un italique collé à un gras (`*a***b**`) se relit autrement.
        const prev = spans[spans.length - 1]?.kind;
        if ((prev === 'em' && kind === 'strong') || (prev === 'strong' && kind === 'em')) continue;
        spans.push(kind === 'link' ? { kind, text, href: 'https://x.fr/' } : { kind, text });
      }
      const written = spansToMarks(spans);
      const blocks = parseRichText(written);
      const read = blocks.flatMap((b) => (b.kind === 'list' ? b.items.flat() : b.spans));
      const visible = (list: readonly Span[]): string => list.map((s) => s.text).join('');
      const label = JSON.stringify(spans);
      if (!written.trim() || blocks.length !== 1 || blocks[0]!.kind !== 'paragraph') continue;
      // Le texte visible relu est celui qui a été écrit (une espace ajoutée devant un lien collé à « ! »).
      const expected = spans.map((s, i) => (s.kind === 'link' && spansToMarks(spans.slice(0, i)).endsWith('!') ? ' ' : '') + s.text).join('');
      expect(visible(read), label).toBe(expected);
      // Aucun souligné relu n'a de blanc de bord ; relire puis réécrire rend le même texte.
      for (const s of read) if (s.kind === 'u') expect(s.text, label).toBe(s.text.trim());
      expect(spansToMarks(read), label).toBe(written);
    }
  });
});
