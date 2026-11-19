/**
 * Conversion entre les marques de T7c et les nœuds de Lexical (EDITEUR, E1), sans `@lexical/markdown` ni DOM.
 * Lecture : `parseRichText` (noyau, seule grammaire) → nœuds. Écriture : nœuds → blocs → marques (`marks-text.ts`), sans échappement.
 * Rien n'est écrit tant que la personne n'a rien changé : `bindMarks` n'appelle `onChange` qu'après un changement de contenu qui ne
 * vient pas d'un chargement.
 */
import {
  $createLineBreakNode, $createParagraphNode, $createTextNode, $getRoot, $getSelection, $isElementNode, $isLineBreakNode, $isTextNode, $setSelection,
  CLEAR_HISTORY_COMMAND, HISTORY_MERGE_TAG,
  type ElementNode, type Klass, type LexicalEditor, type LexicalNode, type TextFormatType, type TextNode,
} from 'lexical';
import { $createListItemNode, $createListNode, $isListItemNode, $isListNode, ListItemNode, ListNode } from '@lexical/list';
import { $createHeadingNode, $isHeadingNode, HeadingNode } from '@lexical/rich-text';
import { parseRichText, type RichBlock, type RichSpan } from '../../../core/domain/rich-text';
import { blocksToMarks, canonicalMarks } from './marks-text';

/** Nœuds déclarés, en plus de ceux du cœur (racine, paragraphe, texte, saut de ligne, tabulation). Aucun autre. */
export const RICH_EDITOR_NODES: ReadonlyArray<Klass<LexicalNode>> = [HeadingNode, ListNode, ListItemNode];
/** Le titre s'écrit `## ` ; il se rend par le même élément que la lecture (`RichText.tsx`). */
export const RICH_HEADING_TAG = 'h3';
/** Formats de texte de la grammaire, dans l'ordre de priorité quand un passage en porte plusieurs. */
export const RICH_FORMATS: ReadonlyArray<[TextFormatType, RichSpan['kind']]> = [
  ['bold', 'strong'],
  ['italic', 'em'],
];
/** Marque d'une mise à jour qui charge une valeur : elle n'est jamais une écriture de la personne. */
export const LOAD_TAG = 'rich-editor-load';

const formatOf = (kind: RichSpan['kind']): TextFormatType | null => RICH_FORMATS.find(([, k]) => k === kind)?.[0] ?? null;
const kindOf = (node: TextNode): RichSpan['kind'] => RICH_FORMATS.find(([f]) => node.hasFormat(f))?.[1] ?? 'text';

function $spanNodes(spans: readonly RichSpan[]): LexicalNode[] {
  const out: LexicalNode[] = [];
  for (const span of spans) {
    const format = formatOf(span.kind);
    span.text.split('\n').forEach((piece, i) => {
      if (i > 0) out.push($createLineBreakNode());
      if (!piece) return;
      const node = $createTextNode(piece);
      if (format) node.toggleFormat(format);
      out.push(node);
    });
  }
  return out;
}

/** Les blocs de `parseRichText` en nœuds de bloc. */
export function $blockNodes(blocks: readonly RichBlock[]): ElementNode[] {
  return blocks.map((block) => {
    if (block.kind === 'heading') return $createHeadingNode(RICH_HEADING_TAG).append(...$spanNodes(block.spans));
    if (block.kind === 'paragraph') return $createParagraphNode().append(...$spanNodes(block.spans));
    const list = $createListNode(block.ordered ? 'number' : 'bullet');
    for (const item of block.items) list.append($createListItemNode().append(...$spanNodes(item)));
    return list;
  });
}

/** Remplace tout le contenu par le texte donné, lu par la grammaire du noyau. */
export function $loadMarks(text: string): void {
  const root = $getRoot();
  const hadSelection = $getSelection() !== null;
  root.clear();
  const nodes = $blockNodes(parseRichText(text));
  if (nodes.length) root.append(...nodes);
  else root.append($createParagraphNode());
  if (hadSelection) root.selectEnd();
  else $setSelection(null);
}

function $spansOf(element: ElementNode, out: RichSpan[] = []): RichSpan[] {
  for (const child of element.getChildren()) {
    if ($isLineBreakNode(child)) out.push({ kind: 'text', text: '\n' });
    else if ($isTextNode(child)) out.push({ kind: kindOf(child), text: child.getTextContent() });
    else if ($isElementNode(child) && !$isListNode(child)) $spansOf(child, out);
  }
  return out;
}

function $itemsOf(list: ElementNode, out: RichSpan[][] = []): RichSpan[][] {
  for (const item of list.getChildren()) {
    if (!$isElementNode(item)) continue;
    if ($isListNode(item)) {
      $itemsOf(item, out);
      continue;
    }
    out.push($spansOf(item));
    // Liste dans une liste (jamais créée par l'éditeur) : ses éléments suivent, à plat.
    for (const nested of item.getChildren()) if ($isListNode(nested)) $itemsOf(nested, out);
  }
  return out;
}

/** Le contenu de l'éditeur en blocs de la grammaire. */
export function $readBlocks(): RichBlock[] {
  const blocks: RichBlock[] = [];
  for (const node of $getRoot().getChildren()) {
    if ($isListNode(node)) blocks.push({ kind: 'list', ordered: node.getListType() === 'number', items: $itemsOf(node) });
    else if ($isListItemNode(node)) blocks.push({ kind: 'list', ordered: false, items: [$spansOf(node)] });
    else if ($isHeadingNode(node)) blocks.push({ kind: 'heading', spans: $spansOf(node) });
    else if ($isElementNode(node)) blocks.push({ kind: 'paragraph', spans: $spansOf(node) });
    else if ($isTextNode(node)) blocks.push({ kind: 'paragraph', spans: [{ kind: kindOf(node), text: node.getTextContent() }] });
  }
  return blocks;
}

/** Le contenu de l'éditeur en texte canonique, marques comprises. */
export function $readMarks(): string {
  return canonicalMarks(blocksToMarks($readBlocks()));
}

export interface MarksBinding {
  /** Charge une valeur venue de l'extérieur : aucune écriture, aucun pas d'annulation. */
  load(text: string): void;
  /** Le dernier texte connu des deux côtés (chargé, ou écrit par la personne). */
  text(): string;
  dispose(): void;
}

/**
 * Relie un éditeur à une valeur de texte. `onChange` n'est appelé qu'après un changement de CONTENU qui ne vient pas d'un
 * chargement (saisie, geste, collage, annulation) ; jamais à l'ouverture, jamais pour une sélection seule.
 */
export function bindMarks(editor: LexicalEditor, onChange: (text: string) => void): MarksBinding {
  let known = '';
  const dispose = editor.registerUpdateListener(({ dirtyElements, dirtyLeaves, tags, editorState }) => {
    if (tags.has(LOAD_TAG)) return;
    if (dirtyElements.size === 0 && dirtyLeaves.size === 0) return;
    const text = editorState.read(() => $readMarks());
    if (text === known) return;
    known = text;
    onChange(text);
  });
  return {
    load(text) {
      known = text;
      editor.update(() => $loadMarks(text), { discrete: true, tag: [LOAD_TAG, HISTORY_MERGE_TAG] });
      editor.dispatchCommand(CLEAR_HISTORY_COMMAND, undefined);
    },
    text: () => known,
    dispose,
  };
}
