/**
 * EDITEUR, étape E1 — conversion entre les marques de T7c (`parseRichText`, seule grammaire) et les nœuds de Lexical, sans DOM
 * (`createEditor`). Propriétés de l'étude (§ 3.2) : un texte sans marque ressort identique ; un texte canonique ressort identique et
 * l'écriture est idempotente ; une entrée hostile ne produit ni lien, ni image, ni balise ; rien n'est écrit tant que la personne
 * n'a rien changé. Pertes connues écrites et essayées.
 */
import { $createTextNode, $getRoot, $isElementNode, $isTextNode, $setSelection, createEditor, type LexicalEditor } from 'lexical';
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
