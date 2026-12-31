/** Gestes de l'éditeur de page (D-590) : changer la forme d'un bloc, l'insérer, le déplacer, le dupliquer, le retirer. Dans une mise à jour de Lexical. */
import { $createNodeSelection, $createTextNode, $getRoot, $getSelection, $isElementNode, $isNodeSelection, $isRangeSelection, $isRootNode, $isTextNode, $setSelection, type LexicalNode } from 'lexical';
import { NATIVE_DEPTH_MAX, NATIVE_LIMITS, type NativeAlign, type NativeBlock } from '../../../../core/contracts/api/documents';
import { imageText, linkedSpans, numberMark, paintOf, type Paint } from '../../../../core/documents/native-spans';
import { flatLive } from '../../../../core/documents/live-flat';
import { $wholeSlots, $writtenText } from '../SlotNode';
import { $createPageLinkNode, $createRichLinkNode, $isRichLinkNode } from '../RichLinkNode';
import { citeAddress, citedId, citeText, type CiteChoice } from '../../../../core/documents/citations';
import { $blockOf, $nodeOf, inkStyle, isWritten, paintOfStyle, type Pick, type Placed } from './convert';
import { $createPageTextNode, alignedAs, $isPageNode, $isPageTextNode, isListed, PLAIN, type PageNode, type PageTextNode, type TextShape } from './nodes';

/** Ce que le menu « / », la barre et le menu d'un bloc proposent. */
export interface BlockChoice {
  key: string;
  label: string;
  /** Une phrase courte, montrée sous le nom. */
  hint: string;
  /** Autres mots qui trouvent ce choix dans le menu « / ». */
  words: string;
  shape?: TextShape;
  block?: NativeBlock;
  /** Le bloc vient d'une image à choisir sur le poste. */
  image?: true;
  /** Le bloc suit les données du projet : il se règle avant de se poser (D-717, D-718). */
  live?: 'list' | 'chart';
}

const emptyTable = (): NativeBlock => ({ kind: 'table', columns: ['Colonne 1', 'Colonne 2', 'Colonne 3'], rows: [0, 1].map(() => ({ cells: ['', '', ''], links: [[], [], []] })) });

export const BLOCK_CHOICES: readonly BlockChoice[] = [
  { key: 'text', label: 'Texte', hint: 'Un paragraphe ordinaire.', words: 'paragraphe normal', shape: PLAIN },
  { key: 'h1', label: 'Titre 1', hint: 'Une grande partie. Au clavier : « # » en début de ligne.', words: 'intertitre partie', shape: { kind: 'heading', level: 1 } },
  { key: 'h2', label: 'Titre 2', hint: 'Une sous-partie. Au clavier : « ## » en début de ligne.', words: 'intertitre', shape: { kind: 'heading', level: 2 } },
  { key: 'h3', label: 'Titre 3', hint: 'Un petit titre. Au clavier : « ### » en début de ligne.', words: 'intertitre', shape: { kind: 'heading', level: 3 } },
  { key: 'bullet', label: 'Liste à puces', hint: 'Au clavier : « - » en début de ligne.', words: 'points enumeration', shape: { kind: 'text', role: 'bullet' } },
  { key: 'number', label: 'Liste numérotée', hint: 'Au clavier : « 1. » en début de ligne.', words: 'etapes numeros', shape: { kind: 'text', role: 'number' } },
  { key: 'todo', label: 'Case à cocher', hint: 'Au clavier : « [] » en début de ligne.', words: 'taches controle liste', shape: { kind: 'text', role: 'todo' } },
  { key: 'quote', label: 'Citation', hint: 'Un extrait mis à part. Au clavier : « > » en début de ligne.', words: 'extrait', shape: { kind: 'text', role: 'quote' } },
  { key: 'callout', label: 'Encadré', hint: 'Un point important sur fond de couleur.', words: 'important attention note bloc', shape: { kind: 'text', role: 'callout' } },
  { key: 'code', label: 'Code', hint: 'Une commande ou un réglage, à recopier tel quel.', words: 'commande technique', shape: { kind: 'text', role: 'code' } },
  { key: 'table', label: 'Tableau', hint: 'Trois colonnes et deux lignes, à compléter.', words: 'colonnes lignes grille', block: emptyTable() },
  { key: 'image', label: 'Image', hint: 'Une photo ou une capture, prise sur ce poste.', words: 'photo capture schema dessin', image: true },
  { key: 'live-list', label: 'Liste du projet', hint: 'Les lignes d’une vue, tenues à jour.', words: 'vue taches risques donnees', live: 'list' },
  { key: 'live-chart', label: 'Graphique du projet', hint: 'Des barres, une courbe ou un nombre, tenus à jour.', words: 'courbe barres chiffre indicateur donnees', live: 'chart' },
  { key: 'divider', label: 'Trait de séparation', hint: 'Au clavier : « --- » en début de ligne.', words: 'ligne', block: { kind: 'divider' } },
  { key: 'page', label: 'Saut de page', hint: 'La suite commence sur une nouvelle page du fichier.', words: 'impression', block: { kind: 'divider', page: true } },
];

const plainWord = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** `live` : la page appartient à un projet, dont elle peut montrer les données. */
export const choicesFor = (live: boolean): readonly BlockChoice[] => (live ? BLOCK_CHOICES : BLOCK_CHOICES.filter((c) => !c.live));
export function findChoices(query: string, live = false): BlockChoice[] {
  const q = plainWord(query.trim());
  const all = choicesFor(live);
  if (!q) return [...all];
  const starts = (c: BlockChoice) => plainWord(c.label).split(/\s+/).some((w) => w.startsWith(q)) || plainWord(c.label).startsWith(q);
  const first = all.filter(starts);
  return [...first, ...all.filter((c) => !first.includes(c) && plainWord(`${c.label} ${c.words}`).includes(q))];
}

/** Deux colonnes de texte côte à côte : un tableau sans traits, dont la première ligne est une ligne comme les autres. */
export const COLUMNS_CHOICE: BlockChoice = { key: 'columns', label: 'Colonnes', hint: 'Deux textes côte à côte.', words: 'cote', block: { kind: 'table', columns: ['', ''], rows: [], look: { lines: 'none', plain: true } } };

export const sameShape = (a: TextShape, b: TextShape): boolean => a.kind === b.kind && (a.level ?? 1) === (b.level ?? 1) && (a.role === b.role || (a.role === 'done' && b.role === 'todo'));
export const choiceOf = (s: TextShape): string => BLOCK_CHOICES.find((c) => c.shape && sameShape(s, c.shape))?.key ?? (s.kind === 'title' ? 'title' : 'text');

export const $pageNodes = (): PageNode[] => $getRoot().getChildren().filter($isPageNode);

/** Bloc de la page qui contient un nœud. */
export function $pageNodeOf(node: LexicalNode | null): PageNode | null {
  for (let n = node; n && !$isRootNode(n); n = n.getParent()) if ($isPageNode(n)) return n;
  return null;
}

/** Blocs touchés par la sélection, dans l'ordre de la page. */
export function $selectedBlocks(): PageNode[] {
  const selection = $getSelection();
  if (!selection) return [];
  const keys = new Set<string>();
  const nodes = $isRangeSelection(selection) ? [...selection.getNodes(), selection.anchor.getNode(), selection.focus.getNode()] : $isNodeSelection(selection) ? selection.getNodes() : [];
  for (const n of nodes) {
    const block = $pageNodeOf(n);
    if (block) keys.add(block.getKey());
  }
  return keys.size ? $pageNodes().filter((n) => keys.has(n.getKey())) : [];
}

/** Donne une forme à des blocs de texte ; le retrait d'une liste suit quand elle reste une liste. */
export function $setShape(blocks: readonly PageNode[], shape: TextShape): void {
  for (const b of blocks) {
    if (!$isPageTextNode(b)) continue;
    const depth = isListed(shape) && isListed(b.getShape()) ? b.getShape().depth : undefined;
    b.setShape(alignedAs(depth ? { ...shape, depth } : shape, b.getShape()));
  }
}

/** Choisir une forme que tous les blocs ont déjà la retire. */
export function $toggleShape(shape: TextShape): void {
  const blocks = $selectedBlocks().filter($isPageTextNode);
  $setShape(blocks, blocks.every((b) => sameShape(b.getShape(), shape)) ? PLAIN : shape);
}

/** Aligne les blocs choisis. Rend `false` si aucun ne s'aligne (tableau, champ, trait, passage verrouillé). */
export function $setAlign(align: NativeAlign | undefined): boolean {
  let done = false;
  for (const b of $selectedBlocks()) {
    if ($isPageTextNode(b)) b.setShape(alignedAs(b.getShape(), align ? { align } : {}));
    else {
      const data = b.getWidget();
      const { block } = data;
      if (block.kind !== 'title' && block.kind !== 'heading' && block.kind !== 'text' && block.kind !== 'image') continue;
      const { align: _was, ...rest } = block;
      b.setWidget({ ...data, block: { ...rest, ...(align && !(align === 'justify' && block.kind === 'image') ? { align } : {}) } });
    }
    done = true;
  }
  return done;
}

/**
 * Colore les mots choisis, ou ce qui va s'écrire au curseur ; `''` retire une couleur. Rend `false` si rien ne peut l'être : le fichier
 * Word garde les couleurs d'un titre, mais la page ne les change pas.
 */
export function $setPaint(change: Paint): boolean {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return false;
  const takes = (n: LexicalNode) => {
    const block = $pageNodeOf(n);
    return $isPageTextNode(block) && block.getShape().kind === 'text';
  };
  const next = (style: string) => inkStyle(paintOf({ ...paintOfStyle(style), ...change }));
  if (selection.isCollapsed()) {
    if (!takes(selection.anchor.getNode())) return false;
    selection.setStyle(next(selection.style));
    return true;
  }
  $wholeSlots(selection);
  const words = selection.extract().filter($isTextNode).filter(takes);
  for (const w of words) w.setStyle(next(w.getStyle()));
  return words.length > 0;
}

/** Retrait des éléments de liste choisis : au plus un cran de plus que l'élément d'avant. Rend `false` hors d'une liste. */
export function $shiftDepth(by: 1 | -1): boolean {
  const blocks = $selectedBlocks().filter($isPageTextNode).filter((b) => isListed(b.getShape()));
  for (const b of blocks) {
    const shape = b.getShape();
    const prev = b.getPreviousSibling();
    const above = $isPageTextNode(prev) && isListed(prev.getShape()) ? (prev.getShape().depth ?? 0) + 1 : 0;
    const depth = Math.max(0, Math.min((shape.depth ?? 0) + by, by > 0 ? above : NATIVE_DEPTH_MAX, NATIVE_DEPTH_MAX));
    if (depth !== (shape.depth ?? 0)) b.setShape({ ...shape, depth });
  }
  return blocks.length > 0;
}

export function $focusBlock(node: PageNode, at: 'start' | 'end' = 'end'): void {
  if ($isPageTextNode(node)) {
    if (at === 'start') node.selectStart();
    else node.selectEnd();
    return;
  }
  const selection = $createNodeSelection();
  selection.add(node.getKey());
  $setSelection(selection);
}

/** Mise en forme de Word d'un bloc nouveau : celle du bloc de texte qui le précède. */
const $likeOf = (before: LexicalNode | null): number | null => ($isPageTextNode(before) ? (before.getOrigin().from ?? before.getOrigin().like) : null);

/** Ajoute un bloc après un autre ; un bloc vide est remplacé. */
export function $addChoice(after: PageNode, choice: BlockChoice): PageNode {
  const replace = $isPageTextNode(after) && after.getTextContent() === '';
  let node: PageNode;
  if (choice.shape && replace) {
    $setShape([after], choice.shape);
    node = after;
  } else {
    node = choice.shape ? $createPageTextNode(choice.shape, { from: null, like: $likeOf(after) }) : $nodeOf({ block: choice.block!, from: null, like: null });
    after.insertAfter(node);
    if (replace) after.remove();
  }
  // Après un tableau ou un trait, une ligne reste toujours prête à écrire.
  if (!$isPageTextNode(node) && !$isPageTextNode(node.getNextSibling())) node.insertAfter($createPageTextNode());
  $focusBlock(choice.block?.kind === 'divider' ? (node.getNextSibling() as PageNode) : node, 'start');
  return node;
}

/** Pose un bloc de la palette à l'endroit où il a été lâché : devant `before`, ou à la fin. */
export function $dropChoice(choice: BlockChoice, before: PageNode | null): void {
  const above = before ? before.getPreviousSibling() : $getRoot().getLastChild();
  const node = choice.shape ? $createPageTextNode(choice.shape, { from: null, like: $likeOf(above) }) : $nodeOf({ block: choice.block!, from: null, like: null });
  if (before) before.insertBefore(node);
  else $getRoot().append(node);
  if (!$isPageTextNode(node) && !$isPageTextNode(node.getNextSibling())) node.insertAfter($createPageTextNode());
  $focusBlock(choice.block?.kind === 'divider' ? (node.getNextSibling() as PageNode) : node, 'start');
}

/** Taille du texte choisi, en points : `null` si elle varie, absente si c'est celle du paragraphe. */
export function $sizeOf(): number | null | undefined {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return undefined;
  if (selection.isCollapsed()) return paintOfStyle(selection.style).size;
  const sizes = new Set(selection.getNodes().filter($isTextNode).map((n) => paintOfStyle(n.getStyle()).size));
  return sizes.size > 1 ? null : [...sizes][0];
}

/** Copie sans origine : un bloc copié prend la mise en forme du premier, jamais ses valeurs reliées. */
export function copyOf(block: NativeBlock, from: number | null, like: number | null): Placed | null {
  if (block.kind === 'locked') return null;
  if (block.kind === 'live') return block.source && !block.elsewhere ? { block, from: null, like: null } : null;
  const origin = { from: null, like: from ?? like };
  if (block.kind === 'divider' || block.kind === 'image') return { block, from: null, like: null };
  if (block.kind === 'table') return { block: { ...block, rows: block.rows.map((r) => ({ cells: r.cells, links: r.cells.map(() => []) })) }, from: null, like: null };
  return { block: block.kind === 'text' && block.links.length ? { ...block, links: [], spans: linkedSpans(block.text, block.links) ?? (block.text ? [{ kind: 'text', text: block.text }] : []) } : { ...block, links: [] }, ...origin };
}

export function $duplicate(node: PageNode): PageNode | null {
  const { from, like } = node.getOrigin();
  const copy = copyOf($blockOf(node), from, like);
  if (!copy) return null;
  const twin = $nodeOf(copy);
  node.insertAfter(twin);
  $focusBlock(twin);
  return twin;
}

/** Retire un bloc ; la page garde toujours une ligne à écrire. Un passage verrouillé ne se retire pas ici. */
export function $removeBlock(node: PageNode): boolean {
  if (!$isPageTextNode(node) && node.getWidget().block.kind === 'locked') return false;
  const next = node.getNextSibling() ?? node.getPreviousSibling();
  node.remove();
  if ($isPageNode(next)) $focusBlock(next, 'start');
  else {
    const fresh = $createPageTextNode();
    $getRoot().append(fresh);
    fresh.selectStart();
  }
  return true;
}

/**
 * Effacer au bord d'un tableau, d'un champ ou d'un passage verrouillé : il est d'abord choisi, visible, et seul un second appui le
 * supprime. Rend `false` ailleurs, où l'effacement suit son cours.
 */
export function $stopAtWidget(isBackward: boolean): boolean {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !selection.isCollapsed()) return false;
  const block = $pageNodeOf(selection.anchor.getNode());
  if (!$isPageTextNode(block)) return false;
  const shape = block.getShape();
  // Un titre ou un élément de liste redevient d'abord un paragraphe (`collapseAtStart`).
  if (isBackward && (shape.kind !== 'text' || shape.role)) return false;
  const beside = isBackward ? block.getPreviousSibling() : block.getNextSibling();
  if (!$isPageNode(beside) || $isPageTextNode(beside)) return false;
  const { key, offset, type } = selection.anchor;
  const leaf = isBackward ? block.getFirstDescendant() : block.getLastDescendant();
  const edge = block.isEmpty() || (type === 'element' ? key === block.getKey() && offset === (isBackward ? 0 : block.getChildrenSize()) : key === leaf?.getKey() && offset === (isBackward ? 0 : leaf.getTextContentSize()));
  if (!edge) return false;
  $focusBlock(beside);
  return true;
}

/** Paires de passages qui vont ensemble (début et fin d'un sommaire, d'un signet) et dont l'ordre n'est pas celui du fichier. */
function $crossed(): Set<string> {
  const tied = $pageNodes().flatMap((n) => {
    const block = $isPageTextNode(n) ? null : n.getWidget().block;
    return block?.kind === 'locked' && block.tied ? [{ from: n.getOrigin().from ?? 0, keys: block.tied }] : [];
  });
  const out = new Set<string>();
  tied.forEach((a, i) => tied.slice(i + 1).forEach((b) => { if (a.from > b.from && a.keys.some((k) => b.keys.includes(k))) out.add(`${a.from} ${b.from}`); }));
  return out;
}

/** Fait un déplacement, ou le défait s'il croise deux passages qui vont ensemble. Rapprocher de l'ordre du fichier reste permis. */
function $keepingTied(move: () => void, undo: () => void): boolean {
  const before = $crossed();
  move();
  if ([...$crossed()].every((pair) => before.has(pair))) return true;
  undo();
  return false;
}

/** Monte ou descend les blocs choisis, ensemble. `null` au bord de la page, `false` si deux passages qui vont ensemble se croiseraient. */
export function $moveBlocks(blocks: readonly PageNode[], by: 1 | -1): boolean | null {
  if (blocks.length === 0) return null;
  const edge = by < 0 ? blocks[0]!.getPreviousSibling() : blocks[blocks.length - 1]!.getNextSibling();
  if (!edge) return null;
  const put = (way: 1 | -1) => (way < 0 ? blocks[blocks.length - 1]!.insertAfter(edge, false) : blocks[0]!.insertBefore(edge, false));
  return $keepingTied(() => put(by), () => put(by < 0 ? 1 : -1));
}

/** Remet dans la page un passage verrouillé retiré : à son rang, et jamais de l'autre côté d'un passage qui va avec lui. */
export function $restoreLocked(node: PageNode): void {
  const from = node.getOrigin().from ?? 0;
  const keys = $isPageTextNode(node) || node.getWidget().block.kind !== 'locked' ? [] : ((node.getWidget().block as { tied?: string[] }).tied ?? []);
  const mates = (n: PageNode) => !$isPageTextNode(n) && n.getWidget().block.kind === 'locked' && ((n.getWidget().block as { tied?: string[] }).tied ?? []).some((k) => keys.includes(k));
  let before: PageNode | null = null;
  for (const n of $pageNodes()) {
    const rank = n.getOrigin().from ?? Infinity;
    if (rank > from && mates(n)) break;
    if (rank < from) before = n;
  }
  if (before) before.insertAfter(node, false);
  else $getRoot().splice(0, 0, [node]);
}

/** Pose un bloc devant un autre (`null` : à la fin). */
export function $placeBefore(node: PageNode, before: PageNode | null): boolean {
  if (before?.is(node) || (before && node.getNextSibling()?.is(before))) return true;
  const next = node.getNextSibling();
  const put = (at: LexicalNode | null) => void (at ? at.insertBefore(node, false) : $getRoot().append(node));
  return $keepingTied(() => put(before), () => put(next));
}

/** Signes de début de ligne : ce qui est écrit devant l'espace devient une forme. */
const STARTS: readonly [RegExp, string][] = [[/^#$/, 'h1'], [/^##$/, 'h2'], [/^###$/, 'h3'], [/^[-*•]$/, 'bullet'], [/^\d{1,3}[.)]$/, 'number'], [/^\[ ?\]$/, 'todo'], [/^\[[xX]\]$/, 'done'], [/^>$/, 'quote'], [/^```$/, 'code'], [/^---$/, 'divider']];

/** Espace après un signe de début de ligne : le signe disparaît, le bloc prend la forme. Rend `false` si rien ne correspond. */
export function $applyStart(): boolean {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !selection.isCollapsed()) return false;
  const block = $pageNodeOf(selection.anchor.getNode());
  const first = $isPageTextNode(block) ? block.getFirstChild() : null;
  if (!$isPageTextNode(block) || !first || first.getKey() !== selection.anchor.key || block.getShape().kind !== 'text' || block.getShape().role) return false;
  const offset = selection.anchor.offset;
  const written = first.getTextContent().slice(0, offset);
  const key = STARTS.find(([sign]) => sign.test(written))?.[1];
  if (!key) return false;
  selection.anchor.set(first.getKey(), 0, 'text');
  selection.removeText();
  if (key === 'done') $setShape([block], { kind: 'text', role: 'done' });
  else {
    const choice = BLOCK_CHOICES.find((c) => c.key === key)!;
    if (choice.shape) $setShape([block], choice.shape);
    else $addChoice(block, choice);
  }
  return true;
}

/** Coche ou décoche. */
export function $toggleDone(node: PageNode | null): boolean {
  if (!$isPageTextNode(node)) return false;
  const shape = node.getShape();
  if (shape.role !== 'todo' && shape.role !== 'done') return false;
  node.setShape({ ...shape, role: shape.role === 'todo' ? 'done' : 'todo' });
  return true;
}

/** Entrée là où elle n'ouvre pas simplement un bloc : ligne de code, élément de liste vide. Rend `false` pour laisser faire Lexical. */
export function $enter(): boolean {
  const selection = $getSelection();
  if (!$isRangeSelection(selection)) return false;
  const block = $pageNodeOf(selection.anchor.getNode());
  if (!$isPageTextNode(block)) return false;
  const shape = block.getShape();
  if (selection.isCollapsed() && isListed(shape) && block.isEmpty()) {
    block.setShape(shape.depth ? { ...shape, depth: shape.depth - 1 } : alignedAs(PLAIN, shape));
    return true;
  }
  if (shape.role !== 'code' || !$pageNodeOf(selection.focus.getNode())?.is(block)) return false;
  const text = block.getTextContent();
  const last = block.getLastChild();
  // Deux entrées à la fin du code : on en sort.
  if (selection.isCollapsed() && text.endsWith('\n') && last && !selection.anchor.getNode().is(block.getFirstChild()) && selection.anchor.key === block.getKey() && selection.anchor.offset === block.getChildrenSize()) {
    last.remove();
    const next = $createPageTextNode(PLAIN);
    block.insertAfter(next);
    next.selectStart();
    return true;
  }
  selection.insertLineBreak();
  return true;
}

/** Tout ce qui est choisi, bloc par bloc : les passages choisis seulement, avec le rang de départ d'un bloc pris en entier. */
export function $readSelection(): { placed: Placed[]; inline: boolean } {
  const selection = $getSelection();
  const blocks = $selectedBlocks();
  if (!selection || blocks.length === 0) return { placed: [], inline: true };
  let pick: Pick = (_n, text) => text;
  if ($isRangeSelection(selection)) {
    const [start, end] = selection.isBackward() ? [selection.focus, selection.anchor] : [selection.anchor, selection.focus];
    const chosen = new Set(selection.getNodes().map((n) => n.getKey()));
    pick = (node, text) => {
      if (!chosen.has(node.getKey())) return null;
      const a = start.type === 'text' && start.key === node.getKey() ? start.offset : 0;
      const b = end.type === 'text' && end.key === node.getKey() ? end.offset : text.length;
      return text.slice(a, b);
    };
  }
  const placed = blocks.map((node): Placed => {
    const { from, like } = node.getOrigin();
    if (!$isPageTextNode(node)) return { ...node.getWidget(), from, like };
    const block = $blockOf(node, pick);
    const whole = 'text' in block && block.text === $writtenText(node.getTextContent(), node.getAllTextNodes());
    return { block, from: whole ? from : null, like: from ?? like };
  });
  return { placed, inline: blocks.length === 1 && $isPageTextNode(blocks[0]) };
}

/** Texte lisible partout : puces, numéros et cases en tête de ligne, cellules séparées par des tabulations. */
export function plainOf(page: readonly NativeBlock[], inline = false): string {
  const blocks = flatLive(page);
  if (inline && blocks.length === 1 && 'text' in blocks[0]!) return blocks[0].text;
  const counts: number[] = [];
  return blocks
    .map((b) => {
      if (b.kind === 'table') return [b.columns, ...b.rows.map((r) => r.cells)].map((r) => r.map((c) => c.replace(/\s+/g, ' ')).join('\t')).join('\n');
      if (b.kind === 'divider') return '---';
      if (b.kind === 'locked') return b.full ?? b.preview;
      if (b.kind === 'live') return b.data.title;
      if (b.kind === 'image') return imageText(b.alt);
      if (b.kind === 'field') return `${b.label} : ${b.text}`;
      const depth = b.kind === 'text' ? (b.depth ?? 0) : 0;
      const role = b.kind === 'text' ? b.role : undefined;
      counts.length = role === 'number' || role === 'bullet' || role === 'todo' || role === 'done' ? Math.min(counts.length, depth + 1) : 0;
      if (role === 'number') counts[depth] = (counts[depth] ?? 0) + 1;
      const mark = role === 'number' ? `${numberMark(counts[depth]!, depth)} ` : role === 'bullet' ? '- ' : role === 'todo' ? '[ ] ' : role === 'done' ? '[x] ' : '';
      return `${'  '.repeat(depth)}${mark}${b.text}`;
    })
    .join('\n');
}

const text = (t: string, role?: TextShape['role'], depth = 0): NativeBlock => ({ kind: 'text', text: t, links: [], spans: t ? [{ kind: 'text', text: t }] : [], ...(role ? { role } : {}), ...(role && depth ? { depth } : {}) });

/** Numéro qu'aurait l'élément suivant de la liste en cours, à ce retrait ; 1 sans liste numérotée. */
function nextNumber(out: readonly NativeBlock[], depth: number): number {
  let n = 1;
  for (let i = out.length - 1; i >= 0; i--) {
    const b = out[i]!;
    if (b.kind !== 'text' || !b.role || !isListed({ kind: 'text', role: b.role }) || (b.depth ?? 0) < depth) break;
    if ((b.depth ?? 0) > depth) continue;
    if (b.role !== 'number') break;
    n++;
  }
  return n;
}

/** Puce ou case sûre, une tabulation, le texte : Word écrit ainsi une liste. */
const SURE_ITEM = /^\s*[•▪◦·☐☑☒]\t[^\t]*$/;
/** Même forme avec un repère qui peut aussi remplir une cellule : tiret, lettre, numéro suivi d'un point ou d'une parenthèse. */
const LIKELY_ITEM = /^[^\S\t]*(?:[-*–§o]|\d{1,3}[.)])\t[^\t]*$/;
/** Combien de ces lignes à tabulations, depuis la première, sont une liste : toutes, ou celles d'avant un tableau si la première a une puce sûre. */
function listedRows(rows: readonly string[]): number {
  const other = rows.findIndex((l) => !SURE_ITEM.test(l) && !LIKELY_ITEM.test(l));
  return other < 0 ? rows.length : SURE_ITEM.test(rows[0]!) ? other : 0;
}

/**
 * Retraits ouverts d'une liste, du premier niveau au plus profond, une fois lu un élément à ce retrait. Un élément n'est un niveau plus bas
 * que s'il est plus en retrait, de deux espaces au moins, que celui qui le porte.
 */
function openedAt(open: readonly number[], indent: number): number[] {
  const kept = open.filter((at, i) => i === 0 || at <= indent);
  const last = kept.at(-1) ?? indent;
  if (kept.length === 0 || indent >= last + 2) return [...kept, indent];
  return kept.length === 1 ? [Math.min(last, indent)] : kept;
}

/** Saut de ligne d'une cellule pendant la lecture : un caractère de contrôle, déjà retiré du texte collé. */
const IN_CELL = '\u0001';
/** Cellule d'Excel écrite sur plusieurs lignes : elle est entre guillemets, et les siens sont doublés. */
const LONG_CELL = /(^|[\t\n])"([^"\t]*(?:""[^"\t]*)*)"(?=[\t\n]|$)/g;
/** Ces cellules, ramenées à une ligne. Sans tabulation à côté, ce sont des mots entre guillemets : rien ne change. */
const joinCells = (raw: string): string =>
  raw.replace(LONG_CELL, (whole: string, before: string, inside: string, at: number) =>
    inside.includes('\n') && (before === '\t' || raw[at + whole.length] === '\t') ? `${before}${inside.replace(/""/g, '"').replace(/\n/g, IN_CELL)}` : whole);
const broken = (t: string): string => t.replaceAll(IN_CELL, '\n');

/** Texte collé d'ailleurs : une ligne, un bloc ; listes, cases et titres reconnus à leur signe ; lignes à tabulations, un tableau. */
export function blocksOfText(raw: string): NativeBlock[] {
  // Caractères de contrôle retirés (Word les refuse), fins de ligne ramenées à une seule.
  const lines = joinCells(raw.replace(/\r\n?|\u2028|\u2029/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/\n+$/, '')).split('\n');
  const out: NativeBlock[] = [];
  let open: number[] = [];
  /** Fin des lignes à tabulations déjà reconnues comme une liste. */
  let listedTo = 0;
  for (let i = 0; i < lines.length; i++) {
    let end = i;
    if (i >= listedTo) while (end < lines.length && lines[end]!.replace(/^\t+/, '').includes('\t')) end++;
    if (end - i >= 2) listedTo = i + listedRows(lines.slice(i, end));
    if (end - i >= 2 && listedTo === i) {
      const rows = lines.slice(i, end).map((l) => l.split('\t'));
      const width = Math.max(...rows.map((r) => r.length));
      // Trop large pour un tableau de page : les lignes restent du texte, rien n'est coupé.
      if (width > NATIVE_LIMITS.columns) {
        out.push(...lines.slice(i, end).map((l) => text(broken(l))));
        i = end - 1;
        continue;
      }
      const full = rows.map((r) => Array.from({ length: width }, (_, n) => broken(r[n] ?? '')));
      // Le nom d'une colonne tient sur une ligne.
      const columns = full[0]!.map((c) => c.replace(/\n/g, ' '));
      // Trop de lignes pour un seul tableau : la suite va dans un autre, sous le même en-tête.
      for (let r = 1; r < full.length; r += NATIVE_LIMITS.rows) out.push({ kind: 'table', columns, rows: full.slice(r, r + NATIVE_LIMITS.rows).map((cells) => ({ cells, links: cells.map(() => []) })) });
      i = end - 1;
      continue;
    }
    const line = lines[i]!;
    // « ☐ Oui ☐ Non » sur une ligne est une question, pas une case : elle reste du texte.
    const item = /^(\s*)(?:(?:[-*•–▪◦·]\s+)?(?:\[([ xX]?)\]|([☐☑☒])(?!.*[☐☑☒]))|([-*•▪◦·]|[–§o](?=\t))|(\d{1,3})[.)])\s+(.*)$/.exec(line);
    const head = /^(#{1,3})\s+(.+)$/.exec(line);
    // Une liste qui ne commence pas à 1 garde ses numéros, écrits dans le texte : la page numérote toujours depuis 1.
    const prev = out[out.length - 1];
    const opened = item ? openedAt(prev?.kind === 'text' && prev.role && isListed({ kind: 'text', role: prev.role }) ? open : [], item[1]!.replace(/\t/g, '  ').length) : [];
    const depth = Math.min(NATIVE_DEPTH_MAX, opened.length - 1);
    if (item && !(item[5] && item[5] !== '1' && Number(item[5]) !== nextNumber(out, depth))) {
      open = opened;
      const box = item[2] ?? item[3];
      out.push(text(broken(item[6]!), box !== undefined ? (/[x☑☒]/i.test(box) ? 'done' : 'todo') : item[4] ? 'bullet' : 'number', depth));
    } else if (head) out.push({ kind: 'heading', text: broken(head[2]!).replace(/\n/g, ' '), links: [], level: head[1]!.length as 1 | 2 | 3 });
    else if (/^>\s?\S/.test(line)) out.push(text(broken(line.replace(/^>\s?/, '')), 'quote'));
    else if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) out.push({ kind: 'divider' });
    else if (line.trim() !== '' || lines.length === 1) out.push(text(broken(line)));
  }
  return out;
}

/** Insère des blocs à la sélection : un seul paragraphe entre dans la ligne, plusieurs blocs viennent après elle. */
export function $insertPlaced(placed: readonly Placed[], inline: boolean): void {
  if (placed.length === 0) return;
  const selection = $getSelection();
  if ($isRangeSelection(selection)) {
    if (!selection.isCollapsed()) selection.removeText();
    const only = placed.length === 1 ? placed[0]! : null;
    const here = $pageNodeOf(selection.anchor.getNode());
    if (only && isWritten(only.block) && (inline || (only.block.kind === 'text' && !only.block.role)) && $isPageTextNode(here)) {
      const node = $nodeOf(only) as PageTextNode;
      selection.insertNodes(node.getChildren());
      return;
    }
  }
  const blocks = $selectedBlocks();
  let at: PageNode = blocks[blocks.length - 1] ?? $pageNodes().at(-1)!;
  const current = $getSelection();
  const host = $isPageTextNode(at) ? at : null;
  if (host && $isRangeSelection(current) && !host.isEmpty()) {
    // Au milieu d'un texte : il est coupé en deux, les blocs viennent entre les deux moitiés.
    current.insertParagraph();
    const tail = $pageNodeOf(current.anchor.getNode());
    if ($isPageTextNode(tail) && !tail.is(host) && tail.getTextContent() === '') tail.remove();
  }
  const like = $likeOf(host);
  for (const p of placed) {
    const node = $nodeOf(p.from === null && p.like === null && isWritten(p.block) ? { ...p, like } : p);
    at.insertAfter(node);
    at = node;
  }
  if (host && host.getTextContent() === '') host.remove();
  if (!$isPageTextNode(at) && !at.getNextSibling()) at.insertAfter($createPageTextNode());
  $focusBlock(at);
}

/** Adresse collée : posée sur les mots choisis, ou écrite comme un lien. Rend `false` si ce n'est pas une adresse sûre. */
export function $pasteLink(raw: string): boolean {
  const address = raw.trim();
  if (!/^(https?:\/\/|mailto:)\S+$/i.test(address)) return false;
  const selection = $getSelection();
  const link = $createRichLinkNode(address);
  if (!link || !$isRangeSelection(selection)) return false;
  const block = $pageNodeOf(selection.anchor.getNode());
  if (!$isPageTextNode(block) || block.getShape().kind !== 'text' || block.getShape().role === 'code' || !$pageNodeOf(selection.focus.getNode())?.is(block)) return false;
  $wholeSlots(selection);
  const words = selection.isCollapsed() ? '' : $writtenText(selection.getTextContent(), selection.getNodes());
  link.append($createTextNode(words && !words.includes('\n') ? words : address));
  selection.insertNodes([link]);
  return true;
}

/** Pose la fiche citée au curseur, suivie d'un blanc (D-1080). */
export function $insertCite(cite: CiteChoice): void {
  const selection = $getSelection();
  const link = $createPageLinkNode(citeAddress(cite.id));
  if (!link || !$isRangeSelection(selection)) return;
  link.append($createTextNode(citeText(cite)));
  const space = $createTextNode(' ');
  selection.insertNodes([link, space]);
  space.selectEnd();
}

/** Vrai si le curseur est juste après ce blanc : une espace tapée ne le double pas (D-1424). */
export function $afterCiteSpace(): boolean {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !selection.isCollapsed() || selection.anchor.offset !== 1) return false;
  const node = selection.anchor.getNode();
  if (!$isTextNode(node) || !node.getTextContent().startsWith(' ')) return false;
  const before = node.getPreviousSibling();
  return $isRichLinkNode(before) && citedId(before.getAddress()) !== null;
}

/** Garde de structure : la racine ne porte que des blocs de page, et la page n'est jamais vide. */
export function $keepPageBlocks(): void {
  const root = $getRoot();
  for (const child of root.getChildren()) {
    if ($isPageNode(child)) continue;
    const node = $createPageTextNode();
    child.replace(node);
    node.append(...($isElementNode(child) ? child.getChildren() : [child]));
  }
  if (root.isEmpty()) root.append($createPageTextNode());
}

/** Ligne à écrire, dans la mise en forme du bloc qui précède. */
export const $newLine = (after: PageNode): PageTextNode => $createPageTextNode(PLAIN, { from: null, like: $likeOf(after) });
