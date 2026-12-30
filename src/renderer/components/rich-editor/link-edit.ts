/**
 * Gestes du lien dans l'éditeur riche (EDITEUR, étape 4) : lire le lien sous la sélection, le poser, le changer, le retirer. Toute
 * adresse passe par `$createRichLinkNode`, donc par la règle du noyau.
 */
import { $createTextNode, $getSelection, $isRangeSelection, type LexicalNode } from 'lexical';
import { $createRichLinkNode, $isRichLinkNode, type RichLinkNode } from './RichLinkNode';
import { $isSlotNode, $wholeSelectedText, $wholeSlots, $writtenText } from './SlotNode';

function $linkOf(node: LexicalNode | null): RichLinkNode | null {
  for (let n: LexicalNode | null = node; n; n = n.getParent()) if ($isRichLinkNode(n)) return n;
  return null;
}

/** Le lien que touche la sélection, s'il y en a un seul et qu'elle n'en sort pas. */
export function $selectedLink(): RichLinkNode | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return null;
  const a = $linkOf(selection.anchor.getNode());
  const b = $linkOf(selection.focus.getNode());
  return a && b && a.is(b) ? a : null;
}

/** Ce que la fenêtre « Lien » montre à l'ouverture : le texte choisi (ou celui du lien) et l'adresse du lien, s'il existe. */
export function $linkDraft(): { text: string; address: string; existing: boolean } {
  const link = $selectedLink();
  if (link) return { text: link.getTextContent(), address: link.getAddress(), existing: true };
  const selection = $getSelection();
  return { text: $isRangeSelection(selection) ? $wholeSelectedText(selection) : '', address: '', existing: false };
}

/** Le texte d'un lien : non vide, sur une ligne, sans crochet fermant (la grammaire n'a pas d'échappement). */
export const linkTextAllowed = (text: string): boolean => text.trim() !== '' && !/[\]\n\r]/.test(text);

/** Pose le lien à la place de la sélection, ou change le lien sous le curseur. Rend `false` si l'adresse ou le texte est refusé. */
export function $applyLink(text: string, address: string): boolean {
  if (!linkTextAllowed(text)) return false;
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return false;
  $wholeSlots(selection);
  const fresh = $createRichLinkNode(address);
  if (!fresh) return false;
  const existing = $selectedLink();
  if (existing) {
    existing.setAddress(fresh.getAddress());
    if (existing.getTextContent() !== text) {
      // Le nouveau texte d'abord : un lien vidé, même un instant, disparaît (`canBeEmpty`).
      const old = existing.getChildren();
      existing.append($createTextNode($writtenText(text, existing.getAllTextNodes())));
      for (const child of old) child.remove();
    }
    existing.selectEnd();
    return true;
  }
  fresh.append($createTextNode($writtenText(text, selection.getNodes())));
  selection.insertNodes([fresh]);
  return true;
}

/** Vrai si une donnée placée est choisie, même en partie : un lien ne se remplit pas (D-1278). */
export function $slotChosen(): boolean {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || selection.isCollapsed()) return false;
  const [from, to] = selection.isBackward() ? [selection.focus, selection.anchor] : [selection.anchor, selection.focus];
  return selection.getNodes().some((n) => $isSlotNode(n) && !(from.key === n.getKey() && from.offset === n.getTextContentSize()) && !(to.key === n.getKey() && to.offset === 0));
}

/**
 * Place une donnée au curseur, jamais dans un lien, qui ne se remplit pas (D-1278) : au bord d'un lien elle va à côté, ailleurs juste
 * après lui. Rend vrai si elle n'est pas là où était le curseur.
 */
export function $insertBesideLink(text: string): boolean {
  let selection = $getSelection();
  if (!$isRangeSelection(selection)) return false;
  if (!selection.isCollapsed() && ($linkOf(selection.anchor.getNode()) || $linkOf(selection.focus.getNode()))) {
    // Un nom de donnée part entier : ses morceaux ne voudraient plus rien dire.
    $wholeSlots(selection);
    selection.removeText();
    selection = $getSelection();
    if (!$isRangeSelection(selection)) return false;
  }
  const link = $linkOf(selection.anchor.getNode());
  if (!link) {
    selection.insertText(text);
    return false;
  }
  const { before, after } = $aroundCaret(link, selection.anchor.getNode(), selection.anchor.offset);
  const moved = before && after;
  const node = $createTextNode(moved && !/\s$/.test(link.getTextContent()) ? ` ${text}` : text);
  if (before) link.insertAfter(node);
  else link.insertBefore(node);
  node.selectEnd();
  return moved;
}

/** Reste-t-il du texte du lien avant le curseur, et après lui ? */
function $aroundCaret(link: RichLinkNode, at: LexicalNode, offset: number): { before: boolean; after: boolean } {
  const size = (nodes: readonly LexicalNode[]) => nodes.reduce((n, x) => n + x.getTextContentSize(), 0);
  const passed = at.is(link) ? size(link.getChildren().slice(0, offset)) : size(at.getPreviousSiblings()) + offset;
  return { before: passed > 0, after: passed < link.getTextContentSize() };
}

/** Retire le lien sous le curseur : son texte reste. */
export function $removeLink(): void {
  const link = $selectedLink();
  if (!link) return;
  for (const child of link.getChildren()) link.insertBefore(child);
  link.remove();
}
