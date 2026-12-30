/** D-1278 — page Word d'un modèle : une donnée ne se place pas dans un lien, et « Annuler » reste entier après une première couleur de titre. */
import { $createRangeSelection, $getRoot, $getSelection, $setSelection, createEditor, type TextNode } from 'lexical';
import { describe, expect, it } from 'vitest';
import type { NativeBlock } from '../../src/core/contracts/api/documents';
import { initialDraft } from '../../src/core/documents/native-draft';
import { $applyLink, $insertBesideLink, $slotChosen } from '../../src/renderer/components/rich-editor/link-edit';
import { LOAD_TAG, registerPage } from '../../src/renderer/components/rich-editor/page/behaviour';
import { $loadPage, $readPage } from '../../src/renderer/components/rich-editor/page/convert';
import { PAGE_NODES } from '../../src/renderer/components/rich-editor/page/nodes';
import { canUndo, tracked, trackStep } from '../../src/renderer/components/undo/undo-history';
import { settingsChanged, settingsSaved, type PlacedSettings, type WordSettings } from '../../src/renderer/features/documents/template-editor/word-steps';

const HREF = 'https://exemple.org/';
/** « Voir [le site](…) ici {{projet_nom}} ». */
const LINE: NativeBlock = { kind: 'text', text: 'Voir le site ici {{projet_nom}}', links: [], spans: [{ kind: 'text', text: 'Voir ' }, { kind: 'link', text: 'le site', href: HREF }, { kind: 'text', text: ' ici {{projet_nom}}' }] };

function page(blocks: NativeBlock[] = [LINE]) {
  const names: Record<string, string> = { '{{projet_nom}}': '‹Projet — Nom›', '{{projet_code}}': '‹Projet — Code›' };
  const editor = createEditor({ namespace: 'essai', nodes: [...PAGE_NODES], onError: (e) => { throw e; } });
  const images = { known: () => ({}), add: () => undefined, onRefused: () => undefined };
  registerPage(editor, { blocks, nameOf: (raw) => names[raw] ?? raw, images, onPictures: () => undefined, onLink: () => undefined, onTied: () => undefined, onLockedKept: () => undefined });
  editor.update(() => $loadPage(initialDraft({ blocks })), { discrete: true, tag: LOAD_TAG });
  const $textNode = (part: string): TextNode => $getRoot().getAllTextNodes().find((n) => n.getTextContent().includes(part))!;
  /** Du caractère `from` du passage `a` au caractère `to` du passage `b`. */
  const choose = (a: string, from: number, b = a, to = from) =>
    editor.update(() => {
      const s = $createRangeSelection();
      s.anchor.set($textNode(a).getKey(), from, 'text');
      s.focus.set($textNode(b).getKey(), to, 'text');
      $setSelection(s);
    }, { discrete: true });
  const place = (text = '{{projet_code}}'): boolean => {
    let moved = false;
    editor.update(() => { moved = $insertBesideLink(text); }, { discrete: true });
    return moved;
  };
  const relink = (text: string) => editor.update(() => { $applyLink(text, HREF); }, { discrete: true });
  const type = (text: string) => editor.update(() => $getSelection()!.insertText(text), { discrete: true });
  const spans = () => editor.getEditorState().read(() => $readPage(blocks).flatMap((d) => ('spans' in d.block ? (d.block.spans ?? []) : [])).map((s) => (s.kind === 'link' ? `[${s.text}]` : s.text)));
  return { choose, place, relink, type, line: () => spans().join(''), chosen: () => editor.getEditorState().read($slotChosen) };
}

describe('D-1278 — donnée et lien', () => {
  it.each([
    ['au milieu du lien', 3, 'Voir [le site] {{projet_code}} ici {{projet_nom}}', true],
    ['à la fin du lien', 7, 'Voir [le site]{{projet_code}} ici {{projet_nom}}', false],
    ['au début du lien', 0, 'Voir {{projet_code}}[le site] ici {{projet_nom}}', false],
  ])('%s, la donnée se place à côté', (_, at, line, moved) => {
    const x = page();
    x.choose('le site', at);
    expect(x.place()).toBe(moved);
    expect(x.line()).toBe(line);
  });

  it('la frappe suit la donnée, hors du lien', () => {
    const x = page();
    x.choose('le site', 3);
    x.place();
    x.type(' et la suite');
    expect(x.line()).toBe('Voir [le site] {{projet_code}} et la suite ici {{projet_nom}}');
  });

  it('un bout du lien choisi est remplacé, la donnée reste dehors ; le lien entier choisi disparaît', () => {
    const part = page();
    part.choose('le site', 0, 'le site', 3);
    part.place();
    expect(part.line()).toBe('Voir {{projet_code}}[site] ici {{projet_nom}}');
    const across = page();
    across.choose('le site', 2, ' ici ', 4);
    across.place();
    expect(across.line()).toBe('Voir [le]{{projet_code}} {{projet_nom}}');
    const whole = page();
    whole.choose('le site', 0, 'le site', 7);
    whole.place();
    expect(whole.line()).toBe('Voir {{projet_code}} ici {{projet_nom}}');
  });

  it('hors d’un lien, rien ne change', () => {
    const x = page();
    x.choose(' ici ', 4);
    expect(x.place()).toBe(false);
    expect(x.line()).toBe('Voir [le site] ici{{projet_code}} {{projet_nom}}');
  });

  it('le texte d’un lien se change : une donnée venue d’un modèle importé en sort ainsi', () => {
    const x = page([{ kind: 'text', text: 'Voir le site {{projet_nom}}', links: [], spans: [{ kind: 'text', text: 'Voir ' }, { kind: 'link', text: 'le site {{projet_nom}}', href: HREF }] }]);
    x.choose('le site', 2);
    x.relink('le portail');
    expect(x.line()).toBe('Voir [le portail]');
  });

  it('une donnée choisie, même en partie, ne devient pas un lien ; à côté d’elle, si', () => {
    const x = page();
    x.choose('‹Projet', 2, '‹Projet', 5);
    expect(x.chosen()).toBe(true);
    x.choose(' ici ', 1, '‹Projet', 3);
    expect(x.chosen()).toBe(true);
    x.choose(' ici ', 1, '‹Projet', 0);
    expect(x.chosen()).toBe(false);
    x.choose('‹Projet', 0);
    expect(x.chosen()).toBe(false);
  });
});

describe('D-1278 — « Annuler » après une première couleur', () => {
  const plain: WordSettings = { running: { header: null, footer: null, skipFirst: false, refusal: null }, page: { width: 210, height: 297, margins: { top: 25, right: 25, bottom: 25, left: 25 } }, aspect: { titleFont: 'Calibri', textFont: 'Calibri', accent: null, second: null } };
  const wide: WordSettings = { ...plain, page: { ...plain.page!, width: 297, height: 210 } };
  const green: WordSettings = { ...wide, aspect: { ...wide.aspect!, accent: '2E7D32', second: '2E7D32' } };

  it('la couleur puis le sens de la page se défont encore après l’enregistrement', () => {
    let t = settingsSaved(settingsChanged(tracked<PlacedSettings>({ value: plain, at: 0 }), wide, 0, null, 1), wide, structuredClone(wide));
    t = settingsSaved(settingsChanged(t, green, 0, null, 2), green, structuredClone(green));
    expect(canUndo(t.history)).toBe(true);
    t = trackStep(t, 'undo');
    expect(t.now.value.aspect).toEqual(plain.aspect);
    expect(t.now.value.page?.width).toBe(297);
    expect(trackStep(t, 'undo').now.value.page?.width).toBe(210);
  });
});
