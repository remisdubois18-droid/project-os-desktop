/**
 * Conversion entre les marques de T7c et les nœuds de Lexical (EDITEUR, E1), sans `@lexical/markdown` ni DOM.
 * Lecture : `parseRichText` (noyau, seule grammaire) → nœuds. Écriture : nœuds → blocs → marques (`marks-text.ts`), sans échappement.
 * Rien n'est écrit tant que la personne n'a rien changé : `bindMarks` n'appelle `onChange` qu'après un changement de contenu qui ne
 * vient pas d'un chargement.
 */
import {
  $createLineBreakNode, $createParagraphNode, $createTextNode, $getRoot, $getSelection, $isElementNode, $isLineBreakNode, $isRangeSelection, $isTextNode,
  $setSelection,
  CLEAR_HISTORY_COMMAND, HISTORY_MERGE_TAG,
  type ElementNode, type Klass, type LexicalEditor, type LexicalNode, type TextFormatType, type TextNode,
} from 'lexical';
import { $createListItemNode, $createListNode, $isListItemNode, $isListNode, ListItemNode, ListNode } from '@lexical/list';
import { $createHeadingNode, $isHeadingNode, HeadingNode } from '@lexical/rich-text';
import { normalizeRichText, parseRichText, type RichBlock, type RichSpan } from '../../../core/domain/rich-text';
import { safeRichLink } from '../../../core/domain/rich-text-links';
import { blocksToMarks, canonicalMarks } from './marks-text';
import { $createRichLinkNode, $isRichLinkNode, RichLinkNode } from './RichLinkNode';

/** Nœuds déclarés, en plus de ceux du cœur (racine, paragraphe, texte, saut de ligne, tabulation). Aucun autre. */
export const RICH_EDITOR_NODES: ReadonlyArray<Klass<LexicalNode>> = [HeadingNode, ListNode, ListItemNode, RichLinkNode];
/** Le titre s'écrit `## ` ; il se rend par le même élément que la lecture (`RichText.tsx`). */
export const RICH_HEADING_TAG = 'h3';
/** Formats de texte de la grammaire, dans l'ordre de priorité quand un passage en porte plusieurs. */
export const RICH_FORMATS: ReadonlyArray<[TextFormatType, TextKind]> = [
  ['bold', 'strong'],
  ['italic', 'em'],
  ['underline', 'u'],
];
/** Genres de passage portés par un format de texte ; le lien, lui, est un nœud. */
type TextKind = Exclude<RichSpan['kind'], 'link'>;
/** Marque d'une mise à jour qui charge une valeur : elle n'est jamais une écriture de la personne. */
export const LOAD_TAG = 'rich-editor-load';

const formatOf = (kind: RichSpan['kind']): TextFormatType | null => RICH_FORMATS.find(([, k]) => k === kind)?.[0] ?? null;
const kindOf = (node: TextNode): TextKind => RICH_FORMATS.find(([f]) => node.hasFormat(f))?.[1] ?? 'text';

function $spanNodes(spans: readonly RichSpan[]): LexicalNode[] {
  const out: LexicalNode[] = [];
  for (const span of spans) {
    if (span.kind === 'link') {
      // L'adresse vient du découpage du noyau, qui l'a déjà jugée ; elle est rejugée à la création du nœud.
      const link = $createRichLinkNode(span.href);
      out.push(link ? link.append($createTextNode(span.text)) : $createTextNode(`[${span.text}](${span.href})`));
      continue;
    }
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

/** La part d'un nœud de feuille à lire : tout le texte, une tranche, ou rien (`null`). */
type Pick = (node: LexicalNode, text: string) => string | null;
const WHOLE: Pick = (_node, text) => text;

function $spansOf(element: ElementNode, pick: Pick, out: RichSpan[] = []): RichSpan[] {
  for (const child of element.getChildren()) {
    if ($isLineBreakNode(child)) {
      if (pick(child, '\n') !== null) out.push({ kind: 'text', text: '\n' });
    } else if ($isTextNode(child)) {
      const text = pick(child, child.getTextContent());
      if (text) out.push({ kind: kindOf(child), text });
    } else if ($isRichLinkNode(child)) {
      // Le texte d'un lien est du texte brut, sur une ligne : ses passages sont réunis, sans marque.
      const text = $spansOf(child, pick).map((s) => s.text).join('').replace(/\n/g, ' ');
      // L'adresse est rejugée à l'écriture : jamais une adresse non sûre n'est écrite comme un lien.
      const safe = safeRichLink(child.getAddress());
      if (text) out.push(safe && !text.includes(']') ? { kind: 'link', text, href: safe.href } : { kind: 'text', text });
    } else if ($isElementNode(child) && !$isListNode(child)) $spansOf(child, pick, out);
  }
  return out;
}

function $itemsOf(list: ElementNode, pick: Pick, out: RichSpan[][] = []): RichSpan[][] {
  for (const item of list.getChildren()) {
    if (!$isElementNode(item)) continue;
    if ($isListNode(item)) {
      $itemsOf(item, pick, out);
      continue;
    }
    out.push($spansOf(item, pick));
    // Liste dans une liste (jamais créée par l'éditeur) : ses éléments suivent, à plat.
    for (const nested of item.getChildren()) if ($isListNode(nested)) $itemsOf(nested, pick, out);
  }
  return out;
}

/** Le contenu de l'éditeur en blocs de la grammaire. */
export function $readBlocks(pick: Pick = WHOLE): RichBlock[] {
  const blocks: RichBlock[] = [];
  for (const node of $getRoot().getChildren()) {
    if ($isListNode(node)) blocks.push({ kind: 'list', ordered: node.getListType() === 'number', items: $itemsOf(node, pick) });
    else if ($isListItemNode(node)) blocks.push({ kind: 'list', ordered: false, items: [$spansOf(node, pick)] });
    else if ($isHeadingNode(node)) blocks.push({ kind: 'heading', spans: $spansOf(node, pick) });
    else if ($isElementNode(node)) blocks.push({ kind: 'paragraph', spans: $spansOf(node, pick) });
    else if ($isTextNode(node)) blocks.push({ kind: 'paragraph', spans: [{ kind: kindOf(node), text: pick(node, node.getTextContent()) ?? '' }] });
  }
  return blocks;
}

/** La sélection en texte avec ses marques (copier, couper) : les seuls passages choisis, dans leurs blocs. */
export function $readSelectionMarks(): string {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || selection.isCollapsed()) return '';
  const [start, end] = selection.isBackward() ? [selection.focus, selection.anchor] : [selection.anchor, selection.focus];
  const chosen = new Set(selection.getNodes().map((n) => n.getKey()));
  return blocksToMarks(
    $readBlocks((node, text) => {
      if (!chosen.has(node.getKey())) return null;
      const from = start.type === 'text' && start.key === node.getKey() ? start.offset : 0;
      const to = end.type === 'text' && end.key === node.getKey() ? end.offset : text.length;
      return text.slice(from, to);
    }),
  );
}

/**
 * Insère un texte à la sélection (collage, dépôt) : lu par la grammaire du noyau, comme au chargement ; ce qui est vu est ce qui
 * sera stocké. Un seul paragraphe s'insère dans la ligne ; plusieurs blocs s'insèrent comme des blocs.
 */
export function $insertMarks(text: string): void {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !text) return;
  const blocks = parseRichText(text);
  const only = blocks.length === 1 ? blocks[0]! : null;
  if (blocks.length === 0) selection.insertText(normalizeRichText(text).replace(/\n+/g, ' '));
  else if (only && only.kind === 'paragraph') selection.insertNodes($spanNodes(only.spans));
  else selection.insertNodes($blockNodes(blocks));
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
