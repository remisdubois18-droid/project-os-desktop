/** D-608 — éditeur de page : alignement, couleurs, images (gestes, copie d'un document à l'autre, préparation d'une image). */
import { $createRangeSelection, $getRoot, $getSelection, $isRangeSelection, $setSelection, COPY_COMMAND, createEditor } from 'lexical';
import { describe, expect, it } from 'vitest';
import type { NativeBlock, NativePictures } from '../../src/core/contracts/api/documents';
import { draftChanged, initialDraft, nativeEdits } from '../../src/core/documents/native-draft';
import { $pasteText, LOAD_TAG, registerPage } from '../../src/renderer/components/rich-editor/page/behaviour';
import { $loadPage, $readPage, inkStyle, paintOfStyle } from '../../src/renderer/components/rich-editor/page/convert';
import { PAGE_NODES, type PageTextNode } from '../../src/renderer/components/rich-editor/page/nodes';
import { $duplicate, $focusBlock, $pageNodes, $setAlign, $setPaint, $setShape } from '../../src/renderer/components/rich-editor/page/ops';
import { firstSize, newPictures, pictureFilesOf, preparePicture, sizedTo, type PictureEngine } from '../../src/renderer/components/rich-editor/page/picture';
import { makeGif, makeJpeg, makePng } from '../fixtures/visionneuse/image-builder';

type TextBlock = Extract<NativeBlock, { kind: 'text' }>;
const p = (text: string, extra: Partial<TextBlock> = {}): NativeBlock => ({ kind: 'text', text, links: [], spans: text ? [{ kind: 'text', text }] : [], ...extra });
const picture = (id: string, more: object = {}): NativeBlock => ({ kind: 'image', picture: id, alt: 'Plan', width: 80, height: 40, ...more });
const PNG = { mime: 'image/png' as const, data: makePng().toString('base64') };

function page(blocks: NativeBlock[], start: NativePictures = {}) {
  const editor = createEditor({ namespace: 'essai', nodes: [...PAGE_NODES], onError: (e) => { throw e; } });
  let pictures = start;
  let refused = 0;
  registerPage(editor, {
    blocks,
    images: { known: () => pictures, add: (id, x) => { pictures = { ...pictures, [id]: x }; }, onRefused: () => { refused++; } },
    onPictures: () => undefined, onLink: () => undefined, onTied: () => undefined, onLockedKept: () => undefined,
  });
  editor.update(() => $loadPage(initialDraft({ blocks })), { discrete: true, tag: LOAD_TAG });
  const act = (fn: () => void) => editor.update(fn, { discrete: true });
  const read = () => editor.getEditorState().read(() => $readPage(blocks));
  const select = (i: number, from: number, to: number) => {
    const text = ($pageNodes()[i] as PageTextNode).getFirstDescendant()!;
    const selection = $createRangeSelection();
    selection.anchor.set(text.getKey(), from, 'text');
    selection.focus.set(text.getKey(), to, 'text');
    $setSelection(selection);
  };
  const images = { known: () => pictures, add: (id: string, x: NativePictures[string]) => { pictures = { ...pictures, [id]: x }; }, onRefused: () => { refused++; } };
  return { editor, act, read, select, images, pictures: () => pictures, refused: () => refused };
}

describe('D-608 — couleurs et alignement', () => {
  it('une page colorée, alignée, avec image, ouverte puis relue ne demande aucun changement', () => {
    const blocks: NativeBlock[] = [
      { kind: 'title', text: 'Titre', links: [], align: 'center' },
      p('rouge et surligné', { align: 'justify', spans: [{ kind: 'strong', text: 'rouge', color: 'C00000' }, { kind: 'text', text: ' et ' }, { kind: 'link', text: 'surligné', href: 'https://exemple.org/', fill: 'FFF2AB', color: '1F5FBF' }] }),
      picture('a', { align: 'right' }),
    ];
    const draft = page(blocks).read();
    expect(draftChanged(draft, blocks)).toBe(false);
  });

  it('le style d’un texte ne porte que les deux couleurs connues', () => {
    expect(paintOfStyle(inkStyle({ color: 'C00000', fill: 'FFF2AB' }))).toEqual({ color: 'C00000', fill: 'FFF2AB' });
    expect(paintOfStyle('color: red; --ink: url(x); background: #fff')).toEqual({});
    const { editor, act, read } = page([p('mot')]);
    act(() => { $getRoot().getAllTextNodes()[0]!.setStyle('position:fixed;--ink:#00ff00'); });
    expect(read()[0]!.block).toMatchObject({ spans: [{ text: 'mot', color: '00FF00' }] });
    expect(editor.getEditorState().read(() => $getRoot().getAllTextNodes()[0]!.getStyle())).toBe('--ink: #00FF00');
  });

  it('colorer les mots choisis, changer de couleur, tout enlever ; jamais dans un titre', () => {
    const { act, read, select } = page([p('un deux trois'), { kind: 'heading', text: 'Partie', links: [], level: 1 }]);
    act(() => { select(0, 3, 7); expect($setPaint({ color: 'C00000' })).toBe(true); });
    act(() => { select(0, 0, 2); expect($setPaint({ fill: 'FFF2AB' })).toBe(true); });
    expect((read()[0]!.block as TextBlock).spans).toEqual([{ kind: 'text', text: 'un', fill: 'FFF2AB' }, { kind: 'text', text: ' ' }, { kind: 'text', text: 'deux', color: 'C00000' }, { kind: 'text', text: ' trois' }]);
    act(() => { $getRoot().select(0, 1); expect($setPaint({ color: '', fill: '' })).toBe(true); });
    expect((read()[0]!.block as TextBlock).spans).toEqual([{ kind: 'text', text: 'un deux trois' }]);
    act(() => { select(1, 0, 6); expect($setPaint({ color: 'C00000' })).toBe(false); });
    expect(read()[1]!.dirty).toBe(false);
  });

  it('au curseur, la couleur vaut pour la suite de la frappe', () => {
    const { act, read, select } = page([p('Note')]);
    act(() => { select(0, 4, 4); $setPaint({ color: '2E7D32' }); const s = $getSelection(); if ($isRangeSelection(s)) s.insertText(' verte'); });
    expect((read()[0]!.block as TextBlock).spans).toEqual([{ kind: 'text', text: 'Note' }, { kind: 'text', text: ' verte', color: '2E7D32' }]);
  });

  it('un bloc devenu titre perd ses couleurs et garde son alignement ; un paragraphe suivant garde celui du paragraphe', () => {
    const { act, read, select } = page([p('mot', { align: 'center', spans: [{ kind: 'text', text: 'mot', color: 'C00000' }] })]);
    act(() => { select(0, 3, 3); const s = $getSelection(); if ($isRangeSelection(s)) s.insertParagraph(); });
    expect(read().map((d) => (d.block as TextBlock).align)).toEqual(['center', 'center']);
    act(() => $setShape([$pageNodes()[0]!], { kind: 'heading', level: 1 }));
    expect(nativeEdits(read())[0]).toEqual({ kind: 'heading', text: 'mot', level: 1, align: 'center', from: 0 });
    act(() => { select(0, 3, 3); const s = $getSelection(); if ($isRangeSelection(s)) s.insertParagraph(); });
    expect((read()[1]!.block as TextBlock).align).toBeUndefined();
  });

  it('aligner : texte, image et valeur reliée ; un tableau garde sa place, une image ne se justifie pas', () => {
    const linked: NativeBlock = { kind: 'text', text: 'Le 3 mai', links: [{ key: 'd', text: '3 mai', missing: false }], spans: [{ kind: 'text', text: 'Le 3 mai' }] };
    const { act, read } = page([p('a'), picture('x'), linked, { kind: 'table', columns: ['A'], rows: [{ cells: ['1'], links: [[]] }] }]);
    const on = (i: number, align: 'right' | 'justify' | undefined) => { let done = false; act(() => { $focusBlock($pageNodes()[i]!); done = $setAlign(align); }); return done; };
    expect([on(0, 'justify'), on(1, 'right'), on(2, 'right'), on(3, 'right')]).toEqual([true, true, true, false]);
    expect(read().map((d) => ('align' in d.block ? d.block.align : undefined))).toEqual(['justify', 'right', 'right', undefined]);
    expect((read()[2]!.block as TextBlock).links).toHaveLength(1);
    on(1, 'justify');
    expect(read()[1]!.block).not.toHaveProperty('align');
    on(0, undefined);
    expect(read()[0]!.dirty).toBe(false);
  });
});

describe('D-608 — images', () => {
  const copyAll = (from: ReturnType<typeof page>) => {
    let text = '';
    from.act(() => $getRoot().select(0, $getRoot().getChildrenSize()));
    from.editor.dispatchCommand(COPY_COMMAND, { preventDefault: () => undefined, clipboardData: { setData: (_: string, t: string) => { text = t; } }, target: null } as never);
    return text;
  };

  it('dupliquée, une image garde ses octets ; copiée dans un autre document, elle y devient une image nouvelle', () => {
    const one = page([p('avant'), picture('abc'), p('après')], { abc: PNG });
    one.act(() => { $duplicate($pageNodes()[1]!); });
    expect(one.read().filter((d) => d.block.kind === 'image')).toHaveLength(2);
    expect(newPictures(one.read().map((d) => d.block), one.pictures())).toEqual([]);
    const text = copyAll(one);
    expect(text).toContain('[Image : Plan]');
    const two = page([p('')]);
    two.act(() => { $focusBlock($pageNodes()[0]!); $pasteText(two.editor, text, two.images); });
    const images = two.read().flatMap((d) => (d.block.kind === 'image' ? [d.block.picture] : []));
    expect(images).toHaveLength(2);
    expect(images.every((id) => id.startsWith('new-') && two.pictures()[id]!.data === PNG.data)).toBe(true);
    expect(newPictures(two.read().map((d) => d.block), two.pictures())).toHaveLength(2);
  });

  it('une image que le fichier d’arrivée n’accepterait pas n’est pas collée, et c’est dit', () => {
    const one = page([p('avant'), picture('g')], { g: { mime: 'image/gif', data: makeGif().toString('base64') } });
    const text = copyAll(one);
    const two = page([p('')]);
    two.act(() => { $focusBlock($pageNodes()[0]!); $pasteText(two.editor, text, two.images); });
    expect(two.read().some((d) => d.block.kind === 'image')).toBe(false);
    expect(two.refused()).toBe(1);
  });

  it('taille proposée : jamais plus large ni plus haute que la page ; proportions gardées', () => {
    expect(firstSize(96, 48)).toEqual({ width: 25.4, height: 12.7 });
    expect(firstSize(4000, 2000)).toEqual({ width: 160, height: 80 });
    expect(firstSize(1000, 4000)).toEqual({ width: 50, height: 200 });
    expect(sizedTo({ width: 80, height: 40 }, 160)).toEqual({ width: 160, height: 80 });
    expect(sizedTo({ width: 1, height: 100 }, 160).height).toBeLessThanOrEqual(1000);
  });

  it('préparer : octets jugés, grande image réduite, photo en PNG passée en JPEG, refus dits', async () => {
    const asked: [number, number, string][] = [];
    const engine = (width: number, height: number, encoded: (mime: string) => Uint8Array): PictureEngine => ({
      decode: async () => ({ width, height, close: () => undefined }),
      encode: async (_i, w, h, mime) => { asked.push([w, h, mime]); return encoded(mime); },
    });
    const file = (b: Uint8Array) => ({ size: b.byteLength, arrayBuffer: async () => new Uint8Array(b).buffer });
    const jpeg = new Uint8Array(makeJpeg());
    expect(await preparePicture(file(makePng()), engine(4000, 3000, () => new Uint8Array(makePng())))).toMatchObject({ ok: true, width: 160, height: 120, picture: PNG });
    expect(asked).toEqual([[2000, 1500, 'image/png']]);
    asked.length = 0;
    const heavy = new Uint8Array(1024 * 1024 + 1);
    expect(await preparePicture(file(makePng()), engine(4000, 3000, (m) => (m === 'image/png' || asked.length < 3 ? heavy : jpeg)))).toMatchObject({ ok: true, picture: { mime: 'image/jpeg' } });
    expect(asked.map(([w, , m]) => [w, m])).toEqual([[2000, 'image/png'], [2000, 'image/jpeg'], [1600, 'image/jpeg']]);
    const never: PictureEngine = { decode: () => Promise.reject(new Error('jamais')), encode: () => Promise.reject(new Error('jamais')) };
    expect(await preparePicture(file(makeGif()), never)).toMatchObject({ ok: false, problem: expect.stringContaining('PNG et JPEG') });
    expect(await preparePicture({ size: 21 * 1024 * 1024, arrayBuffer: () => Promise.reject(new Error('jamais lu')) }, never)).toMatchObject({ ok: false, problem: expect.stringContaining('20 Mio') });
    expect(await preparePicture(file(makePng()), never)).toMatchObject({ ok: false, problem: expect.stringContaining('n’a pas pu être lue') });
  });

  it('un collage ne donne que ses fichiers d’image', () => {
    const files = [{ type: 'image/png' }, { type: 'text/plain' }];
    expect(pictureFilesOf({ clipboardData: { files } })).toEqual([files[0]]);
    expect(pictureFilesOf({ dataTransfer: { files: [] } })).toEqual([]);
    expect(pictureFilesOf(null)).toEqual([]);
  });
});
