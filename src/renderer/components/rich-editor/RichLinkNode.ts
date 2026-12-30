/**
 * Nœud de lien de l'éditeur riche (EDITEUR, étape 4) : un passage de texte qui porte une adresse SÛRE. Nœud propre, à la place de
 * celui de Lexical : il se rend par un simple `span` et n'écrit jamais l'attribut d'adresse des liens du navigateur ; un clic dans
 * l'éditeur n'ouvre donc rien (il place le curseur). Il n'est jamais créé depuis du HTML.
 */
import { $applyNodeReplacement, ElementNode, type LexicalNode, type NodeKey, type SerializedElementNode } from 'lexical';
import { citedId, pageAddress } from '../../../core/documents/citations';
import { safeRichLink } from '../../../core/domain/rich-text-links';

/** Un lien montre son adresse ; une fiche citée (D-1080), le geste qui l'ouvre. */
const describe = (el: HTMLElement, address: string): void => {
  const cited = citedId(address);
  el.title = cited ? 'Fiche du projet : Ctrl + clic pour l’ouvrir' : address;
  if (cited) el.dataset.cite = cited;
  else delete el.dataset.cite;
};

export type SerializedRichLinkNode = SerializedElementNode & { address: string };

export class RichLinkNode extends ElementNode {
  __address: string;

  static override getType(): string {
    return 'rich-link';
  }
  static override clone(node: RichLinkNode): RichLinkNode {
    return new RichLinkNode(node.__address, node.__key);
  }
  constructor(address = '', key?: NodeKey) {
    super(key);
    this.__address = address;
  }
  override createDOM(): HTMLElement {
    const el = document.createElement('span');
    el.className = 'rich-editor-link';
    describe(el, this.__address);
    return el;
  }
  override updateDOM(prev: this, dom: HTMLElement): boolean {
    if (prev.__address !== this.__address) describe(dom, this.__address);
    return false;
  }
  /** Jamais créé depuis du HTML collé ou déposé. */
  static override importDOM(): null {
    return null;
  }
  static override importJSON(json: SerializedRichLinkNode): RichLinkNode {
    // Une adresse non sûre donne un nœud sans adresse, que la transformation de garde défait aussitôt.
    return new RichLinkNode(safeRichLink(json.address)?.href ?? '').updateFromJSON(json);
  }
  override exportJSON(): SerializedRichLinkNode {
    return { ...super.exportJSON(), address: this.getAddress() };
  }
  getAddress(): string {
    return this.getLatest().__address;
  }
  setAddress(address: string): this {
    const writable = this.getWritable();
    writable.__address = address;
    return writable;
  }
  override isInline(): true {
    return true;
  }
  override canBeEmpty(): false {
    return false;
  }
  override canInsertTextBefore(): false {
    return false;
  }
  override canInsertTextAfter(): false {
    return false;
  }
}

/** Seule façon de créer un lien : l'adresse est jugée par la règle du noyau ; refusée, aucun nœud n'est créé. */
export function $createRichLinkNode(address: string): RichLinkNode | null {
  const safe = safeRichLink(address);
  return safe ? $applyNodeReplacement(new RichLinkNode(safe.href)) : null;
}

/** Lien d'une page du projet : une adresse sûre, ou une fiche citée (D-1080). Les autres textes riches n'admettent que la première. */
export function $createPageLinkNode(address: string): RichLinkNode | null {
  const href = pageAddress(address);
  return href ? $applyNodeReplacement(new RichLinkNode(href)) : null;
}

export function $isRichLinkNode(node: LexicalNode | null | undefined): node is RichLinkNode {
  return node instanceof RichLinkNode;
}
