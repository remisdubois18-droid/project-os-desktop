/**
 * Nœuds de l'éditeur de page (D-590). Une page est une suite plate de blocs, comme le document Word :
 * - `PageTextNode` : texte que la personne écrit (titre, intertitre, paragraphe, élément de liste, case, citation, encadré, code) ;
 *   sa forme est une propriété du bloc, changer de forme ne touche pas au texte ;
 * - `PageWidgetNode` : bloc qui ne s'écrit pas au fil du texte (champ, valeur reliée, tableau, trait, passage verrouillé), dessiné par
 *   React dans sa place (`PageWidget.tsx`).
 * Chaque bloc porte son rang dans la version de départ (`from`), ou celui du bloc dont il prend la mise en forme (`like`).
 * Aucun nœud ne se crée depuis du HTML.
 */
import { $applyNodeReplacement, DecoratorNode, ParagraphNode, type EditorConfig, type Klass, type LexicalEditor, type LexicalNode, type LexicalNodeReplacement, type NodeKey, type RangeSelection, type SerializedLexicalNode } from 'lexical';
import type { NativeAlign, NativeBlock, NativeLevel, NativeRole } from '../../../../core/contracts/api/documents';
import { RichLinkNode } from '../RichLinkNode';
import { SlotNode } from '../SlotNode';
import type { TableRanks } from '../../../../core/documents/native-draft';

/** Forme d'un bloc de texte. `level` absent sur un intertitre : intertitre des modèles, montré comme un niveau 1. */
export interface TextShape {
  kind: 'title' | 'heading' | 'text';
  level?: NativeLevel;
  role?: NativeRole;
  depth?: number;
  /** Absent : à gauche. */
  align?: NativeAlign;
}
export const PLAIN: TextShape = { kind: 'text' };
export const isListed = (s: TextShape): boolean => s.role === 'bullet' || s.role === 'number' || s.role === 'todo' || s.role === 'done';

/** Une forme, avec l'alignement qu'avait le bloc : changer de forme ne déplace pas le texte. */
export const alignedAs = (shape: TextShape, was: Pick<TextShape, 'align'>): TextShape => {
  const { align: _left, ...rest } = shape;
  return was.align ? { ...rest, align: was.align } : rest;
};

/** Origine d'un bloc dans la version de départ. */
export interface Origin {
  from: number | null;
  like: number | null;
}
const NEW: Origin = { from: null, like: null };

const tagOf = (s: TextShape): string => (s.kind === 'title' ? 'h3' : s.kind === 'heading' ? `h${3 + (s.level ?? 1)}` : s.role === 'quote' ? 'blockquote' : 'p');

function dress(dom: HTMLElement, s: TextShape): void {
  dom.className = `page-block page-${s.kind === 'text' ? (s.role ?? 'text') : s.kind === 'title' ? 'title' : `h${s.level ?? 1}`}`;
  dom.style.setProperty('--depth', String(s.depth ?? 0));
  dom.style.textAlign = s.align ?? '';
}

export class PageTextNode extends ParagraphNode {
  __shape: TextShape;
  __origin: Origin;

  static override getType(): string {
    return 'page-text';
  }
  static override clone(node: PageTextNode): PageTextNode {
    return new PageTextNode(node.__shape, node.__origin, node.__key);
  }
  constructor(shape: TextShape = PLAIN, origin: Origin = NEW, key?: NodeKey) {
    super(key);
    this.__shape = shape;
    this.__origin = origin;
  }
  override afterCloneFrom(prev: this): void {
    super.afterCloneFrom(prev);
    this.__shape = prev.__shape;
    this.__origin = prev.__origin;
  }
  override createDOM(_config: EditorConfig): HTMLElement {
    const dom = document.createElement(tagOf(this.__shape));
    dress(dom, this.__shape);
    return dom;
  }
  override updateDOM(prev: this, dom: HTMLElement): boolean {
    if (tagOf(prev.__shape) !== tagOf(this.__shape)) return true;
    if (prev.__shape !== this.__shape) dress(dom, this.__shape);
    return false;
  }
  static override importDOM(): null {
    return null;
  }
  getShape(): TextShape {
    return this.getLatest().__shape;
  }
  setShape(shape: TextShape): this {
    const w = this.getWritable();
    w.__shape = shape;
    return w;
  }
  getOrigin(): Origin {
    return this.getLatest().__origin;
  }
  setOrigin(origin: Origin): this {
    const w = this.getWritable();
    w.__origin = origin;
    return w;
  }
  /** Entrée : une liste continue, une case neuve n'est pas cochée ; après un titre ou un encadré vient un paragraphe. */
  override insertNewAfter(selection?: RangeSelection, restoreSelection = true): PageTextNode {
    const shape = this.getShape();
    const { from, like } = this.getOrigin();
    const inherited: Origin = { from: null, like: from ?? like };
    const point = selection?.anchor;
    const empty = this.isEmpty();
    const atStart = !empty && !!point && point.offset === 0 && (point.key === this.getKey() || this.getFirstDescendant()?.getKey() === point.key);
    const last = this.getLastDescendant();
    const atEnd = empty || !point || (point.key === this.getKey() ? point.offset >= this.getChildrenSize() : last?.getKey() === point.key && point.offset >= last.getTextContentSize());
    // Un paragraphe garde l'alignement de celui qu'il suit ; après un titre centré, le texte revient à gauche.
    const next = $createPageTextNode(shape.kind === 'text' ? alignedAs(PLAIN, shape) : PLAIN, inherited);
    if (atStart) {
      // Le texte descend avec sa forme et son rang ; une ligne vide prend sa place au-dessus.
      next.setShape(shape).setOrigin({ from, like });
      this.setShape(isListed(shape) ? { ...shape, role: shape.role === 'done' ? 'todo' : shape.role! } : alignedAs(PLAIN, shape)).setOrigin(inherited);
    } else if (isListed(shape)) next.setShape({ ...shape, role: shape.role === 'done' ? 'todo' : shape.role! });
    else if (!atEnd) next.setShape(shape);
    this.insertAfter(next, restoreSelection);
    return next;
  }
  /** Retour arrière en tête de bloc : un cran de retrait en moins, puis un paragraphe ordinaire, puis la fusion avec le bloc d'avant. */
  override collapseAtStart(): boolean {
    const shape = this.getShape();
    if (shape.depth) {
      this.setShape({ ...shape, depth: shape.depth - 1 });
      return true;
    }
    if (shape.kind !== 'text' || shape.role) {
      this.setShape(alignedAs(PLAIN, shape));
      return true;
    }
    return super.collapseAtStart();
  }
}

export function $createPageTextNode(shape: TextShape = PLAIN, origin: Origin = NEW): PageTextNode {
  return $applyNodeReplacement(new PageTextNode(shape, origin));
}
export function $isPageTextNode(node: LexicalNode | null | undefined): node is PageTextNode {
  return node instanceof PageTextNode;
}

/** Contenu d'un bloc dessiné par React. */
export interface WidgetData extends TableRanks {
  block: NativeBlock;
}

export class PageWidgetNode extends DecoratorNode<WidgetData> {
  __data: WidgetData;
  __origin: Origin;

  static override getType(): string {
    return 'page-widget';
  }
  static override clone(node: PageWidgetNode): PageWidgetNode {
    return new PageWidgetNode(node.__data, node.__origin, node.__key);
  }
  static override importDOM(): null {
    return null;
  }
  static override importJSON(_json: SerializedLexicalNode): PageWidgetNode {
    throw new Error('Un bloc de page ne se lit pas depuis un presse-papiers.');
  }
  constructor(data: WidgetData = { block: { kind: 'divider' } }, origin: Origin = NEW, key?: NodeKey) {
    super(key);
    this.__data = data;
    this.__origin = origin;
  }
  override afterCloneFrom(prev: this): void {
    super.afterCloneFrom(prev);
    this.__data = prev.__data;
    this.__origin = prev.__origin;
  }
  override createDOM(): HTMLElement {
    const dom = document.createElement('div');
    dom.className = `page-block page-widget page-widget-${this.__data.block.kind}`;
    return dom;
  }
  override updateDOM(): false {
    return false;
  }
  override decorate(_editor: LexicalEditor): WidgetData {
    return this.getLatest().__data;
  }
  override isInline(): false {
    return false;
  }
  override getTextContent(): string {
    return '\n';
  }
  getWidget(): WidgetData {
    return this.getLatest().__data;
  }
  setWidget(data: WidgetData): this {
    const w = this.getWritable();
    w.__data = data;
    return w;
  }
  getOrigin(): Origin {
    return this.getLatest().__origin;
  }
}

export function $createPageWidgetNode(data: WidgetData, origin: Origin = NEW): PageWidgetNode {
  return $applyNodeReplacement(new PageWidgetNode(data, origin));
}
export function $isPageWidgetNode(node: LexicalNode | null | undefined): node is PageWidgetNode {
  return node instanceof PageWidgetNode;
}
export type PageNode = PageTextNode | PageWidgetNode;
export const $isPageNode = (node: LexicalNode | null | undefined): node is PageNode => $isPageTextNode(node) || $isPageWidgetNode(node);

/** Nœuds déclarés. Un paragraphe que Lexical crée de lui-même est toujours un bloc de page. */
export const PAGE_NODES: ReadonlyArray<Klass<LexicalNode> | LexicalNodeReplacement> = [
  PageTextNode,
  PageWidgetNode,
  RichLinkNode,
  SlotNode,
  { replace: ParagraphNode, with: () => new PageTextNode(), withKlass: PageTextNode },
];
