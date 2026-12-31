/**
 * Gardes de l'éditeur riche (EDITEUR, E2 ; sécurité) : tout ce qui entre passe par la grammaire du noyau, tout ce qui sort est du
 * texte avec ses marques.
 *
 * Chemins lus dans Lexical 0.53.0 (`lexical/dist/Lexical.dev.js`, `@lexical/rich-text/dist/LexicalRichText.dev.js`) :
 * - `paste` → `PASTE_COMMAND` ; `drop` → `DROP_COMMAND` ; `copy` → `COPY_COMMAND` ; `cut` → `CUT_COMMAND` ; `dragstart` →
 *   `DRAGSTART_COMMAND` (table des événements de la racine) ;
 * - `beforeinput` : `insertFromPaste` → `PASTE_COMMAND` ; `insertFromDrop`, `insertFromYank`, `insertReplacementText` (correcteur)
 *   → `CONTROLLED_TEXT_INSERTION_COMMAND` avec l'événement ; `formatBold`, `formatItalic`, `formatUnderline`,
 *   `formatStrikeThrough` → `FORMAT_TEXT_COMMAND` ; Ctrl+B, Ctrl+I, Ctrl+U au clavier → `FORMAT_TEXT_COMMAND` ;
 * - le module de texte riche de Lexical répond à ces commandes à la priorité « éditeur » et lit alors son format interne
 *   (un JSON de nœuds), puis le HTML, puis le texte brut.
 * Les gestionnaires ci-dessous sont posés à la priorité la plus haute et rendent `true` : ceux de Lexical ne sont jamais atteints.
 * Seul `text/plain` est lu ou écrit.
 *
 * Étape 4 : Ctrl+U et `formatUnderline` posent le souligné (il est dans la grammaire) ; tout autre format reste refusé.
 */
import {
  $addUpdateTag, $createRangeSelection, $createTextNode, $getNearestNodeFromDOMNode, $getSelection, $isElementNode, $isLineBreakNode, $isRangeSelection,
  $isTextNode, $setSelection,
  COMMAND_PRIORITY_CRITICAL, CONTROLLED_TEXT_INSERTION_COMMAND, COPY_COMMAND, CUT_COMMAND, DRAGSTART_COMMAND, DROP_COMMAND, FORMAT_ELEMENT_COMMAND,
  FORMAT_TEXT_COMMAND, INDENT_CONTENT_COMMAND, INSERT_TAB_COMMAND, OUTDENT_CONTENT_COMMAND, PASTE_COMMAND, PASTE_TAG, ParagraphNode, SET_TEXT_FORMAT_COMMAND,
  TEXT_TYPE_TO_FORMAT, TextNode, mergeRegister,
  type ElementNode, type LexicalEditor, type LexicalNode, type TextFormatType,
} from 'lexical';
import { $isListNode, ListItemNode, ListNode } from '@lexical/list';
import { HeadingNode } from '@lexical/rich-text';
import { normalizeRichText } from '../../../core/domain/rich-text';
import { safeRichLink } from '../../../core/domain/rich-text-links';
import { $insertMarks, $readSelectionMarks, RICH_FORMATS, RICH_HEADING_TAG } from './marks-lexical';
import { splitBlankEdges, underlineFits } from './marks-text';
import { takesDroppedFiles } from '../drop/zone-of';
import { $isRichLinkNode, RichLinkNode } from './RichLinkNode';

const allowed = (format: TextFormatType): boolean => RICH_FORMATS.some(([f]) => f === format);
const bitOf = (format: TextFormatType): number => TEXT_TYPE_TO_FORMAT[format] ?? 0;
/** Bits des formats de la grammaire. */
const ALLOWED_BITS = (): number => RICH_FORMATS.reduce((bits, [f]) => bits | bitOf(f), 0);

/** Le texte brut qu'apporte un événement ; jamais un autre type. */
export function plainTextOf(event: unknown): string {
  const e = event as { clipboardData?: DataTransfer | null; dataTransfer?: DataTransfer | null; data?: string | null } | null;
  const transfer = e?.clipboardData ?? e?.dataTransfer ?? null;
  if (transfer) return transfer.getData('text/plain');
  return typeof e?.data === 'string' ? e.data : '';
}

/** Pose ou retire un format de la grammaire ; un passage ne porte qu'une marque : les autres sont retirées de la sélection. */
function $toggleFormat(format: TextFormatType): void {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return;
  const bit = bitOf(format);
  const turnOn = !selection.hasFormat(format);
  if (selection.isCollapsed()) {
    selection.setFormat(turnOn ? bit : 0);
    return;
  }
  for (const [other] of RICH_FORMATS) if (other !== format) selection.formatText(other, 0);
  selection.formatText(format, turnOn ? bit : 0);
}

/** Texte : aucun format hors grammaire, une seule marque, ni style, ni mode, ni détail. */
function $cleanText(node: TextNode): void {
  const format = node.getFormat();
  // Le texte d'un lien est du texte brut : le lien est sa seule marque.
  const kept = $isRichLinkNode(node.getParent()) ? 0 : (RICH_FORMATS.map(([f]) => bitOf(f)).find((bit) => (format & bit) !== 0) ?? 0);
  if (format !== kept) node.setFormat(kept);
  if (node.getStyle() !== '') node.setStyle('');
  if (node.getMode() !== 'normal') node.setMode('normal');
  if (node.getDetail() !== 0) node.setDetail(0);
}

/**
 * Le signe écrit juste avant (`side` = `last`) ou juste après (`first`) un passage, d'après son voisin : le texte d'un voisin sans
 * marque, sinon un signe de marque (`*`, `[`, `)`) ou un saut de ligne, qui ne collent jamais à un souligné.
 */
function signOf(node: LexicalNode | null, side: 'first' | 'last'): string {
  if ($isLineBreakNode(node)) return '\n';
  if (!$isTextNode(node)) return node ? '*' : '';
  if (node.getFormat() !== 0) return node.hasFormat('underline') ? '' : '*';
  const text = node.getTextContent();
  return side === 'last' ? text.slice(-1) : text.slice(0, 1);
}

/** Le curseur est-il posé, sans sélection, dans ce nœud (la personne y écrit) ? À la fin seulement, si `atEnd`. */
function $caretIn(node: TextNode, atEnd: boolean): boolean {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !selection.isCollapsed() || selection.anchor.key !== node.getKey()) return false;
  return !atEnd || selection.anchor.offset === node.getTextContentSize();
}

/**
 * Souligné : ce qui est vu est ce qui est stocké (`underlineFits`, même règle que l'écriture). Les blancs de bord sortent du
 * souligné ; un souligné collé à une lettre, à un chiffre ou à un `+` (« ré|union| ») est retiré. Pendant la frappe, un souligné
 * fait seulement de blancs, ou son blanc final sous le curseur, restent (l'écriture les sort de la marque).
 */
function $fitUnderline(node: TextNode): void {
  const [lead, core, trail] = splitBlankEdges(node.getTextContent());
  if (!core && $caretIn(node, false)) return;
  if (!underlineFits(lead || signOf(node.getPreviousSibling(), 'last'), core, trail || signOf(node.getNextSibling(), 'first'))) {
    node.setFormat(0);
    return;
  }
  const keepTrail = Boolean(trail) && $caretIn(node, true);
  const cuts = [lead.length, ...(trail && !keepTrail ? [lead.length + core.length] : [])].filter((k) => k > 0 && k < node.getTextContentSize());
  if (!cuts.length) return;
  for (const part of node.splitText(...cuts)) if (!part.getTextContent().trim()) part.setFormat(0);
}

/** Un lien collé derrière « ! » se relirait comme une image écrite, donc en texte : une espace l'en sépare. */
function $spaceBeforeLink(text: TextNode): void {
  if (text.getFormat() === 0 && $isRichLinkNode(text.getNextSibling()) && text.getTextContent().endsWith('!')) text.setTextContent(`${text.getTextContent()} `);
}

/**
 * Format d'une sélection étendue = celui du texte qu'elle couvre (formats communs à ses nœuds de texte non vides). Un format retiré du
 * texte par une garde (souligné collé à une lettre) est ainsi retiré de la sélection : le bouton enfoncé et la frappe qui remplace la
 * sélection suivent le vrai format. Le format en attente d'un curseur sans sélection n'est pas touché.
 */
function $fitSelectionFormat(): void {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || selection.isCollapsed()) return;
  const [start, end] = selection.isBackward() ? [selection.focus, selection.anchor] : [selection.anchor, selection.focus];
  const texts = selection.getNodes().filter((n): n is TextNode => $isTextNode(n) && n.getTextContentSize() > 0
    && !(n.getKey() === start.key && start.type === 'text' && start.offset === n.getTextContentSize())
    && !(n.getKey() === end.key && end.type === 'text' && end.offset === 0));
  if (!texts.length) return;
  const format = texts.reduce((bits, n) => bits & n.getFormat(), ALLOWED_BITS());
  if (selection.format !== format) selection.setFormat(format);
}

/** Texte et ses voisins ramenés à ce qui se relit pareil (souligné, lien après « ! »). */
function $fitText(node: TextNode): void {
  if (!node.isAttached()) return;
  for (const n of [node.getPreviousSibling(), node, node.getNextSibling()]) if ($isTextNode(n) && n.hasFormat('underline') && !$isRichLinkNode(n.getParent())) $fitUnderline(n);
  if (node.isAttached()) $spaceBeforeLink(node);
  $fitSelectionFormat();
}

/** Bloc : ni alignement, ni retrait, ni direction, ni style. */
function $cleanElement(node: ElementNode): void {
  if (node.getFormatType() !== '') node.setFormat('');
  if (node.getIndent() !== 0) node.setIndent(0);
  if (node.getDirection() !== null) node.setDirection(null);
  if (node.getStyle() !== '') node.setStyle('');
  if (node.getTextFormat() & ~ALLOWED_BITS()) node.setTextFormat(node.getTextFormat() & ALLOWED_BITS());
  if (node.getTextStyle() !== '') node.setTextStyle('');
}

/** Un titre ou un élément de liste tient sur une ligne : un saut de ligne y devient une espace. */
function $singleLine(node: ElementNode): void {
  for (const child of node.getChildren()) if ($isLineBreakNode(child)) child.replace($createTextNode(' '));
}

/**
 * Lien : son adresse est rejugée par la règle du noyau à chaque changement, et écrite normalisée. Un lien dont l'adresse n'est pas
 * sûre, dont le texte porte un crochet fermant ou autre chose que du texte, est défait : son texte reste, sans lien.
 */
function $cleanLink(node: RichLinkNode): void {
  const safe = safeRichLink(node.getAddress());
  const children = node.getChildren();
  if (safe && children.every($isTextNode) && !node.getTextContent().includes(']')) {
    if (safe.href !== node.getAddress()) node.setAddress(safe.href);
    const before = node.getPreviousSibling();
    if ($isTextNode(before)) $spaceBeforeLink(before);
    return;
  }
  for (const child of children) node.insertBefore(child);
  node.remove();
}

/** Place le curseur au point d'un dépôt, s'il tombe dans le texte. */
function $selectAtPoint(editor: LexicalEditor, x: number, y: number): void {
  const root = editor.getRootElement();
  const range = root?.ownerDocument.caretRangeFromPoint(x, y) ?? null;
  if (!root || !range || !root.contains(range.startContainer)) return;
  const node = $getNearestNodeFromDOMNode(range.startContainer);
  if (!node) return;
  const selection = $createRangeSelection();
  if ($isTextNode(node)) {
    const offset = Math.min(range.startOffset, node.getTextContentSize());
    selection.anchor.set(node.getKey(), offset, 'text');
    selection.focus.set(node.getKey(), offset, 'text');
  } else if ($isElementNode(node)) {
    const offset = Math.min(range.startOffset, node.getChildrenSize());
    selection.anchor.set(node.getKey(), offset, 'element');
    selection.focus.set(node.getKey(), offset, 'element');
  } else return;
  $setSelection(selection);
}

/** Pose les gardes sur un éditeur ; rend la fonction qui les retire. */
export function registerRichGuards(editor: LexicalEditor): () => void {
  const refuse = (): boolean => true;
  return mergeRegister(
    // Formats : ceux de la grammaire seulement (Ctrl+B, Ctrl+I, barre, `beforeinput`) ; tout autre est refusé sans effet.
    editor.registerCommand(FORMAT_TEXT_COMMAND, (format) => {
      if (allowed(format)) $toggleFormat(format);
      return true;
    }, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(SET_TEXT_FORMAT_COMMAND, refuse, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(FORMAT_ELEMENT_COMMAND, refuse, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(INDENT_CONTENT_COMMAND, refuse, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(OUTDENT_CONTENT_COMMAND, refuse, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(INSERT_TAB_COMMAND, refuse, COMMAND_PRIORITY_CRITICAL),
    // Collage : `text/plain` seulement, lu par la grammaire du noyau ; ni fichier, ni HTML, ni format interne de Lexical.
    editor.registerCommand(PASTE_COMMAND, (event) => {
      event.preventDefault();
      $addUpdateTag(PASTE_TAG);
      $insertMarks(plainTextOf(event));
      return true;
    }, COMMAND_PRIORITY_CRITICAL),
    // Dépôt : comme le collage, au point du dépôt. Un fichier déposé n'apporte rien au texte ; la fiche autour peut le prendre (D-930).
    editor.registerCommand(DROP_COMMAND, (event) => {
      if (takesDroppedFiles(event)) return true;
      event.preventDefault();
      const text = plainTextOf(event);
      if (!text) return true;
      $selectAtPoint(editor, event.clientX, event.clientY);
      $addUpdateTag(PASTE_TAG);
      $insertMarks(text);
      return true;
    }, COMMAND_PRIORITY_CRITICAL),
    // Aucun glisser depuis l'éditeur : le navigateur y joindrait le HTML de la sélection.
    editor.registerCommand(DRAGSTART_COMMAND, (event) => {
      event.preventDefault();
      return true;
    }, COMMAND_PRIORITY_CRITICAL),
    // Insertion par un événement (dépôt natif, correcteur, collage du tampon) : `text/plain` ou `event.data`, rien d'autre.
    editor.registerCommand(CONTROLLED_TEXT_INSERTION_COMMAND, (eventOrText) => {
      if (typeof eventOrText === 'string') return false; // frappe : texte seul, inséré par Lexical
      const text = plainTextOf(eventOrText);
      const selection = $getSelection();
      if (!text || !$isRangeSelection(selection)) return true;
      if (eventOrText.inputType === 'insertReplacementText') selection.insertText(normalizeRichText(text).replace(/\n+/g, ' '));
      else $insertMarks(text);
      return true;
    }, COMMAND_PRIORITY_CRITICAL),
    // Copier, couper : le texte avec ses marques, en `text/plain` seulement.
    editor.registerCommand(COPY_COMMAND, (event) => {
      const transfer = (event as { clipboardData?: DataTransfer | null } | null)?.clipboardData ?? null;
      if (!event || !transfer) return true;
      event.preventDefault();
      transfer.setData('text/plain', $readSelectionMarks());
      return true;
    }, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(CUT_COMMAND, (event) => {
      const transfer = (event as { clipboardData?: DataTransfer | null } | null)?.clipboardData ?? null;
      if (!event || !transfer) return true;
      event.preventDefault();
      transfer.setData('text/plain', $readSelectionMarks());
      const selection = $getSelection();
      if ($isRangeSelection(selection) && !selection.isCollapsed()) selection.removeText();
      return true;
    }, COMMAND_PRIORITY_CRITICAL),
    // Défense en profondeur : même si un nœud arrivait par un autre chemin, il est ramené à la grammaire.
    editor.registerNodeTransform(TextNode, (node) => {
      $cleanText(node);
      $fitText(node);
    }),
    editor.registerNodeTransform(RichLinkNode, $cleanLink),
    editor.registerNodeTransform(ParagraphNode, $cleanElement),
    editor.registerNodeTransform(HeadingNode, (node) => {
      $cleanElement(node);
      $singleLine(node);
      if (node.getTag() !== RICH_HEADING_TAG) node.setTag(RICH_HEADING_TAG);
    }),
    editor.registerNodeTransform(ListNode, (node) => {
      $cleanElement(node);
      if (node.getListType() === 'check') node.setListType('bullet');
      if (node.getStart() !== 1) node.setStart(1);
    }),
    editor.registerNodeTransform(ListItemNode, (node) => {
      $cleanElement(node);
      $singleLine(node);
      // Pas de liste dans une liste : les éléments d'une liste imbriquée remontent à la suite.
      for (const child of node.getChildren()) {
        if (!$isListNode(child)) continue;
        let after: ElementNode = node;
        for (const item of child.getChildren()) {
          if (!$isElementNode(item)) continue;
          after.insertAfter(item);
          after = item;
        }
        child.remove();
      }
    }),
  );
}
