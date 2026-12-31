/**
 * Comportement de l'éditeur de page (D-590) : clavier, collage, dépôt, gardes de sécurité et de structure.
 *
 * Sécurité, comme `components/rich-editor/guards.ts` : seul `text/plain` entre ou sort ; ni HTML, ni format interne de Lexical. Un
 * fichier n'entre que s'il est une image, contrôlée et ré-encodée par `picture.ts`. Ce qui est copié dans la page est gardé en mémoire (jamais dans le presse-papiers) : si le texte collé est exactement
 * celui-là, les blocs reviennent avec leur mise en forme.
 */
import { liveAsBlocks } from '../../../../core/documents/live-flat';
import {
  $addUpdateTag, $createRangeSelection, $getNearestNodeFromDOMNode, $getRoot, $getSelection, $isEventFromEmbeddedInput, $isNodeSelection, $isRangeSelection, $isTextNode, $setSelection,
  COMMAND_PRIORITY_CRITICAL, COMMAND_PRIORITY_HIGH, CONTROLLED_TEXT_INSERTION_COMMAND, COPY_COMMAND, CUT_COMMAND, DELETE_CHARACTER_COMMAND, DELETE_LINE_COMMAND, DELETE_WORD_COMMAND, DRAGOVER_COMMAND, DRAGSTART_COMMAND, DROP_COMMAND, FORMAT_ELEMENT_COMMAND, FORMAT_TEXT_COMMAND,
  HISTORY_MERGE_TAG, INDENT_CONTENT_COMMAND, INSERT_LINE_BREAK_COMMAND, INSERT_PARAGRAPH_COMMAND, INSERT_TAB_COMMAND, KEY_DOWN_COMMAND, KEY_ENTER_COMMAND, KEY_SPACE_COMMAND, KEY_TAB_COMMAND, OUTDENT_CONTENT_COMMAND, PASTE_COMMAND, PASTE_TAG,
  REDO_COMMAND, RootNode, SELECTION_CHANGE_COMMAND, SET_TEXT_FORMAT_COMMAND, TEXT_TYPE_TO_FORMAT, TextNode, UNDO_COMMAND, mergeRegister,
  type LexicalEditor, type TextFormatType,
} from 'lexical';
import { NATIVE_LIMITS, type NativeBlock, type NativePicture, type NativePictures } from '../../../../core/contracts/api/documents';
import { pageAddress } from '../../../../core/documents/citations';
import { RichLinkNode } from '../RichLinkNode';
import { $crossSlot, $isSlotNode, $wholeSlots, SlotNode } from '../SlotNode';
import { $nameSlots, FORMATS, $nodeOf, inkStyle, paintOfStyle, type NameOf, type Placed } from './convert';
import { newPictureId, pictureFilesOf, reusable } from './picture';
import { plural } from '../../text';
import { $isPageTextNode, PageTextNode } from './nodes';
import {
  $afterCiteSpace, $applyStart, $enter, $insertPlaced, $keepPageBlocks, $moveBlocks, $pageNodeOf, $pageNodes, $pasteLink, $readSelection, $removeBlock, $restoreLocked, $selectedBlocks, $shiftDepth, $stopAtWidget, $toggleDone, blocksOfText, copyOf, plainOf,
} from './ops';

/** Marque d'une mise à jour qui charge la page : jamais une écriture de la personne. */
export const LOAD_TAG = 'page-editor-load';

const allowed = (format: TextFormatType): boolean => FORMATS.some(([f]) => f === format);

/** Dernière copie faite dans une page : le texte mis au presse-papiers, les blocs qu'il représente et la page d'où ils viennent. */
let copied: { text: string; placed: Placed[]; inline: boolean; editor: LexicalEditor; /** Projet de la page copiée. */ project: string | undefined; pictures: NativePictures } | null = null;

/** Images de la page : celles qu'elle connaît, et l'ajout d'une autre. */
export interface PageImages {
  known(): NativePictures;
  add(id: string, picture: NativePicture): void;
  /** Une partie de ce qui a été copié d'un autre document n'est pas entrée telle quelle ; dit une fois par collage. */
  onRefused(loss: PasteLoss): void;
}

/** Ce qu'un collage n'a pas repris tel quel d'un autre document. */
export interface PasteLoss {
  /** Images que le fichier d'arrivée n'accepte pas. */
  pictures: number;
  /** Passages verrouillés arrivés en texte simple. */
  plain: number;
  /** Passages verrouillés sans texte : rien n'en arrive. */
  empty: number;
}

/** Ce que l'écran dit d'un collage incomplet. */
export function lossNotice({ pictures, plain, empty }: PasteLoss): string {
  const out: string[] = [];
  if (pictures === 1) out.push('Une image de l’autre document n’a pas été collée. Ajoutez-la ici par « Insérer », puis « Image ».');
  if (pictures > 1) out.push(`${pictures} images de l’autre document n’ont pas été collées. Ajoutez-les ici par « Insérer », puis « Image ».`);
  if (plain === 1) out.push('1 passage verrouillé de l’autre document a été collé en texte simple, sans sa mise en forme ni ses images.');
  if (plain > 1) out.push(`${plain} passages verrouillés de l’autre document ont été collés en texte simple, sans leur mise en forme ni leurs images.`);
  if (empty > 0) out.push(plural(empty, 'passage verrouillé sans texte n’a pas été collé.', 'passages verrouillés sans texte n’ont pas été collés.'));
  return out.join(' ');
}

/** Aperçu d'un passage verrouillé sans texte, une image seule (`wordml-native.ts`). */
const NO_TEXT = '[image]';

/** Texte en paragraphes que le fichier accepte : coupé à une fin de ligne s'il y en a une. */
function inParagraphs(text: string): string[] {
  const out: string[] = [];
  let at = 0;
  while (text.length - at > NATIVE_LIMITS.text) {
    const line = text.lastIndexOf('\n', at + NATIVE_LIMITS.text);
    const end = line > at ? line : at + NATIVE_LIMITS.text;
    out.push(text.slice(at, end));
    at = line > at ? end + 1 : end;
  }
  return [...out, text.slice(at)];
}

function plainTextOf(event: unknown): string {
  const e = event as { clipboardData?: DataTransfer | null; dataTransfer?: DataTransfer | null; data?: string | null } | null;
  const transfer = e?.clipboardData ?? e?.dataTransfer ?? null;
  if (transfer) return transfer.getData('text/plain');
  return typeof e?.data === 'string' ? e.data : '';
}

/** Colle un texte : la copie gardée en mémoire si c'est elle, une adresse, ou un texte lu ligne par ligne. */
export function $pasteText(editor: LexicalEditor, raw: string, images: PageImages, live?: string): void {
  const text = raw.replace(/\r\n?/g, '\n');
  if (!text) return;
  $wholeSlots();
  const selection = $getSelection();
  const here = $isRangeSelection(selection) ? $pageNodeOf(selection.anchor.getNode()) : null;
  const inCode = $isPageTextNode(here) && here.getShape().role === 'code';
  if (copied && copied.text === text && !inCode) {
    const present = new Set($pageNodes().map((n) => n.getOrigin().from));
    const same = copied.editor === editor;
    const { pictures } = copied;
    const loss: PasteLoss = { pictures: 0, plain: 0, empty: 0 };
    /** Image copiée : la page la connaît, ou elle la reçoit. */
    const $picture = (p: Placed): Placed | null => {
      if (p.block.kind !== 'image' || images.known()[p.block.picture]) return p;
      const picture = pictures[p.block.picture];
      if (!picture || !reusable(picture)) {
        loss.pictures++;
        return null;
      }
      const id = newPictureId();
      images.add(id, picture);
      return { ...p, block: { ...p.block, picture: id } };
    };
    const placed = copied.placed.flatMap((p): Placed[] => {
      if (p.block.kind === 'locked') {
        // Dans sa page, il n'est jamais parti : coupé avec le reste, il y revient de lui-même.
        if (same) return [];
        const shown = p.block.full ?? p.block.preview;
        if (!shown.trim() || shown === NO_TEXT) {
          loss.empty++;
          return [];
        }
        loss.plain++;
        return inParagraphs(shown).map((text) => ({ block: { kind: 'text', text, links: [], spans: [{ kind: 'text', text }] }, from: null, like: null }));
      }
      if (same && p.from !== null && !present.has(p.from)) return [p];
      // Un autre projet, un modèle, des réglages perdus : rien à suivre ici. Les données se collent telles que le fichier les porte.
      if (p.block.kind === 'live' && (!live || live !== copied!.project || !p.block.source || p.block.elsewhere)) return liveAsBlocks(p.block.data).map((block) => ({ block, from: null, like: null }));
      const copy = copyOf(p.block, same ? p.from : null, same ? p.like : null);
      const placedCopy = copy && $picture(copy);
      return placedCopy ? [placedCopy] : [];
    });
    $insertPlaced(placed, copied.inline);
    if (loss.pictures + loss.plain + loss.empty > 0) images.onRefused(loss);
    return;
  }
  if (inCode && $isRangeSelection(selection)) {
    selection.insertRawText(text);
    return;
  }
  if ($pasteLink(text)) return;
  const blocks = blocksOfText(text);
  const [first] = blocks;
  // Une seule ligne entre dans le texte, sauf si elle porte le signe d'une liste, d'un titre ou d'une citation.
  const signed = (first?.kind === 'text' && !!first.role && first.role !== 'quote') || /^\s*(?:#{1,3}|>)\s/.test(text);
  $insertPlaced(blocks.map((block) => ({ block, from: null, like: null })), !text.trim().includes('\n') && !signed);
}

/** Copie la sélection : texte lisible au presse-papiers, blocs en mémoire. */
function $copy(editor: LexicalEditor, event: unknown, images: PageImages, project: string | undefined): boolean {
  const transfer = (event as { clipboardData?: DataTransfer | null } | null)?.clipboardData ?? null;
  const { placed, inline } = $readSelection();
  if (!event || !transfer || placed.length === 0) return false;
  const text = plainOf(placed.map((p) => p.block), inline);
  if (!text) return false;
  (event as Event).preventDefault();
  transfer.setData('text/plain', text);
  copied = { text, placed, inline, editor, project, pictures: images.known() };
  return true;
}

function $cut(): void {
  const selection = $getSelection();
  if ($isRangeSelection(selection)) selection.removeText();
  else if ($isNodeSelection(selection)) for (const b of $selectedBlocks()) $removeBlock(b);
}

export function $selectAtPoint(editor: LexicalEditor, x: number, y: number): void {
  const doc = editor.getRootElement()?.ownerDocument;
  const caret = doc?.caretRangeFromPoint?.(x, y);
  const node = caret ? $getNearestNodeFromDOMNode(caret.startContainer) : null;
  const block = $pageNodeOf(node);
  if (!caret || !node || !block) return void $getRoot().selectEnd();
  if (!$isTextNode(node)) return void ($isPageTextNode(block) ? block.selectEnd() : block.selectNext());
  const selection = $createRangeSelection();
  const offset = Math.min(caret.startOffset, node.getTextContentSize());
  selection.anchor.set(node.getKey(), offset, 'text');
  selection.focus.set(node.getKey(), offset, 'text');
  $setSelection(selection);
}

const BITS = FORMATS.reduce((bits, [f]) => bits | (TEXT_TYPE_TO_FORMAT[f] ?? 0), 0);
/** Texte : les quatre mises en forme connues et les deux couleurs, rien d'autre ; aucune dans un titre (le fichier Word n'en garderait pas). */
function $cleanText(node: TextNode): void {
  const block = $pageNodeOf(node);
  const titled = $isPageTextNode(block) && block.getShape().kind !== 'text';
  const kept = titled ? 0 : node.getFormat() & BITS;
  const style = titled ? '' : inkStyle(paintOfStyle(node.getStyle()));
  if (node.getFormat() !== kept) node.setFormat(kept);
  if (node.getStyle() !== style) node.setStyle(style);
  // Une donnée placée reste d'un seul tenant.
  if (node.getMode() !== 'normal' && !$isSlotNode(node)) node.setMode('normal');
}

/** Lien : adresse sûre, dans un paragraphe, jamais dans un autre lien ; sinon son texte reste, sans adresse. */
function $cleanLink(link: RichLinkNode): void {
  const block = $pageNodeOf(link);
  const fits = pageAddress(link.getAddress()) && $isPageTextNode(block) && block.getShape().kind === 'text' && link.getParent()?.is(block);
  if (fits && !link.isEmpty()) return;
  for (const child of link.getChildren()) link.insertBefore(child);
  link.remove();
}

export interface PageBehaviour {
  /** Blocs de la version de départ. */
  blocks: readonly NativeBlock[];
  images: PageImages;
  /** Projet de la page : ses listes et graphiques copiés continuent de le suivre. Absent : un modèle. */
  live?: string | undefined;
  /** Noms des données placées ; absent : un repère reste écrit tel quel. */
  nameOf?: NameOf;
  /** Fichiers d'image collés ou déposés, à poser à la sélection. */
  onPictures(files: readonly File[]): void;
  /** Ctrl+K. */
  onLink(): void;
  /** Un passage verrouillé avait été retiré avec le reste : il est revenu à sa place. */
  onLockedKept(): void;
  /** Un déplacement a été refusé : il croiserait deux passages qui vont ensemble. */
  onTied(): void;
}

export function registerPage(editor: LexicalEditor, { blocks, images, live, nameOf, onPictures, onLink, onLockedKept, onTied }: PageBehaviour): () => void {
  const refuse = () => true;
  const locked = blocks.flatMap((b, i) => (b.kind === 'locked' ? [i] : []));
  let loaded = false;
  /** Événement d'un champ de tableau ou de formulaire : il se traite dans ce champ, Lexical n'y touche pas. */
  const embedded = (event: unknown) => !!event && $isEventFromEmbeddedInput(event as Event);
  /** Aucun geste ne coupe un nom de donnée : la sélection en sort avant lui. */
  const whole = () => { $crossSlot(); return false; };
  return mergeRegister(
    editor.registerCommand(SELECTION_CHANGE_COMMAND, () => {
      $crossSlot();
      return false;
    }, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(KEY_ENTER_COMMAND, whole, COMMAND_PRIORITY_CRITICAL),
    ...[INSERT_PARAGRAPH_COMMAND, INSERT_LINE_BREAK_COMMAND, FORMAT_TEXT_COMMAND, CONTROLLED_TEXT_INSERTION_COMMAND].map((command) => editor.registerCommand(command as typeof INSERT_PARAGRAPH_COMMAND, whole, COMMAND_PRIORITY_CRITICAL)),
    ...[DELETE_CHARACTER_COMMAND, DELETE_WORD_COMMAND, DELETE_LINE_COMMAND].map((command) => editor.registerCommand(command, whole, COMMAND_PRIORITY_CRITICAL)),
    editor.registerCommand(KEY_DOWN_COMMAND, (event) => {
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      const target = event.target as HTMLElement | null;
      const inside = embedded(event) || !!target?.closest?.('.page-widget button, .page-widget select');
      if (inside) {
        // Annuler et rétablir valent pour toute la page, champs compris.
        const undo = mod && !event.altKey && key === 'z';
        const redo = mod && !event.altKey && (key === 'y' || (undo && event.shiftKey));
        if (undo || redo) {
          event.preventDefault();
          editor.dispatchCommand(redo ? REDO_COMMAND : UNDO_COMMAND, undefined);
        }
        return true;
      }
      if (mod && !event.altKey && key === 'k') {
        event.preventDefault();
        event.stopPropagation();
        onLink();
        return true;
      }
      if (event.altKey && !mod && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        event.preventDefault();
        if ($moveBlocks($selectedBlocks(), event.key === 'ArrowUp' ? -1 : 1) === false) onTied();
        return true;
      }
      return false;
    }, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(KEY_ENTER_COMMAND, (event) => {
      if (event && (event.ctrlKey || event.metaKey)) {
        const done = $selectedBlocks().filter((b) => $toggleDone(b)).length > 0;
        if (done) event.preventDefault();
        return done;
      }
      if (event?.shiftKey || !$enter()) return false;
      event?.preventDefault();
      return true;
    }, COMMAND_PRIORITY_HIGH),
    ...[DELETE_CHARACTER_COMMAND, DELETE_WORD_COMMAND, DELETE_LINE_COMMAND].map((command) => editor.registerCommand(command, (isBackward) => $stopAtWidget(isBackward), COMMAND_PRIORITY_HIGH)),
    editor.registerCommand(KEY_SPACE_COMMAND, (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || !($afterCiteSpace() || $applyStart())) return false;
      event.preventDefault();
      return true;
    }, COMMAND_PRIORITY_HIGH),
    // Tab : le retrait dans une liste ; ailleurs, la touche passe au champ suivant comme partout dans l'application.
    editor.registerCommand(KEY_TAB_COMMAND, (event) => {
      if (event.ctrlKey || event.altKey || !$shiftDepth(event.shiftKey ? -1 : 1)) return false;
      event.preventDefault();
      return true;
    }, COMMAND_PRIORITY_HIGH),
    editor.registerCommand(INDENT_CONTENT_COMMAND, () => $shiftDepth(1) || true, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(OUTDENT_CONTENT_COMMAND, () => $shiftDepth(-1) || true, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(INSERT_TAB_COMMAND, refuse, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(FORMAT_TEXT_COMMAND, (format) => !allowed(format), COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(SET_TEXT_FORMAT_COMMAND, refuse, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(FORMAT_ELEMENT_COMMAND, refuse, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(PASTE_COMMAND, (event) => {
      if (embedded(event)) return true;
      event.preventDefault();
      const text = plainTextOf(event);
      // Word et les tableurs joignent au texte copié une image de ce texte : le texte prime.
      const files = text.trim() ? [] : pictureFilesOf(event);
      if (files.length) onPictures(files);
      else {
        $addUpdateTag(PASTE_TAG);
        $pasteText(editor, text, images, live);
      }
      return true;
    }, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(DROP_COMMAND, (event) => {
      if (embedded(event)) return true;
      event.preventDefault();
      const files = pictureFilesOf(event);
      if (files.length) {
        $selectAtPoint(editor, event.clientX, event.clientY);
        onPictures(files);
        return true;
      }
      const text = plainTextOf(event);
      if (!text) return true;
      $selectAtPoint(editor, event.clientX, event.clientY);
      $addUpdateTag(PASTE_TAG);
      $pasteText(editor, text, images, live);
      return true;
    }, COMMAND_PRIORITY_CRITICAL),
    // Un fichier au-dessus de la page : le navigateur ne laisse le poser que si la page le dit.
    editor.registerCommand(DRAGOVER_COMMAND, (event) => {
      if (!event.dataTransfer?.types.includes('Files')) return false;
      event.preventDefault();
      return true;
    }, COMMAND_PRIORITY_CRITICAL),
    // Aucun glisser depuis l'éditeur : le navigateur y joindrait le HTML de la sélection.
    editor.registerCommand(DRAGSTART_COMMAND, (event) => {
      event.preventDefault();
      return true;
    }, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(CONTROLLED_TEXT_INSERTION_COMMAND, (eventOrText) => {
      if (typeof eventOrText === 'string') return false;
      if (embedded(eventOrText)) return true;
      const text = plainTextOf(eventOrText);
      const selection = $getSelection();
      if (!text || !$isRangeSelection(selection)) return true;
      if (eventOrText.inputType === 'insertReplacementText') selection.insertText(text.replace(/\s*\n\s*/g, ' '));
      else $pasteText(editor, text, images, live);
      return true;
    }, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(COPY_COMMAND, (event) => {
      if (!embedded(event)) $copy(editor, event, images, live);
      return true;
    }, COMMAND_PRIORITY_CRITICAL),
    editor.registerCommand(CUT_COMMAND, (event) => {
      if (!embedded(event) && $copy(editor, event, images, live)) $cut();
      return true;
    }, COMMAND_PRIORITY_CRITICAL),
    editor.registerNodeTransform(TextNode, (node) => {
      $cleanText(node);
      if (nameOf) $nameSlots(node, nameOf);
    }),
    editor.registerNodeTransform(SlotNode, $cleanText),
    editor.registerNodeTransform(RichLinkNode, $cleanLink),
    // Un bloc devenu titre : ses passages sont relus par les deux gardes ci-dessus.
    editor.registerNodeTransform(PageTextNode, (node) => {
      if (node.getShape().kind === 'text') return;
      for (const child of node.getChildren()) {
        if ($isTextNode(child)) $cleanText(child);
        else if (child instanceof RichLinkNode) $cleanLink(child);
      }
    }),
    editor.registerNodeTransform(RootNode, $keepPageBlocks),
    // Passage verrouillé retiré avec le reste (tout choisir puis supprimer) : il revient, le fichier Word doit le garder.
    editor.registerUpdateListener(({ editorState, tags }) => {
      // Avant le chargement, la page est vide : rien n'y manque encore.
      if (tags.has(LOAD_TAG)) loaded = true;
      if (locked.length === 0 || !loaded || tags.has(LOAD_TAG)) return;
      const present = editorState.read(() => new Set($pageNodes().map((n) => n.getOrigin().from)));
      const missing = locked.filter((i) => !present.has(i));
      if (missing.length === 0) return;
      editor.update(() => {
        for (const i of missing) {
          $restoreLocked($nodeOf({ block: blocks[i]!, from: i, like: null }));
        }
      }, { tag: HISTORY_MERGE_TAG });
      onLockedKept();
    }),
  );
}
