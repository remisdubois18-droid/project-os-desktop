/**
 * D-590 — éditeur de page : passage entre les blocs du document et l'éditeur, gestes sur les blocs, collage, demande d'enregistrement.
 * Éditeur Lexical sans écran : les gestes sont appelés comme le fait l'écran.
 */
import { $createRangeSelection, $getRoot, $getSelection, $isNodeSelection, $isRangeSelection, $selectAll, $setSelection, createEditor, type LexicalEditor } from 'lexical';
import { describe, expect, it } from 'vitest';
import type { NativeBlock, NativePictures } from '../../src/core/contracts/api/documents';
import { $loadPage, $readPage } from '../../src/renderer/components/rich-editor/page/convert';
import { $pasteText, LOAD_TAG, registerPage, type PageImages } from '../../src/renderer/components/rich-editor/page/behaviour';
import { draftChanged, draftForMerge, initialDraft, inOrder, mergeDraft, nativeEdits, type DraftBlock } from '../../src/core/documents/native-draft';
import { PAGE_NODES, type PageTextNode } from '../../src/renderer/components/rich-editor/page/nodes';
import { $addChoice, $afterCiteSpace, $applyStart, $duplicate, $enter, $insertCite, $moveBlocks, $pageNodes, $placeBefore, $removeBlock, $setShape, $shiftDepth, $stopAtWidget, $toggleDone, BLOCK_CHOICES, blocksOfText, findChoices } from '../../src/renderer/components/rich-editor/page/ops';

const p = (text: string, extra: Partial<Extract<NativeBlock, { kind: 'text' }>> = {}): NativeBlock => ({ kind: 'text', text, links: [], spans: text ? [{ kind: 'text', text }] : [], ...extra });
const table: NativeBlock = { kind: 'table', columns: ['Solution', 'Coût'], rows: [{ cells: ['A', '10'], links: [[], [{ key: 'cout', text: '10', missing: false }]] }, { cells: ['B', '20'], links: [[], []] }] };
const locked: NativeBlock = { kind: 'locked', reason: 'image', preview: 'schéma' };
const DOC: NativeBlock[] = [
  { kind: 'title', text: 'Note', links: [] },
  { kind: 'heading', text: 'Contexte', links: [], level: 2 },
  p('Un mot gras\net une suite', { spans: [{ kind: 'text', text: 'Un mot ' }, { kind: 'strong', text: 'gras\net une suite', plus: ['em'] }] }),
  p('Voir le site', { spans: [{ kind: 'text', text: 'Voir ' }, { kind: 'link', text: 'le site', href: 'https://exemple.fr/' }] }),
  p('Point', { role: 'bullet' }),
  p('Sous-point', { role: 'bullet', depth: 1 }),
  { kind: 'field', label: 'Date', text: '3 mai', links: [] },
  table,
  locked,
  p(''),
];

/** Images de la page d'essai : rien de connu au départ. */
const known: NativePictures = {};
const images: PageImages = { known: () => known, add: (id, picture) => { known[id] = picture; }, onRefused: () => undefined };

function page(blocks: NativeBlock[] = DOC) {
  const editor: LexicalEditor = createEditor({ namespace: 'essai', nodes: [...PAGE_NODES], onError: (e) => { throw e; } });
  let kept = 0;
  registerPage(editor, { blocks, images, onPictures: () => undefined, onLink: () => undefined, onTied: () => undefined, onLockedKept: () => { kept++; } });
  editor.update(() => $loadPage(initialDraft({ blocks })), { discrete: true, tag: LOAD_TAG });
  const act = (fn: () => void) => editor.update(fn, { discrete: true });
  const read = (): DraftBlock[] => editor.getEditorState().read(() => $readPage(blocks));
  const caret = (i: number, offset?: number) => {
    const node = $pageNodes()[i] as PageTextNode;
    if (offset === undefined) return void node.selectEnd();
    const first = node.getFirstDescendant();
    const selection = $createRangeSelection();
    selection.anchor.set(first ? first.getKey() : node.getKey(), offset, first ? 'text' : 'element');
    selection.focus.set(first ? first.getKey() : node.getKey(), offset, first ? 'text' : 'element');
    $setSelection(selection);
  };
  return { editor, act, read, caret, kept: () => kept, texts: () => read().map((d) => ('text' in d.block ? d.block.text : d.block.kind)) };
}

describe('D-1080 — citer une fiche', () => {
  it('se pose au curseur avec un blanc, se relit, se copie, et une adresse inconnue n’est jamais posée', () => {
    const id = '01a2c2fa-2f9b-72ed-8619-90645bfe2dca';
    const e = page([p('Voir ')]);
    e.act(() => { e.caret(0); $insertCite({ id, ref: 'T-1', title: 'Préparer', type: 'Tâche' }); });
    const spans = [{ kind: 'text', text: 'Voir ' }, { kind: 'link', text: 'T-1 Préparer', href: `fiche:${id}` }, { kind: 'text', text: ' ' }];
    expect(e.read()[0]!.block).toMatchObject({ text: 'Voir T-1 Préparer ', spans });
    // Le curseur suit le blanc : une espace tapée là ne le double pas (D-1424), ailleurs elle s'écrit.
    e.act(() => expect($afterCiteSpace()).toBe(true));
    e.act(() => { e.caret(0, 1); expect($afterCiteSpace()).toBe(false); });
    e.act(() => void $duplicate($pageNodes()[0]!));
    expect(e.read()[1]!.block).toMatchObject({ spans });
    e.act(() => $insertCite({ id: '../x', ref: 'T-2', title: 'Non', type: 'Tâche' }));
    expect(e.texts().join()).not.toContain('T-2');
  });
});

describe('D-590 — lire et relire une page', () => {
  it('une page ouverte puis relue ne demande aucun changement : chaque bloc est gardé à l’octet', () => {
    const draft = page().read();
    expect(draftChanged(draft, DOC)).toBe(false);
    expect(nativeEdits(draft)).toEqual(DOC.map((_, from) => ({ kind: 'keep', from })));
  });

  it('un paragraphe modifié garde son rang et sa mise en forme, les autres ne bougent pas', () => {
    const { act, read, caret } = page();
    act(() => { caret(3, 0); const s = $getSelection(); if ($isRangeSelection(s)) s.insertText('À lire : '); });
    const edits = nativeEdits(read());
    expect(edits[3]).toEqual({ kind: 'text', from: 3, text: 'À lire : Voir le site', spans: [{ kind: 'text', text: 'À lire : Voir ' }, { kind: 'link', text: 'le site', href: 'https://exemple.fr/' }] });
    expect(edits.filter((e) => e.kind !== 'keep')).toHaveLength(1);
  });
});

describe('D-590 — gestes sur les blocs', () => {
  it('Entrée coupe un paragraphe ; la suite est un bloc nouveau qui prend la mise en forme du premier', () => {
    const { act, read, caret } = page([p('Avant après')]);
    act(() => { caret(0, 5); const s = $getSelection(); if ($isRangeSelection(s)) s.insertParagraph(); });
    expect(nativeEdits(read())).toEqual([
      { kind: 'text', text: 'Avant', spans: [{ kind: 'text', text: 'Avant' }], from: 0 },
      { kind: 'text', text: ' après', spans: [{ kind: 'text', text: ' après' }], like: 0 },
    ]);
  });

  it('Entrée en tête d’un titre laisse le titre entier et ajoute une ligne au-dessus', () => {
    const { act, read, caret } = page([{ kind: 'heading', text: 'Contexte', links: [], level: 1 }]);
    act(() => { caret(0, 0); const s = $getSelection(); if ($isRangeSelection(s)) s.insertParagraph(); });
    const draft = read();
    expect(draft.map((d) => [d.block.kind, d.from])).toEqual([['text', null], ['heading', 0]]);
    expect(draft[1]!.dirty).toBe(false);
  });

  it('Entrée dans une liste continue la liste ; sur un élément vide, elle en sort', () => {
    const { act, read, caret } = page([p('Fait', { role: 'done' })]);
    act(() => { caret(0); const s = $getSelection(); if ($isRangeSelection(s)) s.insertParagraph(); });
    expect(read()[1]!.block).toMatchObject({ role: 'todo', text: '' });
    act(() => { expect($enter()).toBe(true); });
    expect(read()[1]!.block).not.toHaveProperty('role');
  });

  it('les signes de début de ligne donnent une forme : titre, puce, numéro, case, trait', () => {
    for (const [sign, expected] of [['#', { kind: 'heading', level: 1 }], ['-', { role: 'bullet' }], ['1.', { role: 'number' }], ['[]', { role: 'todo' }], ['[x]', { role: 'done' }], ['>', { role: 'quote' }]] as const) {
      const { act, read, caret } = page([p(`${sign}Suite`)]);
      act(() => { caret(0, sign.length); expect($applyStart(), sign).toBe(true); });
      expect(read()[0]!.block, sign).toMatchObject({ ...expected, text: 'Suite' });
    }
    const { act, texts, caret } = page([p('---')]);
    act(() => { caret(0, 3); $applyStart(); });
    expect(texts()).toEqual(['divider', '']);
    const other = page([p('Le 1.')]);
    other.act(() => { other.caret(0, 5); expect($applyStart()).toBe(false); });
  });

  it('Tab met au plus un cran de plus que l’élément d’avant', () => {
    const { act, read, caret } = page([p('a', { role: 'bullet' }), p('b', { role: 'bullet' })]);
    act(() => { caret(0); $shiftDepth(1); });
    act(() => { caret(1); $shiftDepth(1); $shiftDepth(1); });
    expect(read().map((d) => (d.block.kind === 'text' ? (d.block.depth ?? 0) : -1))).toEqual([0, 1]);
  });

  it('un bloc changé de forme garde son rang ; devenu titre, il perd ses mises en forme et son lien', () => {
    const { act, read } = page();
    act(() => $setShape([$pageNodes()[3]!], { kind: 'heading', level: 1 }));
    expect(nativeEdits(read())[3]).toEqual({ kind: 'heading', text: 'Voir le site', level: 1, from: 3 });
  });

  it('déplacer, dupliquer, retirer : les rangs suivent, une copie n’a ni rang ni valeur reliée', () => {
    const { act, read } = page();
    act(() => { $moveBlocks([$pageNodes()[7]!], -1); });
    expect(read().map((d) => d.from)).toEqual([0, 1, 2, 3, 4, 5, 7, 6, 8, 9]);
    act(() => { $duplicate($pageNodes()[6]!); });
    const twin = nativeEdits(read())[7]!;
    expect(twin).toEqual({ kind: 'table', columns: ['Solution', 'Coût'], rows: [{ cells: ['A', '10'] }, { cells: ['B', '20'] }] });
    act(() => { $placeBefore($pageNodes()[0]!, null); });
    expect(read().at(-1)!.from).toBe(0);
    act(() => { expect($duplicate($pageNodes().find((n) => n.getOrigin().from === 8)!)).toBeNull(); });
    act(() => { expect($removeBlock($pageNodes().find((n) => n.getOrigin().from === 8)!)).toBe(false); });
    act(() => { expect($removeBlock($pageNodes()[0]!)).toBe(true); });
    expect(read().some((d) => d.from === 1)).toBe(false);
  });

  it('cocher et décocher', () => {
    const { act, read } = page([p('Prévenir', { role: 'todo' })]);
    act(() => { $toggleDone($pageNodes()[0]!); });
    expect(nativeEdits(read())).toEqual([{ kind: 'text', role: 'done', text: 'Prévenir', spans: [{ kind: 'text', text: 'Prévenir' }], from: 0 }]);
  });

  it('le menu « / » trouve sans accent ni majuscule, et pose le bloc choisi à la place d’une ligne vide', () => {
    expect(findChoices('numer')[0]!.key).toBe('number');
    expect(findChoices('étapes')[0]!.key).toBe('number');
    expect(findChoices('tab')[0]!.key).toBe('table');
    const { act, texts } = page([p('Un'), p('')]);
    act(() => { $addChoice($pageNodes()[1]!, BLOCK_CHOICES.find((c) => c.key === 'table')!); });
    expect(texts()).toEqual(['Un', 'table', '']);
  });

  it('tout choisir puis supprimer : le passage verrouillé revient, la page garde une ligne à écrire', async () => {
    const { act, read, kept } = page();
    act(() => { $selectAll(); const s = $getSelection(); if ($isRangeSelection(s)) s.removeText(); });
    await Promise.resolve();
    expect(read().some((d) => d.block.kind === 'locked' && d.from === 8)).toBe(true);
    expect(kept()).toBe(1);
    expect(() => nativeEdits(read())).not.toThrow();
  });
});

describe('D-590 — coller', () => {
  it('un texte venu d’ailleurs devient des blocs : titres, listes, cases, tableau', () => {
    expect(blocksOfText('# Titre\r\n- un\r\n  - deux\n1. trois\n[x] fait\n\nNom\tÂge\nA\t3\nFin').map((b) => (b.kind === 'text' ? [b.role ?? 'text', b.depth ?? 0, b.text] : b.kind === 'table' ? [b.columns, b.rows.map((r) => r.cells)] : [b.kind]))).toEqual([
      ['heading'], ['bullet', 0, 'un'], ['bullet', 1, 'deux'], ['number', 0, 'trois'], ['done', 0, 'fait'], [['Nom', 'Âge'], [['A', '3']]], ['text', 0, 'Fin'],
    ]);
  });

  it('au milieu d’un paragraphe, une ligne entre dans le texte ; plusieurs lignes le coupent', () => {
    const { editor, act, texts, caret } = page([p('Avant après')]);
    act(() => { caret(0, 6); $pasteText(editor, 'pendant ', images); });
    expect(texts()).toEqual(['Avant pendant après']);
    act(() => { caret(0, 6); $pasteText(editor, '- un\n- deux', images); });
    expect(texts()).toEqual(['Avant ', 'un', 'deux', 'pendant après']);
  });

  it('une adresse sûre devient un lien, une adresse refusée reste du texte', () => {
    const { editor, act, read, caret } = page([p('Voir ')]);
    act(() => { caret(0); $pasteText(editor, 'https://exemple.fr/a', images); });
    expect(read()[0]!.block).toMatchObject({ spans: [{ kind: 'text', text: 'Voir ' }, { kind: 'link', href: 'https://exemple.fr/a' }] });
    act(() => { caret(0); $pasteText(editor, ' javascript:alert(1)', images); });
    expect(JSON.stringify(read()[0]!.block)).not.toContain('"href":"javascript');
  });
});

describe('D-590 — fusion après un déplacement', () => {
  it('la plus longue suite dans l’ordre garde ses rangs ; un bloc déplacé est présenté comme ajouté, un passage verrouillé reste à sa place', () => {
    expect([...inOrder([3, 0, 1, null, 4])].sort()).toEqual([0, 1, 4].sort());
    const { act, read } = page();
    act(() => { $placeBefore($pageNodes()[8]!, $pageNodes()[0]!); $placeBefore($pageNodes()[3]!, null); });
    const merged = mergeDraft(read());
    expect(merged.some((d) => d.block.kind === 'locked')).toBe(false);
    const froms = draftForMerge(merged).map((m) => m.from);
    const known = froms.filter((f) => f !== null);
    expect(known).toEqual([...known].sort((a, b) => a - b));
    expect(froms.at(-1)).toBeNull();
  });
});

it('la page ne porte jamais que des blocs de page', () => {
  const { act, texts } = page([p('a')]);
  act(() => { $getRoot().clear(); });
  expect(texts()).toEqual(['']);
});

describe('D-590 — défauts trouvés à la relecture', () => {
  it('retour arrière sous un tableau : il est d’abord choisi, supprimé au second appui seulement', () => {
    const { act, texts, caret, editor } = page([p('Avant'), table, p('Après')]);
    act(() => { caret(2, 0); expect($stopAtWidget(true)).toBe(true); });
    act(() => { caret(0); expect($stopAtWidget(true)).toBe(false); expect($stopAtWidget(false)).toBe(true); });
    expect(texts()).toEqual(['Avant', 'table', 'Après']);
    expect(editor.getEditorState().read(() => $isNodeSelection($getSelection()))).toBe(true);
  });
  it('deux passages qui vont ensemble gardent leur ordre ; les autres blocs passent librement', () => {
    const tied = (preview: string): NativeBlock => ({ kind: 'locked', reason: 'champ calculé', preview, tied: ['field'] });
    const { act, read } = page([tied('début'), p('Un'), tied('fin')]);
    const order = () => read().map((d) => d.from);
    act(() => { expect($moveBlocks([$pageNodes()[2]!], -1)).toBe(true); });
    expect(order()).toEqual([0, 2, 1]);
    act(() => { expect($moveBlocks([$pageNodes()[1]!], -1)).toBe(false); });
    act(() => { expect($placeBefore($pageNodes()[0]!, null)).toBe(false); });
    expect(order()).toEqual([0, 2, 1]);
  });
  it('début d’un sommaire supprimé après un déplacement : il revient devant sa fin ; au bord de la page, rien n’est refusé', async () => {
    const tied = (preview: string): NativeBlock => ({ kind: 'locked', reason: 'champ calculé', preview, tied: ['field'] });
    const { act, read } = page([p('Un'), p('Deux'), tied('début'), p('Milieu'), tied('fin'), p('Trois')]);
    act(() => { $placeBefore($pageNodes()[1]!, $pageNodes()[5]!); });
    act(() => { $pageNodes()[1]!.remove(); });
    await Promise.resolve();
    expect(read().map((d) => d.from)).toEqual([0, 2, 3, 4, 1, 5]);
    act(() => { expect($moveBlocks([$pageNodes()[0]!], -1)).toBe(null); });
  });
  it('collage : rien n’est coupé, et une liste qui part de 5 garde ses numéros', () => {
    const long = ['Titre\tB', ...Array.from({ length: 2500 }, (_, i) => `${i}\tx`)].join('\n');
    expect(blocksOfText(long).reduce((n, b) => n + (b.kind === 'table' ? b.rows.length : 0), 0)).toBe(2500);
    const wide = Array.from({ length: 40 }, (_, i) => `c${i}`).join('\t');
    expect(blocksOfText(`${wide}\n${wide}`).map((b) => ('text' in b ? b.text : b.kind))).toEqual([wide, wide]);
    expect(blocksOfText('5. Cinq\n6. Six').map((b) => ('text' in b ? b.text : ''))).toEqual(['5. Cinq', '6. Six']);
    expect(blocksOfText('- a\n5. b').map((b) => ('text' in b ? b.text : ''))).toEqual(['a', '5. b']);
    expect(blocksOfText('1. a\n  - x\n2. b')).toMatchObject([{ role: 'number' }, { role: 'bullet' }, { role: 'number' }]);
    expect(blocksOfText('1. Un\n2. Deux')).toMatchObject([{ role: 'number' }, { role: 'number' }]);
  });
  it('un éditeur encore vide, avant le chargement, ne fait revenir aucun passage verrouillé', () => {
    const editor = createEditor({ namespace: 'essai', nodes: [...PAGE_NODES], onError: (e) => { throw e; } });
    let kept = 0;
    registerPage(editor, { blocks: DOC, images, onPictures: () => undefined, onLink: () => undefined, onTied: () => undefined, onLockedKept: () => { kept++; } });
    editor.update(() => $setSelection(null), { discrete: true });
    editor.update(() => $loadPage(initialDraft({ blocks: DOC })), { discrete: true, tag: LOAD_TAG });
    expect(kept).toBe(0);
    expect(draftChanged(editor.getEditorState().read(() => $readPage(DOC)), DOC)).toBe(false);
  });
});
