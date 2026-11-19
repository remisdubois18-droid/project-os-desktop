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
const MODULES = ['../../src/renderer/components/rich-editor/marks-lexical'];
interface MarksLexical {
  RICH_EDITOR_NODES: never[];
  $loadMarks(text: string): void;
  $readMarks(): string;
  bindMarks(editor: LexicalEditor, onChange: (text: string) => void): { load(text: string): void; text(): string };
}
const lib = (await import(/* @vite-ignore */ MODULES[0]!)) as MarksLexical;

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
    expect(JSON.stringify(e.getEditorState().toJSON())).not.toMatch(/"(url|href|src)"/);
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
  it('une seule marque par passage : gras avant italique', () => {
    const e = editor();
    e.update(() => {
      lib.$loadMarks('mot');
      const n = $getRoot().getFirstDescendant();
      if ($isTextNode(n)) n.setFormat(3); // gras (1) et italique (2)
    }, { discrete: true });
    expect(e.getEditorState().read(() => lib.$readMarks())).toBe('**mot**');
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
