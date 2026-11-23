/**
 * EDITEUR, relance 3 (D-268) — format d'une sélection étendue après la garde du texte (`$fitSelectionFormat`, `guards.ts`) :
 * les bords vides (début de la sélection au bout d'un nœud, fin au rang 0 d'un nœud) ne comptent pas, et le format retenu est celui
 * que **tous** les nœuds couverts ont en commun. Éditeur Lexical sans écran : la sélection est posée par des points exacts, puis un
 * nœud est salué (`getWritable`) pour que la garde passe, et le format de la sélection est lu. Pas de clavier, pas de DOM : rien à attendre.
 */
import { $createParagraphNode, $createRangeSelection, $createTextNode, $getRoot, $getSelection, $isRangeSelection, $setSelection, createEditor, type LexicalEditor, type TextFormatType, type TextNode } from 'lexical';
import { describe, expect, it } from 'vitest';
import { RICH_EDITOR_NODES } from '../../src/renderer/components/rich-editor/marks-lexical';
import { registerRichGuards } from '../../src/renderer/components/rich-editor/guards';

interface Piece { text: string; format?: TextFormatType }
interface Point { piece: number; offset: number }

/** Bit d'un format, tel que Lexical le porte. */
const scratch = createEditor({ namespace: 'bits', onError: (e) => { throw e; } });
function bitOf(format: TextFormatType): number {
  let bit = 0;
  scratch.update(() => { bit = $createTextNode('x').toggleFormat(format).getFormat(); }, { discrete: true });
  return bit;
}

/** Un paragraphe de nœuds de texte, une sélection de `from` à `to`, un format de départ ; renvoie le format de la sélection après la garde. */
function formatAfterGuard(pieces: Piece[], from: Point, to: Point, startFormat: TextFormatType | 0): number {
  const editor: LexicalEditor = createEditor({ namespace: 'essai', nodes: RICH_EDITOR_NODES, onError: (e) => { throw e; } });
  const stop = registerRichGuards(editor);
  const keys: string[] = [];
  editor.update(() => {
    const p = $createParagraphNode();
    for (const piece of pieces) {
      const node = $createTextNode(piece.text);
      if (piece.format) node.toggleFormat(piece.format);
      keys.push(node.getKey());
      p.append(node);
    }
    $getRoot().clear().append(p);
  }, { discrete: true });
  editor.update(() => {
    const selection = $createRangeSelection();
    selection.anchor.set(keys[from.piece]!, from.offset, 'text');
    selection.focus.set(keys[to.piece]!, to.offset, 'text');
    $setSelection(selection);
    selection.setFormat(startFormat === 0 ? 0 : bitOf(startFormat));
    // Un nœud salué : sa transformation (la garde du texte) passe, avec cette sélection.
    for (const key of keys) (editor.getEditorState()._nodeMap.get(key) as TextNode).getLatest().getWritable();
  }, { discrete: true });
  const format = editor.getEditorState().read(() => {
    const selection = $getSelection();
    return $isRangeSelection(selection) ? selection.format : -1;
  });
  stop();
  return format;
}

describe('format de la sélection après la garde du texte', () => {
  it('début de la sélection au bout d’un nœud : ce nœud ne compte pas', () => {
    // « gh » simple puis « jk » souligné ; la sélection commence au bout de « gh » et finit au bout de « jk ».
    const format = formatAfterGuard([{ text: 'gh ' }, { text: 'jk', format: 'underline' }], { piece: 0, offset: 3 }, { piece: 1, offset: 2 }, 0);
    expect(format).toBe(bitOf('underline'));
  });
  it('fin de la sélection au rang 0 du nœud suivant : ce nœud ne compte pas', () => {
    // « ab » souligné puis « cd » simple ; la sélection va du début de « ab » au rang 0 de « cd ».
    const format = formatAfterGuard([{ text: 'ab', format: 'underline' }, { text: ' cd' }], { piece: 0, offset: 0 }, { piece: 1, offset: 0 }, 0);
    expect(format).toBe(bitOf('underline'));
  });
  it('la sélection qui commence au bout d’un nœud souligné et couvre le texte simple suivant n’est pas soulignée', () => {
    // Format de départ « souligné » (laissé par le geste) : la garde le ramène à celui du texte couvert.
    const format = formatAfterGuard([{ text: 'ab', format: 'underline' }, { text: ' cd' }], { piece: 0, offset: 2 }, { piece: 1, offset: 3 }, 'underline');
    expect(format).toBe(0);
  });
  it('formats communs seulement : gras puis texte simple, sélection de tout le texte → pas gras', () => {
    const format = formatAfterGuard([{ text: 'gras', format: 'bold' }, { text: ' normal' }], { piece: 0, offset: 0 }, { piece: 1, offset: 7 }, 'bold');
    expect(format).toBe(0);
  });
  it('gras seul, sélection de tout le texte → gras', () => {
    const format = formatAfterGuard([{ text: 'gras', format: 'bold' }], { piece: 0, offset: 0 }, { piece: 0, offset: 4 }, 0);
    expect(format).toBe(bitOf('bold'));
  });
});
