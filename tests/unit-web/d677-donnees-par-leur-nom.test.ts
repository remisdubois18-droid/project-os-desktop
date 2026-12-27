/** D-677 — page Word d'un modèle : la personne lit le nom des données, le document garde leurs repères `{{…}}`. */
import { $createRangeSelection, $getRoot, $getSelection, $isRangeSelection, $setSelection, createEditor, INSERT_LINE_BREAK_COMMAND, KEY_ENTER_COMMAND, SELECTION_CHANGE_COMMAND } from 'lexical';
import { describe, expect, it } from 'vitest';
import type { NativeBlock } from '../../src/core/contracts/api/documents';
import { draftChanged, initialDraft } from '../../src/core/documents/native-draft';
import { $applyLink, $linkDraft } from '../../src/renderer/components/rich-editor/link-edit';
import { $pasteText, LOAD_TAG, registerPage } from '../../src/renderer/components/rich-editor/page/behaviour';
import { $loadPage, $readPage, $renameSlots } from '../../src/renderer/components/rich-editor/page/convert';
import { $setPaint } from '../../src/renderer/components/rich-editor/page/ops';
import { PAGE_NODES } from '../../src/renderer/components/rich-editor/page/nodes';

type TextBlock = Extract<NativeBlock, { kind: 'text' }>;
const p = (text: string, extra: Partial<TextBlock> = {}): NativeBlock => ({ kind: 'text', text, links: [], spans: text ? [{ kind: 'text', text }] : [], ...extra });

function page(blocks: NativeBlock[]) {
  const names: Record<string, string> = { '{{projet_nom}}': '‹Projet — Nom›', '{{projet_code}}': '‹Projet — Code›' };
  const nameOf = (raw: string) => names[raw] ?? raw;
  const editor = createEditor({ namespace: 'essai', nodes: [...PAGE_NODES], onError: (e) => { throw e; } });
  const images = { known: () => ({}), add: () => undefined, onRefused: () => undefined };
  registerPage(editor, { blocks, nameOf, images, onPictures: () => undefined, onLink: () => undefined, onTied: () => undefined, onLockedKept: () => undefined });
  editor.update(() => $loadPage(initialDraft({ blocks })), { discrete: true, tag: LOAD_TAG });
  const act = (fn: () => void) => editor.update(fn, { discrete: true });
  /** Sélection posée dans le nom de la donnée. */
  const inSlot = (from: number, to: number) => act(() => {
    const slot = $getRoot().getAllTextNodes().find((n) => n.getTextContent().startsWith('‹'))!;
    const s = $createRangeSelection();
    s.anchor.set(slot.getKey(), from, 'text');
    s.focus.set(slot.getKey(), to, 'text');
    $setSelection(s);
  });
  const focus = () => editor.getEditorState().read(() => { const s = $getSelection(); return $isRangeSelection(s) ? s.focus.offset : -1; });
  return { editor, images, inSlot, focus, names, act, shown: () => editor.getEditorState().read(() => $getRoot().getTextContent()), read: () => editor.getEditorState().read(() => $readPage(blocks)), rename: () => act(() => $renameSlots(nameOf)) };
}
const texts = (draft: ReturnType<ReturnType<typeof page>['read']>) => draft.map((d) => ('text' in d.block ? d.block.text : d.block.kind));

describe('D-677', () => {
  it('les noms sont montrés, l’enregistrement ne voit aucun changement, mise en forme et repère non relié compris', () => {
    const blocks = [
      p('Projet {{projet_nom}} ({{projet_code}}), {{inconnu}}'),
      { kind: 'title', text: '{{projet_nom}}', links: [] } as NativeBlock,
      p('Voir {{projet_nom}} ici', { spans: [{ kind: 'text', text: 'Voir ' }, { kind: 'strong', text: '{{projet_nom}}', color: 'C00000' }, { kind: 'text', text: ' ici' }] }),
    ];
    const x = page(blocks);
    expect(x.shown()).toContain('Projet ‹Projet — Nom› (‹Projet — Code›), {{inconnu}}');
    expect(x.shown()).not.toContain('{{projet');
    expect(texts(x.read())).toEqual(['Projet {{projet_nom}} ({{projet_code}}), {{inconnu}}', '{{projet_nom}}', 'Voir {{projet_nom}} ici']);
    expect(draftChanged(x.read(), blocks)).toBe(false);
  });

  it('une donnée placée au curseur devient son nom ; elle s’efface d’un coup', () => {
    const x = page([p('Nom : ')]);
    x.act(() => { $getRoot().selectEnd(); const s = $getSelection(); if ($isRangeSelection(s)) s.insertText('{{projet_nom}}'); });
    expect(x.shown()).toBe('Nom : ‹Projet — Nom›');
    x.act(() => { $getRoot().selectEnd(); const s = $getSelection(); if ($isRangeSelection(s)) s.insertText(' fin'); });
    expect(texts(x.read())).toEqual(['Nom : {{projet_nom}} fin']);
    x.act(() => {
      const slot = $getRoot().getAllTextNodes().find((n) => n.getTextContent().startsWith('‹'))!;
      const s = $createRangeSelection();
      s.anchor.set(slot.getKey(), 2, 'text');
      s.focus.set(slot.getKey(), 4, 'text');
      $setSelection(s);
      s.removeText();
    });
    expect(texts(x.read())).toEqual(['Nom :  fin']);
  });

  it.each<[string, (x: ReturnType<typeof page>) => void, string]>([
    ['Entrée', (x) => x.editor.dispatchCommand(KEY_ENTER_COMMAND, null), '{{projet_nom}}'],
    ['saut de ligne', (x) => x.editor.dispatchCommand(INSERT_LINE_BREAK_COMMAND, false), '{{projet_nom}}'],
    ['collage', (x) => x.act(() => $pasteText(x.editor, 'collé', x.images)), 'collé{{projet_nom}}'],
    ['collage de deux lignes', (x) => x.act(() => $pasteText(x.editor, 'un\ndeux', x.images)), '{{projet_nom}}'],
  ])('curseur au milieu d’un nom, %s : le nom n’est pas coupé', (_, gesture, expected) => {
    const x = page([p('Nom {{projet_nom}} fin')]);
    x.inSlot(3, 3);
    gesture(x);
    x.act(() => undefined);
    const text = texts(x.read()).join('|');
    expect(text).toContain(expected);
    expect(text).not.toMatch(/[‹›]/);
  });

  it.each<[string, (x: ReturnType<typeof page>) => void]>([
    ['couleur', (x) => x.act(() => { $setPaint({ color: 'C00000' }); })],
    ['lien', (x) => x.act(() => { $applyLink($linkDraft().text, 'https://exemple.org/'); })],
    ['adresse collée', (x) => x.act(() => $pasteText(x.editor, 'https://exemple.org/', x.images))],
  ])('moitié d’un nom choisie, %s : le geste vaut pour le nom entier', (_, gesture) => {
    const x = page([p('Nom {{projet_nom}} fin')]);
    x.inSlot(2, 6);
    expect(x.editor.getEditorState().read(() => $linkDraft().text)).toBe('‹Projet — Nom›');
    gesture(x);
    expect(texts(x.read())).toEqual(['Nom {{projet_nom}} fin']);
    expect(x.shown()).toBe('Nom ‹Projet — Nom› fin');
  });

  it('au clavier, le curseur traverse le nom d’un coup, dans les deux sens', () => {
    const x = page([p('A {{projet_nom}} B')]);
    /** Le navigateur pose le curseur là, d'après la place enregistrée. */
    const step = (offset: number) => {
      x.act(() => {
        const slot = $getRoot().getAllTextNodes().find((n) => n.getTextContent().startsWith('‹'))!;
        slot.select(offset, offset);
        x.editor.dispatchCommand(SELECTION_CHANGE_COMMAND, undefined);
      });
      return x.focus();
    };
    const end = '‹Projet — Nom›'.length;
    step(0);
    expect(step(1)).toBe(end);
    expect(step(end - 1)).toBe(0);
    expect(step(end - 2)).toBe(end);
  });

  it('source changée : le nom suit ; donnée déliée : son repère reparaît ; reliée ensuite : son nom', () => {
    const x = page([p('A {{projet_nom}} B {{inconnu}}')]);
    x.names['{{projet_nom}}'] = '‹Projet — Référence›';
    x.names['{{inconnu}}'] = '‹Date›';
    x.rename();
    expect(x.shown()).toBe('A ‹Projet — Référence› B ‹Date›');
    delete x.names['{{projet_nom}}'];
    x.rename();
    expect(x.shown()).toBe('A {{projet_nom}} B ‹Date›');
    expect(texts(x.read())).toEqual(['A {{projet_nom}} B {{inconnu}}']);
  });

  it('un texte identique à un nom, écrit par la personne, reste du texte', () => {
    const blocks = [p('‹Projet — Nom› puis {{projet_nom}}')];
    const x = page(blocks);
    expect(texts(x.read())).toEqual(['‹Projet — Nom› puis {{projet_nom}}']);
  });
});
