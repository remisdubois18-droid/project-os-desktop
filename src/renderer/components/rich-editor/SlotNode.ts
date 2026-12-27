/**
 * Donnée placée dans une page (D-677) : la personne lit son nom (« ‹Projet — Nom› »), le document garde son repère `{{…}}`. Un nœud de texte
 * d'un seul tenant : il se met en gras ou en couleur comme un mot, et s'efface d'un coup.
 */
import { $applyNodeReplacement, $getPreviousSelection, $getSelection, $isRangeSelection, TextNode, type EditorConfig, type LexicalNode, type NodeKey, type PointType, type RangeSelection, type SerializedTextNode } from 'lexical';

export class SlotNode extends TextNode {
  __raw: string;

  static override getType(): string {
    return 'page-slot';
  }
  static override clone(node: SlotNode): SlotNode {
    return new SlotNode(node.__text, node.__raw, node.__key);
  }
  constructor(name = '', raw = '', key?: NodeKey) {
    super(name, key);
    this.__raw = raw;
  }
  override afterCloneFrom(prev: this): void {
    super.afterCloneFrom(prev);
    this.__raw = prev.__raw;
  }
  override createDOM(config: EditorConfig): HTMLElement {
    const dom = super.createDOM(config);
    dom.classList.add('page-slot');
    return dom;
  }
  static override importDOM(): null {
    return null;
  }
  static override importJSON(_json: SerializedTextNode): SlotNode {
    throw new Error('Une donnée placée ne se lit pas depuis un presse-papiers.');
  }
  /** Repère écrit dans le document. */
  getRaw(): string {
    return this.getLatest().__raw;
  }
  override canInsertTextBefore(): boolean {
    return false;
  }
  override canInsertTextAfter(): boolean {
    return false;
  }
}

export const $isSlotNode = (node: LexicalNode | null | undefined): node is SlotNode => node instanceof SlotNode;

export function $createSlotNode(name: string, raw: string, like?: TextNode): SlotNode {
  const node = $applyNodeReplacement(new SlotNode(name, raw)).setMode('token');
  return like ? node.setFormat(like.getFormat()).setStyle(like.getStyle()) : node;
}

/** Texte lu dans ces nœuds, chaque nom de donnée rendu à son repère. */
export function $writtenText(text: string, nodes: readonly LexicalNode[]): string {
  let out = text;
  let at = 0;
  for (const n of nodes) {
    if (!$isSlotNode(n)) continue;
    const name = n.getTextContent();
    const i = out.indexOf(name, at);
    if (i < 0) continue;
    out = out.slice(0, i) + n.getRaw() + out.slice(i + name.length);
    at = i + n.getRaw().length;
  }
  return out;
}

const $midSlot = (point: PointType): SlotNode | null => {
  const node = point.getNode();
  return $isSlotNode(node) && point.offset > 0 && point.offset < node.getTextContentSize() ? node : null;
};
const $to = (point: PointType, node: SlotNode, end: boolean) => point.set(node.getKey(), end ? node.getTextContentSize() : 0, 'text');

/** Une sélection ne coupe jamais un nom de donnée : choisi en partie, il l'est en entier ; un curseur posé dedans va au bord le plus proche. */
export function $wholeSlots(selection = $getSelection()): void {
  if (!$isRangeSelection(selection)) return;
  const { anchor, focus } = selection;
  const [a, f] = [$midSlot(anchor), $midSlot(focus)];
  if (selection.isCollapsed()) {
    if (!a) return;
    const end = anchor.offset * 2 >= a.getTextContentSize();
    $to(anchor, a, end);
    $to(focus, a, end);
    return;
  }
  const backward = selection.isBackward();
  if (a) $to(anchor, a, backward);
  if (f) $to(focus, f, !backward);
}

/** D'où vient le curseur, en caractères du nom : `0` d'avant lui, sa longueur d'après lui ; `null` : d'ailleurs. */
function $originIn(slot: SlotNode): number | null {
  const was = $getPreviousSelection();
  if (!$isRangeSelection(was)) return null;
  const { key, offset, type } = was.focus;
  const size = slot.getTextContentSize();
  if (key === slot.getKey()) return offset;
  if (type === 'element') return key === slot.getParent()?.getKey() ? (offset > slot.getIndexWithinParent() ? size : 0) : null;
  if (key === slot.getPreviousSibling()?.getKey()) return 0;
  return key === slot.getNextSibling()?.getKey() ? size : null;
}

/** Curseur ou bout de sélection entré dans un nom : il le traverse d'un coup, dans le sens de son mouvement (flèches, souris). */
export function $crossSlot(): void {
  const s = $getSelection();
  if (!$isRangeSelection(s)) return;
  const slot = $midSlot(s.focus);
  if (slot) {
    const collapsed = s.isCollapsed();
    const origin = $originIn(slot);
    // Un pas au clavier va d'un caractère ; un clic au milieu du nom garde le bord le plus proche.
    if (origin !== null && (!collapsed || Math.abs(s.focus.offset - origin) === 1)) {
      const end = s.focus.offset > origin;
      $to(s.focus, slot, end);
      if (collapsed) $to(s.anchor, slot, end);
    }
  }
  $wholeSlots(s);
}

/** Texte choisi, chaque nom touché pris en entier ; se lit sans rien changer à la page. */
export function $wholeSelectedText(selection: RangeSelection): string {
  const copy = selection.clone();
  $wholeSlots(copy);
  return copy.getTextContent();
}
