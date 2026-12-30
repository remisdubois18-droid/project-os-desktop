/**
 * Éditeur de page (D-590) : tout le document dans une seule zone d'écriture, comme dans un traitement de texte. Barre en haut, menu « / »
 * sous le curseur, poignée à gauche de chaque bloc (glisser pour déplacer, cliquer pour les gestes), plan des titres à côté.
 * Ce qui n'a pas changé garde les octets du fichier Word ; rien n'est enregistré ici.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent as ReactDragEvent, type MutableRefObject, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { $getNodeByKey, $getRoot, $getSelection, $isRangeSelection, $setSelection, CLEAR_HISTORY_COMMAND, COMMAND_PRIORITY_CRITICAL, FORMAT_TEXT_COMMAND, HISTORY_MERGE_TAG, KEY_DOWN_COMMAND, REDO_COMMAND, UNDO_COMMAND, createEditor, mergeRegister, type LexicalEditor, type TextFormatType } from 'lexical';
import { createEmptyHistoryState, registerHistory } from '@lexical/history';
import { registerRichText } from '@lexical/rich-text';
import type { NativeAlign, NativeBlock, NativePicture, NativePictures } from '../../../../core/contracts/api/documents';
import { blockMark, listNumbers, type Paint } from '../../../../core/documents/native-spans';
import { Sign } from '../../icons';
import { MenuButton, type MenuEntry } from '../../Menu';
import { MoreHelp } from '../../MoreHelp';
import { plural } from '../../text';
import { typingSource } from '../../undo/typing-source';
import { TYPING_PAUSE_MS } from '../../undo/undo-history';
import { $applyLink, $insertBesideLink, $linkDraft, $removeLink, $selectedLink, $slotChosen } from '../link-edit';
import { LinkDialog, RichEditorBar, type LinkDraft } from '../RichEditorCore';
import { $selectAtPoint, LOAD_TAG, lossNotice, registerPage } from './behaviour';
import { $loadPage, $readPage, $renameSlots, FORMATS } from './convert';
import { newPictureId, preparePicture, type PictureFile } from './picture';
import type { DraftBlock } from '../../../../core/documents/native-draft';
import { $isPageNode, $isPageTextNode, $isPageWidgetNode, PAGE_NODES, type PageNode, type WidgetData } from './nodes';
import { $addChoice, $dropChoice, $duplicate, $focusBlock, $insertCite, $insertPlaced, $moveBlocks, $newLine, $pageNodeOf, $pageNodes, $placeBefore, $removeBlock, $selectedBlocks, $setAlign, $setPaint, $setShape, $sizeOf, $toggleDone, $toggleShape, BLOCK_CHOICES, choiceOf, choicesFor, COLUMNS_CHOICE, findChoices, type BlockChoice } from './ops';
import { BLOCK_DRAG, DATA_DRAG } from './drag-types';
import { PagePlan } from './PagePlan';
import { citedId, findCites, type CiteChoice } from '../../../../core/documents/citations';
import { usePageCites } from './cites';
import './page-editor.css';

/** Ce que l'écran peut demander à la page ouverte. */
export interface PageEditorApi {
  /** Change des blocs reliés aux données (`null` : inchangé) ; le texte écrit au fil de la page n'est jamais touché. */
  mapLinked(change: (block: NativeBlock) => NativeBlock | null): void;
  /** Écrit un texte au curseur, comme une frappe ; sur un bloc qui ne s'écrit pas au fil du texte, le texte vient dessous. */
  insertText(text: string): void;
  /** Ajoute des blocs au curseur. */
  insertBlocks(blocks: readonly NativeBlock[]): void;
  /** Attend que les images en préparation soient dans la page ; vrai s'il y en avait. */
  settled(): Promise<boolean>;
  undo(): void;
  redo(): void;
  /** Un geste vient d'être fait hors du texte : rien ne se rétablit plus, et la frappe qui suit ouvre une autre étape. */
  newStep(): void;
  /** Ajoute un bloc de la palette après le bloc choisi. */
  addBlock(choice: string): void;
  setShape(choice: string): void;
  setAlign(align: NativeAlign | 'left'): void;
  /** Taille du texte choisi, en points ; `null` : celle du paragraphe. */
  setSize(size: number | null): void;
  /** Change ou retire un bloc qui ne s'écrit pas au fil du texte ; `step` part du bloc tel qu'il est au moment du geste, pas tel que l'écran l'a dessiné. */
  setWidget(key: string, step: (now: WidgetData) => WidgetData): void;
  removeBlock(key: string): void;
}

/** Ce qui est choisi dans la page : du texte, ou un bloc avec ses propres réglages. */
export interface PageSelection {
  key: string;
  widget: WidgetData | null;
  /** Forme du texte (`BLOCK_CHOICES`). */
  choice: string;
  align: NativeAlign | 'left';
  /** Taille du texte ; `null` : plusieurs, absente : celle du paragraphe. */
  size: number | null | undefined;
}

/** Gestes de l'écran (page, en-tête) défaits à leur rang parmi ceux du texte (D-1161). */
export interface PageSteps {
  /** « Annuler » ou « Rétablir », d'où qu'il vienne ; vrai : le geste à défaire était à l'écran, il s'en est chargé. */
  step(kind: 'undo' | 'redo'): boolean;
  /** Étapes du texte à annuler et à rétablir ; `stepped` : elles viennent de bouger par « Annuler » ou « Rétablir ». */
  onText(depth: { undo: number; redo: number }, stepped: boolean): void;
}

/** Page montrée comme une feuille : ses réglages, sa palette et ses gestes sont à l'écran qui l'emploie. */
export interface PagePaper {
  style: CSSProperties;
  /** En-tête et pied de page. */
  above: ReactNode;
  below: ReactNode;
  steps: PageSteps;
  onSelection(selection: PageSelection | null): void;
  /** Bloc de la palette lâché : l'écran lit ses propres glisser, l'éditeur ne lit que du texte. Seul un bloc connu se pose. */
  droppedBlock(transfer: DataTransfer): string;
  /** Une donnée a été lâchée ; le curseur est déjà à cet endroit. */
  onDropped(transfer: DataTransfer): void;
}

/** Bloc qui ne s'écrit pas au fil du texte, tel que l'écran le dessine. */
export interface PageWidgetView extends WidgetData {
  id: string;
  /** Place du bloc dans la page, à partir de 0. */
  index: number;
  onChange(next: WidgetData): void;
  /** Entrée dans un champ d'une ligne : une ligne de texte est ajoutée dessous, comme après un paragraphe. */
  onBelow(): void;
}

export interface PageEditorProps {
  /** Dessin des champs, tableaux, traits, valeurs reliées et passages verrouillés : il appartient à l'écran qui emploie l'éditeur. */
  renderWidget(view: PageWidgetView): ReactNode;
  /** Brouillon à l'ouverture ; ensuite la page fait foi. */
  draft: readonly DraftBlock[];
  /** Blocs de la version de départ. */
  blocks: readonly NativeBlock[];
  /** Images que la page peut montrer, par repère ; celle qu'on y ajoute est rendue à l'écran. */
  pictures: NativePictures;
  onPicture(id: string, picture: NativePicture): void;
  /** Texte d'un modèle tel qu'il se lit, chaque donnée placée par son nom (D-677) ; absent : le texte reste tel quel. */
  nameOf?: ((text: string) => string) | undefined;
  /** Une image choisie se prépare (`true`), puis est dans la page ou refusée (`false`). */
  onPreparing(busy: boolean): void;
  onChange(draft: DraftBlock[]): void;
  label: string;
  api?: MutableRefObject<PageEditorApi | null>;
  /** Projet de la page, s'il en a un. */
  project?: string | undefined;
  /** Une liste ou un graphique du projet est demandé : l'écran le règle, puis le pose là où le curseur se trouvait (`place`). Absent : la page n'en propose pas. */
  onLive?: ((kind: 'list' | 'chart', place: (block: NativeBlock) => void) => void) | undefined;
  /** Place le curseur dans la page à l'ouverture (page qui vient d'être créée). */
  autoFocus?: boolean;
  paper?: PagePaper | undefined;
}

interface Bar {
  formats: string;
  choice: string;
  link: boolean;
  /** Fiche citée sous le curseur. */
  cite: string | null;
  align: NativeAlign | 'left';
  block: string | null;
  size: number | null | undefined;
}
const TIED_NOTICE = 'Ce passage va avec un autre (un sommaire, un signet) : leur ordre ne change pas ici.';
const NO_BAR: Bar = { formats: '', choice: 'text', link: false, cite: null, align: 'left', block: null, size: undefined };
const ALIGNS: readonly [NativeAlign | 'left', string][] = [['left', 'À gauche'], ['center', 'Au centre'], ['right', 'À droite'], ['justify', 'Justifié']];
const INKS: readonly [string, string][] = [['C00000', 'Texte rouge'], ['B45309', 'Texte orange'], ['2E7D32', 'Texte vert'], ['1F5FBF', 'Texte bleu'], ['7030A0', 'Texte violet'], ['595959', 'Texte gris']];
const FILLS: readonly [string, string][] = [['FFF2AB', 'Surligné en jaune'], ['C6EFCE', 'Surligné en vert'], ['CFE2FF', 'Surligné en bleu'], ['FFD6E7', 'Surligné en rose'], ['E5E7EB', 'Surligné en gris']];
const swatch = (paint: Paint, label: string): ReactNode => (
  <>
    <span className={`page-swatch${paint.fill ? ' is-fill' : ''}`} style={{ '--swatch': `#${paint.color ?? paint.fill}` } as CSSProperties} aria-hidden="true" />
    {label}
  </>
);
const FORMAT_LABELS: Record<string, string> = { bold: 'Gras', italic: 'Italique', underline: 'Souligné', strikethrough: 'Barré' };

function $barOf(): Bar {
  const selection = $getSelection();
  const block = $selectedBlocks()[0] ?? null;
  if (!block) return NO_BAR;
  const shape = $isPageTextNode(block) ? block.getShape() : block.getWidget().block;
  return {
    align: ('align' in shape && shape.align) || 'left',
    formats: $isRangeSelection(selection) ? FORMATS.filter(([f]) => selection.hasFormat(f)).map(([f]) => f).join(' ') : '',
    choice: $isPageTextNode(block) ? choiceOf(block.getShape()) : 'widget',
    link: $selectedLink() !== null,
    cite: citedId($selectedLink()?.getAddress()),
    block: block.getKey(),
    size: $sizeOf(),
  };
}

/**
 * Le menu « / », et celui des fiches après « @ » (D-1080) : ce qui est écrit après le signe, juste avant le curseur, en tête de bloc ou
 * après un blanc.
 */
interface Slash {
  key: string;
  cite: boolean;
  query: string;
  left: number;
  top: number;
}
const dismissKey = (s: Pick<Slash, 'key' | 'cite'>): string => `${s.key}${s.cite ? '@' : '/'}`;
const SLASH = /(?:^|\s)\/((?:\p{L}[\p{L}\d ]{0,23})?)$/u;
const CITE = /(?:^|[\s(«])@([\p{L}\p{N}][^@\n]{0,39}|)$/u;
function $slashOf(): Pick<Slash, 'key' | 'cite' | 'query'> | null {
  const selection = $getSelection();
  if (!$isRangeSelection(selection) || !selection.isCollapsed() || selection.anchor.type !== 'text') return null;
  const node = selection.anchor.getNode();
  const block = $pageNodeOf(node);
  if (!$isPageTextNode(block) || block.getShape().role === 'code' || block.getShape().kind === 'title' || !node.getParent()?.is(block)) return null;
  const before = node.getTextContent().slice(0, selection.anchor.offset);
  const cite = block.getShape().kind === 'text' ? CITE.exec(before)?.[1] : undefined;
  if (cite !== undefined) return { key: node.getKey(), cite: true, query: cite };
  const query = SLASH.exec(before)?.[1];
  return query === undefined ? null : { key: node.getKey(), cite: false, query };
}

/** Retire le signe et ce qui le suit. */
function $dropQuery(): boolean {
  const slash = $slashOf();
  const selection = $getSelection();
  if (!slash || !$isRangeSelection(selection)) return false;
  selection.anchor.set(slash.key, selection.anchor.offset - slash.query.length - 1, 'text');
  selection.removeText();
  return true;
}
/** Retire « /mot » et pose le bloc choisi. */
function $chooseSlash(choice: BlockChoice): void {
  if (!$dropQuery()) return;
  const block = $selectedBlocks()[0];
  if (block && !choice.image && !choice.live) $addChoice(block, choice);
}

/** Repères dessinés sur les blocs : place, puce ou numéro, ligne vide, bloc choisi. Des attributs seulement, jamais du contenu. */
function decorate(editor: LexicalEditor, origins: readonly NativeBlock[]): string {
  return editor.getEditorState().read(() => {
    const nodes = $pageNodes();
    const chosen = new Set($selectedBlocks().map((n) => n.getKey()));
    const selection = $getSelection();
    const caret = $isRangeSelection(selection) && selection.isCollapsed();
    const light = nodes.map((n): NativeBlock => {
      if (!$isPageTextNode(n)) return n.getWidget().block;
      const { kind, role, depth } = n.getShape();
      if (kind !== 'text') return { kind, text: '', links: [] };
      const from = n.getOrigin().from;
      const origin = from === null ? undefined : origins[from];
      const list = role === 'number' && origin?.kind === 'text' ? origin.list : undefined;
      return { kind, text: '', links: [], spans: [], ...(role ? { role } : {}), ...(depth ? { depth } : {}), ...(list ? { list } : {}) };
    });
    const numbers = listNumbers(light);
    nodes.forEach((n, i) => {
      const dom = editor.getElementByKey(n.getKey());
      if (!dom) return;
      dom.dataset.pageBlock = String(i + 1);
      const b = light[i]!;
      const mark = b.kind === 'text' && (b.role === 'bullet' || b.role === 'number') ? blockMark(b, numbers[i]!) : null;
      if (mark) dom.dataset.mark = mark;
      else delete dom.dataset.mark;
      dom.classList.toggle('is-empty', $isPageTextNode(n) && n.isEmpty());
      dom.classList.toggle('is-current', caret && chosen.has(n.getKey()));
      dom.classList.toggle('is-chosen', !$isPageTextNode(n) && chosen.has(n.getKey()));
    });
    return nodes.map((n) => n.getKey()).join(' ');
  });
}

const wordsIn = (blocks: readonly NativeBlock[]): number =>
  blocks
    .map((b) => (b.kind === 'table' ? [...b.columns, ...b.rows.flatMap((r) => r.cells)].join(' ') : b.kind === 'field' ? `${b.label} ${b.text}` : 'text' in b ? b.text : ''))
    .join(' ')
    .split(/\s+/)
    .filter((w) => /[\p{L}\d]/u.test(w)).length;

export function PageEditorCore({ renderWidget, draft, blocks, pictures, onPicture, nameOf, onPreparing, onChange, label, api, autoFocus, onLive, project, paper }: PageEditorProps) {
  const [editor] = useState(() =>
    createEditor({
      namespace: 'project-os-page',
      nodes: [...PAGE_NODES],
      theme: { text: { underline: 'page-u', strikethrough: 'page-s', underlineStrikethrough: 'page-us' } },
      onError: (error) => console.error('Éditeur de page :', error),
    }),
  );
  const input = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const start = useRef(draft);
  const latestOnChange = useRef(onChange);
  latestOnChange.current = onChange;
  const history = useRef(createEmptyHistoryState());
  /** Dernière frappe dans un champ de la page, et la page qu'elle a laissée. */
  const typed = useRef<{ field: Element; at: number; left: unknown } | null>(null);
  /** Une frappe suivie dans la même case ne fait qu'une étape. */
  const setTyped = (key: string, next: WidgetData): void => {
    const field = typingSource();
    const at = Date.now();
    const last = typed.current;
    const follows = !!last && last.field === field && at - last.at < TYPING_PAUSE_MS && last.left === history.current.current?.editorState;
    editor.update(() => { const n = $getNodeByKey(key); if ($isPageWidgetNode(n)) n.setWidget(next); }, { discrete: true, ...(follows ? { tag: [HISTORY_MERGE_TAG] } : {}) });
    typed.current = field && { field, at, left: history.current.current?.editorState };
  };
  const steps = useRef(paper?.steps);
  steps.current = paper?.steps;
  const [current, setCurrent] = useState<readonly DraftBlock[]>(draft);
  const [widgets, setWidgets] = useState<Record<string, WidgetData>>({});
  const [order, setOrder] = useState('');
  const [bar, setBar] = useState<Bar>(NO_BAR);
  const [link, setLink] = useState<LinkDraft | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [slash, setSlash] = useState<Slash | null>(null);
  const [slashAt, setSlashAt] = useState(0);
  /** Menu « / » fermé par Échap : il ne revient qu'avec une autre barre oblique. */
  const dismissed = useRef<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ before: string | null; top: number } | null>(null);
  /** Bloc à réglages où la personne vient de cliquer ou d'écrire : la zone de texte n'y a pas son curseur. */
  const [picked, setPicked] = useState<string | null>(null);
  const position = useMemo(() => new Map(order.split(' ').map((k, i) => [k, i])), [order]);
  const cites = usePageCites();
  const choices = useMemo<readonly (BlockChoice | CiteChoice)[]>(() => (!slash ? [] : slash.cite ? findCites(cites?.choices ?? [], slash.query) : findChoices(slash.query, !!onLive)), [slash, onLive, cites]);
  const open = slash !== null && choices.length > 0;

  const act = (fn: () => void): void => {
    // Un champ de la page (titre relié, cellule) garderait la frappe : la zone de texte reprend d'abord la main.
    if (input.current && document.activeElement !== input.current) input.current.focus({ preventScroll: true });
    editor.update(() => {
      if ($getSelection() === null) $getRoot().selectEnd();
      fn();
    });
    editor.focus();
  };
  const openLink = (): void => {
    editor.update(() => {
      if ($getSelection() === null) $getRoot().selectEnd();
    }, { discrete: true });
    const inText = editor.getEditorState().read(() => $selectedBlocks().every((n) => $isPageTextNode(n) && n.getShape().kind === 'text' && n.getShape().role !== 'code'));
    if (!inText) {
      setNotice('Un lien se pose dans un paragraphe ou une liste, pas dans un titre, un tableau ou du code.');
      return;
    }
    const draft = editor.getEditorState().read($linkDraft);
    if (citedId(draft.address)) {
      setNotice('Cette fiche est citée par « @ ». Pour en citer une autre, effacez-la, puis tapez « @ ».');
      return;
    }
    if (!draft.existing && editor.getEditorState().read($slotChosen)) {
      setNotice('Un lien ne contient pas de donnée : choisissez seulement le texte à relier.');
      return;
    }
    setNotice(null);
    setLink(draft);
  };
  const closeLink = (): void => {
    setLink(null);
    window.setTimeout(() => editor.focus(), 0);
  };
  const choose = (choice: BlockChoice | CiteChoice): void => {
    setSlash(null);
    if ('id' in choice) return act(() => { if ($dropQuery()) $insertCite(choice); });
    act(() => $chooseSlash(choice));
    if (choice.image) file.current?.click();
    if (choice.live) askLive(choice.live);
  };
  /** Le réglage s'ouvre par-dessus la page, qui perd son curseur : sa place est retenue à la demande. */
  const askLive = (kind: 'list' | 'chart'): void => {
    // Le « /mot » retiré à l'instant doit l'être aussi dans l'état relu.
    editor.update(() => undefined, { discrete: true });
    const [last, asked] = editor.getEditorState().read(() => [$selectedBlocks().at(-1)?.getKey() ?? null, $getSelection()?.clone() ?? null] as const);
    onLive?.(kind, (block) =>
      act(() => {
        const at = last ? $getNodeByKey(last) : null;
        if ($isRangeSelection(asked) && $getNodeByKey(asked.anchor.key) && $getNodeByKey(asked.focus.key)) {
          // « Insérer » ajoute : un texte choisi n'est pas remplacé.
          const { key, offset, type } = asked.isBackward() ? asked.anchor : asked.focus;
          const caret = asked.clone();
          caret.anchor.set(key, offset, type);
          caret.focus.set(key, offset, type);
          $setSelection(caret);
        } else if ($isPageNode(at)) $focusBlock(at);
        else $getRoot().selectEnd();
        $insertPlaced([{ block, from: null, like: null }], false);
      }),
    );
  };
  /** Images en préparation : l'enregistrement et le verrouillage de l'espace les attendent. */
  const preparing = useRef(new Set<Promise<void>>());
  const addPictures = (files: readonly PictureFile[], replace: boolean): void => {
    const work = placePictures(files, replace).finally(() => {
      preparing.current.delete(work);
      if (preparing.current.size === 0) live.current.onPreparing(false);
    });
    preparing.current.add(work);
    onPreparing(true);
  };
  /** Pose des images à la sélection, l'une sous l'autre ; celle qui ne peut pas entrer est dite. `replace` : à la place du texte choisi. */
  const placePictures = async (files: readonly PictureFile[], replace: boolean): Promise<void> => {
    setNotice(null);
    const [at, asked] = editor.getEditorState().read(() => [$selectedBlocks().at(-1)?.getKey() ?? null, $getSelection()?.clone() ?? null] as const);
    const placed: NativeBlock[] = [];
    let problem: string | null = null;
    for (const f of files) {
      const r = await preparePicture(f);
      if (!r.ok) {
        problem = `L’image n’a pas été ajoutée : ${r.problem}`;
        continue;
      }
      const id = newPictureId();
      live.current.onPicture(id, r.picture);
      placed.push({ kind: 'image', picture: id, alt: '', width: r.width, height: r.height });
    }
    // La page a pu se fermer pendant la préparation.
    if (!input.current) return;
    if (problem) setNotice(problem);
    if (placed.length === 0) return;
    act(() => {
      const node = at ? $getNodeByKey(at) : null;
      const here = $selectedBlocks().at(-1);
      // Le curseur est allé ailleurs entre-temps : l'image va là où elle a été demandée.
      if ($isPageNode(node) && node.isAttached() && !here?.is(node)) $focusBlock(node);
      const now = $getSelection();
      // « Insérer » ajoute ; seul un collage remplace le texte choisi, et seulement celui qui l'était au moment du collage.
      if ($isRangeSelection(now) && !now.isCollapsed() && !(replace && asked && now.is(asked))) {
        const { key, offset, type } = now.isBackward() ? now.anchor : now.focus;
        now.anchor.set(key, offset, type);
        now.focus.set(key, offset, type);
      }
      $insertPlaced(placed.map((block) => ({ block, from: null, like: null })), false);
    });
    // La page rend son contenu tout de suite : un enregistrement qui attendait cette image doit la voir.
    editor.update(() => undefined, { discrete: true });
  };
  const paint = (change: Paint): void => {
    let done = false;
    act(() => { done = $setPaint(change); setNotice(done ? null : 'La couleur se pose dans un paragraphe ou une liste, pas dans un titre ou un tableau.'); });
  };
  const align = (to: NativeAlign | 'left'): void => act(() => { setNotice($setAlign(to === 'left' ? undefined : to) ? null : 'Un titre, un paragraphe ou une image s’aligne ; ce bloc garde sa place.'); });

  // Ce que les gestionnaires posés une seule fois doivent lire à jour.
  /** Bloc choisi, tel que l'écran le règle. */
  const chosenKey = picked && position.has(picked) ? picked : bar.block;
  const chosenWidget = (chosenKey && widgets[chosenKey]) || null;
  const report = useRef(paper?.onSelection);
  report.current = paper?.onSelection;
  useEffect(() => {
    report.current?.(chosenKey ? { key: chosenKey, widget: chosenWidget, choice: bar.choice, align: bar.align, size: bar.size } : null);
  }, [chosenKey, chosenWidget, bar]);
  useEffect(() => {
    if (!paper) return;
    for (const dom of input.current?.children ?? []) (dom as HTMLElement).toggleAttribute('data-picked', dom === (chosenWidget && chosenKey ? editor.getElementByKey(chosenKey) : null));
  });
  /** Bloc de la palette, après le bloc choisi, ou à l'endroit où il est lâché (`before`). */
  const addBlock = (key: string, before?: string | null): void => {
    const choice = key === COLUMNS_CHOICE.key ? COLUMNS_CHOICE : BLOCK_CHOICES.find((c) => c.key === key);
    if (!choice) return;
    const anchor = picked;
    act(() => {
      const at = before ? $getNodeByKey(before) : null;
      if (before !== undefined && !choice.image && !choice.live) return $dropChoice(choice, $isPageNode(at) ? at : null);
      const chosen = before === undefined && anchor ? $getNodeByKey(anchor) : before === undefined ? $selectedBlocks().at(-1) : (at?.getPreviousSibling() ?? at);
      const last = $isPageNode(chosen) ? chosen : $pageNodes().at(-1);
      if (!last) return;
      if (choice.image || choice.live) $focusBlock(last);
      else $addChoice(last, choice);
    });
    if (choice.image) file.current?.click();
    if (choice.live) askLive(choice.live);
    if (choice.block?.kind !== 'table') return;
    // Un tableau nouveau s'écrit tout de suite, dès sa première case.
    editor.update(() => undefined, { discrete: true });
    const added = editor.getEditorState().read(() => $selectedBlocks()[0]?.getKey());
    // Son cadre se dessine au rendu suivant : la case est prise dès qu'elle existe, pour ne perdre aucune frappe.
    const into = (left: number) => {
      const cell = (added ? editor.getElementByKey(added) : null)?.querySelector('textarea');
      if (cell) cell.select();
      else if (left > 0) window.setTimeout(() => into(left - 1), 0);
    };
    window.setTimeout(() => into(20), 0);
  };

  const live = useRef({ open, choices, slashAt, choose, openLink, addPictures, act, pictures, onPicture, nameOf, onPreparing, addBlock, align, paint });
  live.current = { addBlock, align, paint, act, open, choices, slashAt, choose, openLink, addPictures, pictures, onPicture, nameOf, onPreparing };

  useEffect(() => {
    const root = input.current;
    if (!root) return undefined;
    const readSlash = (): void => {
      const found = editor.getEditorState().read($slashOf);
      const id = found && dismissKey(found);
      if (!found) dismissed.current = null;
      const rect = found && dismissed.current !== id && root.contains(document.activeElement) ? window.getSelection()?.getRangeAt(0).getBoundingClientRect() : null;
      const frame = sheet.current?.getBoundingClientRect();
      setSlash((prev) => {
        if (!found || !rect || !frame) return null;
        if (prev && prev.key === found.key && prev.cite === found.cite && prev.query === found.query) return prev;
        setSlashAt(0);
        return { ...found, left: Math.max(0, Math.min(rect.left - frame.left, frame.width - 300)), top: rect.bottom - frame.top + 6 };
      });
    };
    let loaded = false;
    const past = history.current;
    let stepped = false;
    const tellDepth = (): void => {
      steps.current?.onText({ undo: past.undoStack.length, redo: past.redoStack.length }, stepped);
      stepped = false;
    };
    const stop = mergeRegister(
      registerRichText(editor),
      registerHistory(editor, past, 400, Date.now, tellDepth),
      ...([[UNDO_COMMAND, 'undo'], [REDO_COMMAND, 'redo']] as const).map(([command, kind]) => editor.registerCommand(command, () => {
        if (steps.current?.step(kind)) return true;
        stepped = past[`${kind}Stack`].length > 0;
        return false;
      }, COMMAND_PRIORITY_CRITICAL)),
      registerPage(editor, {
        blocks,
        live: onLive && project,
        images: {
          known: () => live.current.pictures,
          add: (id, picture) => live.current.onPicture(id, picture),
          onRefused: (loss) => setNotice(lossNotice(loss)),
        },
        nameOf: (raw) => live.current.nameOf?.(raw) ?? raw,
        // Après la mise à jour en cours : un dépôt vient de placer le curseur.
        onPictures: (files) => void window.setTimeout(() => live.current.addPictures(files, true), 0),
        onLink: () => live.current.openLink(),
        onTied: () => setNotice(TIED_NOTICE),
        onLockedKept: () => setNotice('Un passage verrouillé ne se supprime pas ici : il a été gardé. Pour le retirer, ouvrez le document dans l’éditeur du poste.'),
      }),
      // Menu « / » ouvert : flèches, Entrée, Tab et Échap lui reviennent.
      editor.registerCommand(KEY_DOWN_COMMAND, (event) => {
        const { open: shown, choices: list, slashAt: at, choose: pick } = live.current;
        if (!shown || event.isComposing) return false;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') setSlashAt((at + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length);
        else if (event.key === 'Enter' || event.key === 'Tab') pick(list[at] ?? list[0]!);
        else if (event.key === 'Escape') {
          const shownFor = editor.getEditorState().read($slashOf);
          dismissed.current = shownFor && dismissKey(shownFor);
          setSlash(null);
        } else return false;
        event.preventDefault();
        event.stopPropagation();
        return true;
      }, COMMAND_PRIORITY_CRITICAL),
      editor.registerDecoratorListener((next) => setWidgets({ ...(next as Record<string, WidgetData>) })),
      editor.registerUpdateListener(({ editorState, dirtyElements, dirtyLeaves, tags }) => {
        setOrder(decorate(editor, blocks));
        const next = editorState.read($barOf);
        setBar((prev) => (prev.block === next.block && prev.choice === next.choice && prev.formats === next.formats && prev.link === next.link && prev.cite === next.cite && prev.align === next.align && prev.size === next.size ? prev : next));
        readSlash();
        // L'éditeur se dessine une première fois vide, avant le chargement : cette page vide n'est pas une écriture de la personne.
        if (tags.has(LOAD_TAG)) loaded = true;
        if (!loaded || tags.has(LOAD_TAG) || (dirtyElements.size === 0 && dirtyLeaves.size === 0)) return;
        const page = editorState.read(() => $readPage(blocks));
        setCurrent(page);
        latestOnChange.current(page);
      }),
    );
    editor.setRootElement(root);
    editor.update(() => {
      $loadPage(start.current);
      $setSelection(null);
    }, { discrete: true, tag: [LOAD_TAG, HISTORY_MERGE_TAG] });
    editor.dispatchCommand(CLEAR_HISTORY_COMMAND, undefined);
    if (autoFocus) {
      editor.update(() => {
        const first = $pageNodes().find((n) => $isPageTextNode(n) && n.getShape().kind === 'text') ?? $pageNodes()[0];
        if (first) $focusBlock(first);
      });
      editor.focus();
    }
    const onBlur = (): void => setSlash(null);
    root.addEventListener('blur', onBlur);
    return () => {
      root.removeEventListener('blur', onBlur);
      stop();
      editor.setRootElement(null);
    };
    // La page fait foi dès qu'elle est ouverte : une nouvelle version de départ ouvre un nouvel éditeur.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  // Sans étape à annuler : le texte du document n'a pas changé.
  useEffect(() => {
    if (!nameOf) return;
    // La donnée qui vient d'être placée attend encore : sans ce passage, elle se fondrait dans l'étape d'avant.
    editor.update(() => undefined, { discrete: true });
    editor.update(() => $renameSlots(nameOf), { tag: [HISTORY_MERGE_TAG] });
  }, [editor, nameOf]);

  useEffect(() => {
    if (!api) return undefined;
    api.current = {
      mapLinked: (change) =>
        editor.update(() => {
          for (const n of $pageNodes()) {
            if (!$isPageWidgetNode(n)) continue;
            const data = n.getWidget();
            const next = change(data.block);
            if (next) n.setWidget({ ...data, block: next });
          }
        }, { discrete: true }),
      insertText: (text) =>
        live.current.act(() => {
          const selection = $getSelection();
          if ($isRangeSelection(selection)) setNotice($insertBesideLink(text) ? 'Un lien ne contient pas de donnée : elle est placée juste après lui.' : null);
          else $insertPlaced([{ block: { kind: 'text', text, links: [], spans: [{ kind: 'text', text }] }, from: null, like: null }], false);
        }),
      insertBlocks: (added) => live.current.act(() => $insertPlaced(added.map((block) => ({ block, from: null, like: null })), false)),
      settled: async () => {
        const waited = preparing.current.size > 0;
        while (preparing.current.size > 0) await Promise.all(preparing.current);
        return waited;
      },
      undo: () => void editor.dispatchCommand(UNDO_COMMAND, undefined),
      redo: () => void editor.dispatchCommand(REDO_COMMAND, undefined),
      newStep: () => {
        const h = history.current;
        typed.current = null;
        if (h.redoStack.length === 0) return;
        h.redoStack = [];
        steps.current?.onText({ undo: h.undoStack.length, redo: 0 }, false);
      },
      addBlock: (key) => live.current.addBlock(key),
      setShape: (key) => {
        const shape = BLOCK_CHOICES.find((c) => c.key === key)?.shape;
        if (shape) live.current.act(() => $setShape($selectedBlocks(), shape));
      },
      setAlign: (to) => live.current.align(to),
      setSize: (size) => live.current.paint({ size: size ?? 0 }),
      setWidget: (key, step) => editor.update(() => { const n = $getNodeByKey(key); if ($isPageWidgetNode(n)) n.setWidget(step(n.getWidget())); }, { discrete: true }),
      removeBlock: (key) => live.current.act(() => { const n = $getNodeByKey(key); if ($isPageNode(n)) $removeBlock(n); }),
    };
    return () => {
      api.current = null;
    };
  }, [api, editor]);

  const go = (index: number): void => {
    const key = order.split(' ')[index];
    const dom = key ? editor.getElementByKey(key) : null;
    if (!dom || !key) return;
    dom.scrollIntoView({ block: 'start' });
    act(() => {
      const node = $getNodeByKey(key);
      if ($isPageNode(node)) $focusBlock(node, 'start');
    });
  };

  /** Bloc sous le pointeur (la marge de gauche compte). */
  const blockAt = (y: number): HTMLElement | null => {
    for (const dom of input.current?.children ?? []) {
      const r = dom.getBoundingClientRect();
      if (y >= r.top && y <= r.bottom + 4) return dom as HTMLElement;
    }
    return null;
  };
  const keyOf = (dom: HTMLElement | null): string | null => (dom?.dataset.pageBlock ? (order.split(' ')[Number(dom.dataset.pageBlock) - 1] ?? null) : null);

  const inSheet = (target: EventTarget): boolean => !!sheet.current?.contains(target as Node);
  /** Menu de la poignée ouvert : elle reste sur son bloc, même si le pointeur passe au-dessus d'un autre pour atteindre un geste. */
  const menuOpen = (): boolean => !!sheet.current?.querySelector('.page-grip [aria-expanded="true"]');
  const onMove = (e: React.MouseEvent): void => {
    if (drop || !inSheet(e.target) || menuOpen()) return;
    const next = keyOf(blockAt(e.clientY));
    if (next) setHover(next);
  };

  const handleKey = hover && position.has(hover) ? hover : bar.block;
  const handleDom = handleKey ? editor.getElementByKey(handleKey) : null;
  /** Blocs que vise la poignée : tous ceux de la sélection si le bloc en fait partie. */
  const $targets = (): PageNode[] => {
    const chosen = $selectedBlocks();
    if (chosen.some((n) => n.getKey() === handleKey)) return chosen;
    const node = handleKey ? $getNodeByKey(handleKey) : null;
    return $isPageNode(node) ? [node] : [];
  };
  /** Un déplacement refusé se dit ; au bord de la page, il n'y a rien à dire. */
  const told = (done: boolean | null): void => {
    if (done === false) setNotice(TIED_NOTICE);
  };
  const isLocked = handleKey !== null && widgets[handleKey]?.block.kind === 'locked';
  const chosen = handleKey === null ? undefined : widgets[handleKey]?.block;
  const isFrozen = chosen?.kind === 'live' && (!chosen.source || !!chosen.elsewhere);
  const blockEntries: MenuEntry[] = [
    { key: 'below', label: 'Ajouter une ligne dessous', onSelect: () => act(() => { const last = $targets().at(-1); if (last) { const fresh = last.insertAfter($newLine(last)) as PageNode; $focusBlock(fresh); } }) },
    { key: 'copy', label: 'Dupliquer', onSelect: () => act(() => { for (const n of $targets().reverse()) $duplicate(n); }), ...(isLocked ? { disabled: 'Un passage verrouillé ne se copie pas ici.' } : isFrozen ? { disabled: 'Cliquez d’abord sur « Régler… » : ce bloc ne suit plus le projet.' } : {}) },
    { key: 'up', label: 'Monter', onSelect: () => act(() => { told($moveBlocks($targets(), -1)); }) },
    { key: 'down', label: 'Descendre', onSelect: () => act(() => { told($moveBlocks($targets(), 1)); }) },
    { key: 'remove', label: 'Supprimer', separatorBefore: true, onSelect: () => act(() => { for (const n of $targets()) $removeBlock(n); }), ...(isLocked ? { disabled: 'Un passage verrouillé reste dans le document.' } : {}) },
  ];

  /** Trait de pose sous le pointeur, et le bloc qu'il précède. */
  const lineAt = (y: number): { before: string | null; top: number } => {
    const frame = sheet.current!.getBoundingClientRect();
    const doms = [...(input.current?.querySelectorAll<HTMLElement>(':scope > [data-page-block]') ?? [])];
    const next = doms.find((dom) => { const r = dom.getBoundingClientRect(); return y < r.top + r.height / 2; });
    return { before: keyOf(next ?? null), top: (next ? next.getBoundingClientRect().top : (doms.at(-1)?.getBoundingClientRect().bottom ?? frame.top)) - frame.top };
  };

  /** Glisser la poignée : un trait montre où le bloc sera posé. Sans mouvement, le clic ouvre le menu du bloc. */
  const onGrip = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0 || !handleKey) return;
    const from = e.clientY;
    const dragged = handleKey;
    let target: { before: string | null; top: number } | null = null;
    let moving = false;
    const move = (ev: PointerEvent): void => {
      if (!moving && Math.abs(ev.clientY - from) < 5) return;
      moving = true;
      target = lineAt(ev.clientY);
      setDrop(target);
    };
    const end = (ev: PointerEvent): void => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      setDrop(null);
      if (!moving) return;
      // Le relâchement après un glisser n'est pas un clic sur la poignée.
      const swallow = (c: MouseEvent): void => { c.stopPropagation(); c.preventDefault(); };
      window.addEventListener('click', swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
      if (ev.type === 'pointercancel' || !target) return;
      const { before } = target;
      act(() => {
        const node = $getNodeByKey(dragged);
        const at = before ? $getNodeByKey(before) : null;
        if ($isPageNode(node)) told($placeBefore(node, $isPageNode(at) ? at : null));
      });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  /** Glisser venu de l'écran : pris avant Lexical, qui n'en connaît pas les types. */
  const dragged = (e: ReactDragEvent): 'block' | 'data' | null => (!paper || !inSheet(e.target) ? null : e.dataTransfer.types.includes(BLOCK_DRAG) ? 'block' : e.dataTransfer.types.includes(DATA_DRAG) ? 'data' : null);
  const onDragOver = (e: ReactDragEvent): void => {
    const kind = dragged(e);
    if (!kind) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
    if (kind === 'block') setDrop(lineAt(e.clientY));
  };
  const onDrop = (e: ReactDragEvent): void => {
    const kind = dragged(e);
    if (!kind) return;
    e.preventDefault();
    e.stopPropagation();
    setDrop(null);
    if (kind === 'block') return addBlock(paper!.droppedBlock(e.dataTransfer), lineAt(e.clientY).before);
    const field = (e.target as HTMLElement).closest<HTMLElement>('input, textarea');
    if (field) field.focus({ preventScroll: true });
    else act(() => $selectAtPoint(editor, e.clientX, e.clientY));
    paper!.onDropped(e.dataTransfer);
  };
  /** Une image ou un trait se choisit d'un clic ; un tableau se choisit dès qu'on écrit dans une de ses cases. */
  const onPick = (e: React.SyntheticEvent): void => {
    if (!paper || !input.current?.contains(e.target as Node)) return;
    const target = e.target as HTMLElement;
    if (target === input.current) return setPicked(null);
    const host = target.closest<HTMLElement>('.page-widget');
    const key = keyOf(host);
    if (e.type === 'focus') setPicked(key);
    else if (key && host && !target.closest('input, textarea, button, select')) act(() => { const n = $getNodeByKey(key); if ($isPageNode(n)) $focusBlock(n); });
  };

  /** Clic sur la case d'un élément à cocher : elle est dessinée dans la marge du bloc. */
  const onBoxClick = (e: React.MouseEvent<HTMLDivElement>): void => {
    const cited = e.ctrlKey || e.metaKey ? (e.target as HTMLElement).closest<HTMLElement>('[data-cite]')?.dataset.cite : undefined;
    if (cited && cites) return cites.open(cited);
    const dom = (e.target as HTMLElement).closest<HTMLElement>('.page-todo, .page-done');
    const box = dom?.getBoundingClientRect();
    if (!dom || !box || e.clientX > box.left + parseFloat(getComputedStyle(dom).paddingLeft)) return;
    const key = keyOf(dom);
    editor.update(() => { $toggleDone(key ? ($getNodeByKey(key) as PageNode | null) : null); });
  };

  const shown = BLOCK_CHOICES.filter((c) => c.shape);
  const shape = shown.find((c) => c.key === bar.choice)?.label ?? (bar.choice === 'title' ? 'Titre du document' : 'Forme');
  const list = 'page-slash';
  const words = wordsIn(current.map((d) => d.block));
  const formats = bar.formats.split(' ');
  return (
    // Tableaux et images sont dessinés par un portail : leurs gestes n'arrivent qu'ici, pas à la feuille.
    <div
      className="page-editor"
      onMouseMove={onMove}
      onDragOverCapture={onDragOver}
      onDropCapture={onDrop}
      onDragLeave={(e) => { if (paper && !sheet.current?.contains(e.relatedTarget as Node | null)) setDrop(null); }}
      onFocusCapture={onPick}
      onPointerDownCapture={onPick}
    >
      <div className="page-editor-bar">
        {!paper && <MenuButton size="sm" ariaLabel={`${shape} : forme du bloc`} label={shape} testId="page-shape" entries={shown.map((c) => ({ key: c.key, label: c.label, onSelect: () => act(() => $toggleShape(c.shape!)) }))} />}
        <RichEditorBar
          label={label}
          items={[
            ...FORMATS.map(([format]) => ({ key: format as string, label: FORMAT_LABELS[format]!, pressed: formats.includes(format), run: () => act(() => void editor.dispatchCommand(FORMAT_TEXT_COMMAND, format as TextFormatType)) })),
            { key: 'link', label: 'Lien', pressed: bar.link && !bar.cite, run: openLink },
            ...(bar.cite && cites ? [{ key: 'cite', label: 'Ouvrir la fiche', pressed: false, run: () => cites.open(bar.cite!) }] : []),
          ]}
        />
        <MenuButton
          size="sm"
          label="Couleur"
          testId="page-color"
          entries={[
            ...INKS.map(([color, name]) => ({ key: `ink-${color}`, label: swatch({ color }, name), onSelect: () => paint({ color }) })),
            ...FILLS.map(([fill, name], i) => ({ key: `fill-${fill}`, label: swatch({ fill }, name), separatorBefore: i === 0, onSelect: () => paint({ fill }) })),
            { key: 'none', label: 'Sans couleur', separatorBefore: true, onSelect: () => paint({ color: '', fill: '' }) },
          ]}
        />
        {!paper && <MenuButton size="sm" ariaLabel={`Alignement : ${ALIGNS.find(([k]) => k === bar.align)![1].toLowerCase()}`} label={ALIGNS.find(([k]) => k === bar.align)![1]} testId="page-align" entries={ALIGNS.map(([key, name]) => ({ key, label: name, onSelect: () => align(key) }))} />}
        <input ref={file} type="file" accept="image/png,image/jpeg" multiple hidden aria-label="Image à ajouter à la page" data-testid="page-picture-file" onChange={(e) => { const chosen = [...(e.target.files ?? [])]; e.target.value = ''; if (chosen.length) addPictures(chosen, false); }} />
        {!paper && <MenuButton size="sm" label="Insérer" testId="page-insert" entries={choicesFor(!!onLive).filter((c) => c.key !== 'text').map((c) => ({ key: c.key, label: c.label, onSelect: () => c.image ? file.current?.click() : c.live ? askLive(c.live) : act(() => { const at = $selectedBlocks().at(-1) ?? $pageNodes().at(-1); if (at) $addChoice(at, c); }) }))} />}
        {!paper && <span className="page-editor-steps">
          <button type="button" className="btn btn-sm btn-ghost" aria-label="Annuler la dernière modification" title="Annuler (Ctrl+Z)" onClick={() => editor.dispatchCommand(UNDO_COMMAND, undefined)}><Sign kind="undo" /></button>
          <button type="button" className="btn btn-sm btn-ghost" aria-label="Rétablir la modification annulée" title="Rétablir (Ctrl+Y)" onClick={() => editor.dispatchCommand(REDO_COMMAND, undefined)}><Sign kind="redo" /></button>
        </span>}
      </div>
      {notice && <p className="banner banner-info small" role="status">{notice}</p>}
      <div className={paper ? 'page-paper' : 'page-editor-body'} style={paper?.style}>
        {paper ? paper.above : <PagePlan nameOf={nameOf} blocks={current.map((d) => d.block)} onGo={go} />}
        <div ref={sheet} className="page-sheet" onMouseLeave={() => { if (!menuOpen()) setHover(null); }}>
          {handleKey && handleDom && (
            <div className="page-grip" style={{ top: handleDom.offsetTop }} onPointerDown={onGrip} title="Glisser pour déplacer, cliquer pour les gestes">
              <MenuButton key={handleKey} size="sm" bare floating label={<Sign kind="grip" />} ariaLabel={`Gestes sur le bloc ${(position.get(handleKey) ?? 0) + 1}`} testId="page-grip" entries={blockEntries} />
            </div>
          )}
          <div
            ref={input}
            className="page-input"
            data-testid="page-input"
            role="textbox"
            aria-multiline="true"
            aria-label="Texte de la page"
            aria-describedby="page-editor-help"
            aria-controls={open ? list : undefined}
            aria-activedescendant={open ? `${list}-${slashAt}` : undefined}
            tabIndex={0}
            spellCheck
            // Lexical gère seul le contenu de cette zone : React n'y rend aucun enfant.
            contentEditable
            suppressContentEditableWarning
            onClick={onBoxClick}
          />
          {drop && <div className="page-drop" style={{ top: drop.top }} />}
          {open && slash && (
            <ul className="page-slash" id={list} role="listbox" aria-label={slash.cite ? 'Citer une fiche du projet' : 'Ajouter un bloc'} style={{ left: slash.left, top: slash.top }}>
              {choices.map((c, i) => (
                <li key={'id' in c ? c.id : c.key} id={`${list}-${i}`} role="option" aria-selected={i === slashAt} ref={i === slashAt ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined} onMouseDown={(e) => e.preventDefault()} onMouseMove={() => setSlashAt(i)} onClick={() => choose(c)}>
                  <strong>{'id' in c ? c.title : c.label}</strong>
                  <span className="small muted">{'id' in c ? `${c.ref} · ${c.type}` : c.hint}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {paper?.below}
      </div>
      <div className="page-editor-foot small muted" id="page-editor-help">
        <span>{plural(words, 'mot', 'mots')}</span>
        <span>Tapez « / » pour ajouter un titre, une liste, un tableau ou une image.{cites && ' Tapez « @ » pour citer une fiche du projet.'}</span>
        <MoreHelp label="Raccourcis">
          <p>Une image se colle ou se dépose aussi dans la page.</p>
          <p>Ctrl+B gras, Ctrl+I italique, Ctrl+U souligné, Ctrl+K lien. Alt et les flèches haut ou bas déplacent un bloc. Tab décale un élément de liste. Ctrl+Entrée coche une case.</p>
        </MoreHelp>
      </div>
      {Object.entries(widgets).map(([key, data]) => {
        const host = editor.getElementByKey(key);
        if (!host || !position.has(key)) return null;
        return createPortal(
          renderWidget({ ...data, id: `page-${key}`, index: position.get(key)!, onChange: (next) => setTyped(key, next), onBelow: () => act(() => { const n = $getNodeByKey(key); if ($isPageNode(n)) $focusBlock(n.insertAfter($newLine(n)) as PageNode); }) }),
          host,
          key,
        );
      })}
      {link && (
        <LinkDialog
          draft={link}
          onApply={(text, address) => {
            let done = false;
            editor.update(() => { done = $applyLink(text, address); }, { discrete: true });
            if (done) closeLink();
            return done;
          }}
          onRemove={() => { editor.update($removeLink, { discrete: true }); closeLink(); }}
          onClose={closeLink}
        />
      )}
    </div>
  );
}
