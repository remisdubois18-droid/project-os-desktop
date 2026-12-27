/**
 * Gestes du lien dans l'éditeur riche (EDITEUR, étape 4) : lire le lien sous la sélection, le poser, le changer, le retirer. Toute
 * adresse passe par `$createRichLinkNode`, donc par la règle du noyau.
 */
import { $createTextNode, $getSelection, $isRangeSelection, type LexicalNode } from 'lexical';
import { $createRichLinkNode, $isRichLinkNode, type RichLinkNode } from './RichLinkNode';
import { $wholeSelectedText, $wholeSlots, $writtenText } from './SlotNode';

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
      const written = $writtenText(text, existing.getAllTextNodes());
      existing.clear();
      existing.append($createTextNode(written));
    }
    existing.selectEnd();
    return true;
  }
  fresh.append($createTextNode($writtenText(text, selection.getNodes())));
  selection.insertNodes([fresh]);
  return true;
}

/** Retire le lien sous le curseur : son texte reste. */
export function $removeLink(): void {
  const link = $selectedLink();
  if (!link) return;
  for (const child of link.getChildren()) link.insertBefore(child);
  link.remove();
}
