/**
 * Relecture de la version 2, documents-15 : un passage verrouillé copié d'un document et collé dans un autre y arrive en texte simple, et
 * l'écran le dit. Dans la même page, rien ne change : le passage y reste, il n'est pas écrit une seconde fois.
 */
import { $getRoot, COPY_COMMAND, CUT_COMMAND, createEditor } from 'lexical';
import { describe, expect, it } from 'vitest';
import { nativeEditBlockSchema, type NativeBlock } from '../../src/core/contracts/api/documents-native';
import { initialDraft, nativeEdits } from '../../src/core/documents/native-draft';
import { $pasteText, LOAD_TAG, lossNotice, registerPage, type PageImages, type PasteLoss } from '../../src/renderer/components/rich-editor/page/behaviour';
import { $loadPage, $readPage } from '../../src/renderer/components/rich-editor/page/convert';
import { PAGE_NODES } from '../../src/renderer/components/rich-editor/page/nodes';
import { $focusBlock, $pageNodes } from '../../src/renderer/components/rich-editor/page/ops';
import { makeGif } from '../fixtures/visionneuse/image-builder';

const p = (text: string): NativeBlock => ({ kind: 'text', text, links: [], spans: text ? [{ kind: 'text', text }] : [] });
const locked = (preview: string, full?: string): NativeBlock => ({ kind: 'locked', reason: 'mise en forme', preview, ...(full ? { full } : {}) });
const RECEIVED: NativeBlock[] = [p('Avant'), locked('Texte en Arial 14 puis normal'), locked('Image en ligne dans le texte'), locked('fusionnée'), locked('[image]'), p('Après')];

function page(blocks: NativeBlock[]) {
  const editor = createEditor({ namespace: 'essai', nodes: [...PAGE_NODES], onError: (e) => { throw e; } });
  const losses: PasteLoss[] = [];
  const known = { g: { mime: 'image/gif' as const, data: makeGif().toString('base64') } };
  const images: PageImages = { known: () => (blocks.some((b) => b.kind === 'image') ? known : {}), add: () => undefined, onRefused: (loss) => { losses.push(loss); } };
  registerPage(editor, { blocks, images, onPictures: () => undefined, onLink: () => undefined, onTied: () => undefined, onLockedKept: () => undefined });
  editor.update(() => $loadPage(initialDraft({ blocks })), { discrete: true, tag: LOAD_TAG });
  const act = (fn: () => void) => editor.update(fn, { discrete: true });
  const read = () => editor.getEditorState().read(() => $readPage(blocks));
  const take = (command: typeof COPY_COMMAND | typeof CUT_COMMAND): string => {
    let text = '';
    act(() => $getRoot().select(0, $getRoot().getChildrenSize()));
    editor.dispatchCommand(command, { preventDefault: () => undefined, clipboardData: { setData: (_: string, t: string) => { text = t; } }, target: null } as never);
    return text;
  };
  const paste = (text: string) => act(() => { $focusBlock($pageNodes().at(-1)!); $pasteText(editor, text, images); });
  return { read, take, paste, losses, texts: () => read().map((d) => ('text' in d.block ? d.block.text : d.block.kind === 'locked' ? `verrouillé : ${d.block.preview}` : d.block.kind)) };
}

describe('documents-15 — passages verrouillés collés', () => {
  it('dans un autre document : leur texte arrive en paragraphes simples, enregistrables, et l’écran le dit une fois', () => {
    const text = page(RECEIVED).take(COPY_COMMAND);
    const other = page([p('')]);
    other.paste(text);
    expect(other.texts()).toEqual(['Avant', 'Texte en Arial 14 puis normal', 'Image en ligne dans le texte', 'fusionnée', 'Après']);
    expect(nativeEdits(other.read()).every((e) => e.kind === 'text')).toBe(true);
    expect(other.losses).toEqual([{ pictures: 0, plain: 3, empty: 1 }]);
    expect(lossNotice(other.losses[0]!)).toBe('3 passages verrouillés de l’autre document ont été collés en texte simple, sans leur mise en forme ni leurs images. 1 passage verrouillé sans texte n’a pas été collé.');
  });

  it('documents-20 — un passage plus long que son aperçu, un tableau : le texte entier est copié, et collé dans l’autre page', () => {
    const long = `${'mot '.repeat(400)}fin`;
    const from = page([p('Avant'), locked(`${long.slice(0, 300)}…`, long), locked('fusionnéexyz', 'fusionnée\t\nx\ty z')]);
    const text = from.take(COPY_COMMAND);
    expect(text).toBe(`Avant\n${long}\nfusionnée\t\nx\ty z`);
    const other = page([p('')]);
    other.paste(text);
    expect(other.texts()).toEqual(['Avant', long, 'fusionnée\t\nx\ty z']);
    expect(other.losses).toEqual([{ pictures: 0, plain: 2, empty: 0 }]);
    expect(lossNotice(other.losses[0]!)).toBe('2 passages verrouillés de l’autre document ont été collés en texte simple, sans leur mise en forme ni leurs images.');
  });

  it('documents-20 — un passage plus long qu’un bloc de page arrive en plusieurs paragraphes, enregistrables', () => {
    const rows = Array.from({ length: 3_000 }, (_, i) => `Ligne ${i}\tvaleur`).join('\n');
    const other = page([p('')]);
    other.paste(page([p('Avant'), locked('Ligne 0 valeur…', rows)]).take(COPY_COMMAND));
    const pasted = other.texts().slice(1);
    expect(pasted.length).toBeGreaterThan(1);
    expect(pasted.join('\n')).toBe(rows);
    for (const e of nativeEdits(other.read())) expect(nativeEditBlockSchema.safeParse(e).success).toBe(true);
    expect(other.losses).toEqual([{ pictures: 0, plain: 1, empty: 0 }]);
  });

  it('une image refusée et un passage verrouillé : un seul avis dit les deux', () => {
    const other = page([p('')]);
    other.paste(page([p('Avant'), { kind: 'image', picture: 'g', alt: 'Plan', width: 80, height: 40 }, locked('fusionnée')]).take(COPY_COMMAND));
    expect(other.losses).toEqual([{ pictures: 1, plain: 1, empty: 0 }]);
    expect(lossNotice(other.losses[0]!)).toMatch(/^Une image de l’autre document n’a pas été collée\. Ajoutez-la ici par « Insérer », puis « Image »\. 1 passage verrouillé /);
    expect(lossNotice({ pictures: 2, plain: 0, empty: 0 })).toBe('2 images de l’autre document n’ont pas été collées. Ajoutez-les ici par « Insérer », puis « Image ».');
  });

  it('couper puis coller dans la même page : chaque passage verrouillé reste, une seule fois, sans avis', async () => {
    const one = page(RECEIVED);
    const text = one.take(CUT_COMMAND);
    await Promise.resolve();
    one.paste(text);
    await Promise.resolve();
    const texts = one.texts();
    for (const b of RECEIVED) if (b.kind === 'locked') expect(texts.filter((t) => t.includes(b.preview))).toEqual([`verrouillé : ${b.preview}`]);
    expect(texts.filter((t) => t === 'Avant' || t === 'Après')).toEqual(['Avant', 'Après']);
    expect(one.losses).toEqual([]);
  });

  it('une copie sans passage verrouillé ne dit rien', () => {
    const other = page([p('')]);
    other.paste(page([p('Un'), p('Deux')]).take(COPY_COMMAND));
    expect(other.losses).toEqual([]);
  });
});
