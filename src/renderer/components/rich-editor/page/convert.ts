/**
 * Passage entre les blocs du document et les nœuds de l'éditeur de page (D-590). Lire puis relire une page ne change rien : un bloc
 * que la personne n'a pas touché garde le bloc même de la version de départ, donc les octets de Word.
 */
import { $createLineBreakNode, $createTextNode, $getRoot, $isElementNode, $isLineBreakNode, $isTextNode, type ElementNode, type LexicalNode, type TextFormatType, type TextNode } from 'lexical';
import { NATIVE_TEXT_SIZE, type NativeBlock, type NativeFormat, type NativeSpan } from '../../../../core/contracts/api/documents';
import { paintOf, spanFormats, spanOf, type Paint } from '../../../../core/documents/native-spans';
import { pageAddress } from '../../../../core/documents/citations';
import { $createPageLinkNode, $isRichLinkNode } from '../RichLinkNode';
import { $createSlotNode, $isSlotNode } from '../SlotNode';
import { PLACEHOLDER_RE } from '../../../../core/documents/wordml-slots';
import { differs, flowSpans, type DraftBlock } from '../../../../core/documents/native-draft';
import { $createPageTextNode, $createPageWidgetNode, $isPageNode, $isPageTextNode, type Origin, type PageNode, type TextShape, type WidgetData } from './nodes';

export const FORMATS: ReadonlyArray<[TextFormatType, NativeFormat]> = [['bold', 'strong'], ['italic', 'em'], ['underline', 'u'], ['strikethrough', 's']];

/** Couleurs et taille d'un passage dans le style d'un nœud de texte : des propriétés à soi, dessinées par `page-editor.css` dans les deux thèmes. */
export const inkStyle = ({ color, fill, size }: Paint): string => [color && `--ink: #${color}`, fill && `--fill: #${fill}`, size && `--size: ${size}`].filter(Boolean).join('; ');
export function paintOfStyle(style: string): Paint {
  const read = (name: string) => new RegExp(`(?:^|;)\\s*--${name}:\\s*#([\\dA-F]{6})\\s*(?:;|$)`, 'i').exec(style)?.[1]?.toUpperCase();
  const [color, fill] = [read('ink'), read('fill')];
  const size = Number(/(?:^|;)\s*--size:\s*(\d{1,2}(?:\.5)?)\s*(?:;|$)/.exec(style)?.[1] ?? 0);
  return paintOf({ ...(color ? { color } : {}), ...(fill ? { fill } : {}), ...(size >= NATIVE_TEXT_SIZE.min && size <= NATIVE_TEXT_SIZE.max ? { size } : {}) });
}

/** Bloc prêt à entrer dans la page. */
export interface Placed extends WidgetData, Origin {}

/** Le bloc s'écrit-il au fil du texte ? Un champ, un tableau, un trait, un passage verrouillé ou une valeur reliée ont leur propre dessin. */
export const isWritten = (b: NativeBlock): b is Extract<NativeBlock, { kind: 'title' | 'heading' | 'text' }> => (b.kind === 'title' || b.kind === 'heading' || b.kind === 'text') && b.links.length === 0;

export function $textNodes(text: string, formats: readonly NativeFormat[] = [], paint: Paint = {}): LexicalNode[] {
  return text.split('\n').flatMap((piece, i) => {
    const out: LexicalNode[] = i > 0 ? [$createLineBreakNode()] : [];
    if (!piece) return out;
    const node = $createTextNode(piece);
    for (const [format, f] of FORMATS) if (formats.includes(f)) node.toggleFormat(format);
    node.setStyle(inkStyle(paint));
    return [...out, node];
  });
}

export function $spanNodes(spans: readonly NativeSpan[]): LexicalNode[] {
  return spans.flatMap((s) => {
    const nodes = $textNodes(s.text, spanFormats(s), s);
    const link = s.href === undefined ? null : $createPageLinkNode(s.href);
    return link && nodes.length ? [link.append(...nodes)] : nodes;
  });
}

export const shapeOf = (b: Extract<NativeBlock, { kind: 'title' | 'heading' | 'text' }>): TextShape =>
  ({ ...(b.kind === 'text' ? { kind: 'text' as const, ...(b.role ? { role: b.role } : {}), ...(b.depth ? { depth: b.depth } : {}) } : { kind: b.kind, ...(b.kind === 'heading' && b.level ? { level: b.level } : {}) }), ...(b.align ? { align: b.align } : {}) });

export function $nodeOf(p: Placed): PageNode {
  const { from, like, ...data } = p;
  if (!isWritten(p.block)) return $createPageWidgetNode(data, { from, like });
  const node = $createPageTextNode(shapeOf(p.block), { from, like });
  return node.append(...(p.block.kind === 'text' ? $spanNodes(p.block.spans) : $textNodes(p.block.text)));
}

/** Remplace toute la page par le brouillon donné. */
export function $loadPage(draft: readonly DraftBlock[]): void {
  const root = $getRoot().clear();
  root.append(...draft.map(({ from, like, block, rowsFrom, columnsFrom }) => $nodeOf({ block, from, like: like ?? null, ...(rowsFrom ? { rowsFrom } : {}), ...(columnsFrom ? { columnsFrom } : {}) })));
  if (root.isEmpty()) root.append($createPageTextNode());
}

const formatsOf = (node: TextNode): NativeFormat[] => FORMATS.filter(([f]) => node.hasFormat(f)).map(([, f]) => f);

/** Nom d'une donnée d'après son repère `{{…}}` ; le repère lui-même : elle n'est pas reliée, il reste écrit. */
export type NameOf = (raw: string) => string;

/** Chaque repère relié d'un texte devient le nom de sa donnée (D-677). */
export function $nameSlots(node: TextNode, nameOf: NameOf): void {
  if ($isSlotNode(node) || node.isComposing()) return;
  const text = node.getTextContent();
  for (const m of text.matchAll(PLACEHOLDER_RE)) {
    const name = nameOf(m[0]);
    if (name === m[0]) continue;
    const end = m.index + m[0].length;
    const target = node.splitText(...[m.index, end].filter((x) => x > 0 && x < text.length)).at(m.index > 0 ? 1 : 0)!;
    target.replace($createSlotNode(name, m[0], target));
    return; // Ce qui suit est un autre nœud, relu à son tour.
  }
}

/** Les liaisons ont changé : noms remis à jour, repères reliés depuis, repères qui ne le sont plus. */
export function $renameSlots(nameOf: NameOf): void {
  for (const node of $getRoot().getAllTextNodes()) {
    if (!$isSlotNode(node)) {
      $nameSlots(node, nameOf);
      continue;
    }
    const raw = node.getRaw();
    const name = nameOf(raw);
    if (name === raw) node.replace($createTextNode(raw).setFormat(node.getFormat()).setStyle(node.getStyle()));
    else if (name !== node.getTextContent()) node.setTextContent(name);
  }
}

/** Part d'un nœud de feuille à lire : tout le texte, une tranche, ou rien (`null`). */
export type Pick = (node: LexicalNode, text: string) => string | null;
const WHOLE: Pick = (_node, text) => text;

export function $spansOf(element: ElementNode, pick: Pick = WHOLE, href?: string): NativeSpan[] {
  const out = element.getChildren().flatMap((child): NativeSpan[] => {
    if ($isLineBreakNode(child)) return pick(child, '\n') === null ? [] : [spanOf('\n', [], href)];
    // Une donnée placée se lit par son repère, entière dès qu'un bout en est pris.
    if ($isSlotNode(child)) return [spanOf(pick(child, child.getTextContent()) ? child.getRaw() : '', formatsOf(child), href, paintOfStyle(child.getStyle()))];
    if ($isTextNode(child)) return [spanOf(pick(child, child.getTextContent()) ?? '', formatsOf(child), href, paintOfStyle(child.getStyle()))];
    // L'adresse est rejugée à l'écriture : jamais une adresse non sûre n'est écrite comme un lien.
    if ($isRichLinkNode(child)) return $spansOf(child, pick, pageAddress(child.getAddress()) ?? undefined);
    return $isElementNode(child) ? $spansOf(child, pick, href) : [];
  });
  return flowSpans(out);
}

/** Bloc du document que porte un nœud de la page. */
export function $blockOf(node: PageNode, pick: Pick = WHOLE): NativeBlock {
  if (!$isPageTextNode(node)) return node.getWidget().block;
  const { kind, level, role, depth, align } = node.getShape();
  const aligned = align ? { align } : {};
  const spans = $spansOf(node, pick);
  const text = spans.map((s) => s.text).join('');
  if (kind === 'text') return { kind, text, links: [], spans, ...(role ? { role } : {}), ...(role && depth ? { depth } : {}), ...aligned };
  return { kind, text, links: [], ...(kind === 'heading' && level ? { level } : {}), ...aligned };
}

/** La page en brouillon. Un même rang de départ ne sert qu'une fois : le premier bloc qui le porte le garde, un autre n'en prend que la forme. */
export function $readPage(blocks: readonly NativeBlock[]): DraftBlock[] {
  const taken = new Set<number>();
  return $getRoot().getChildren().filter($isPageNode).map((node): DraftBlock => {
    const origin = node.getOrigin();
    const from = origin.from !== null && !taken.has(origin.from) ? origin.from : null;
    if (from !== null) taken.add(from);
    const like = from === null ? (origin.from ?? origin.like) : null;
    const { rowsFrom, columnsFrom }: Partial<WidgetData> = $isPageTextNode(node) ? {} : node.getWidget();
    const table = { ...(rowsFrom ? { rowsFrom } : {}), ...(columnsFrom ? { columnsFrom } : {}) };
    const block = $blockOf(node);
    const start = from === null ? undefined : blocks[from];
    const dirty = differs({ block, ...table }, start);
    return { key: node.getKey(), from, ...(like === null ? {} : { like }), block: dirty ? block : start!, dirty, ...table };
  });
}
