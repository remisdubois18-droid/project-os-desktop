/**
 * Éditeur d'un tableau blanc (chantier TABLEAU-BLANC, étape TB-5 ; UC-27 par le rangement des schémas, UC-16 par la note
 * reliée à une tâche). Ouvert par l'éditeur des schémas (`DiagramEditor.tsx`), qui lui passe **la lecture déjà faite**
 * (`openLatestValid`) et la lecture seule déjà décidée : aucune seconde lecture ici. Chargé à la demande ; le
 * canevas (`components/diagram/whiteboard-canvas.tsx`) l'est aussi.
 *
 * - Le modèle édité est celui du produit ; chaque geste passe par une opération pure (`whiteboard-ops.ts`) qui le revalide
 *   par le noyau. Annulation : 50 états, tracés partagés entre états (`pushUndo`).
 * - **Clavier** : le plan du tableau blanc (liste) porte la sélection ; Alt + N puis le choix (note, texte, rectangle, ellipse,
 *   losange) ajoute, F2 met le texte en saisie, Alt + L relie, Alt + flèches déplacent, Suppr supprime, Ctrl + Z annule,
 *   Ctrl + S enregistre. Dans une note, **Entrée fait un retour à la ligne** ; Ctrl + Entrée valide, Échap abandonne. Le
 *   **crayon n'a pas d'équivalent au clavier**, et l'écran le dit. Chaque changement est annoncé (zone `aria-live`, tenue par
 *   l'éditeur des schémas : sa phrase de refus d'un collage y paraît aussi).
 * - Le plan est toujours présent : textes des éléments dans l'ordre de lecture, flèches, nombre de tracés (noyau).
 * - Enregistrer fait une **nouvelle version** (`baseVersion` : la version ouverte). Lecture seule : projet non
 *   actif ou version ancienne ouverte (mêmes règles et mêmes phrases que l'éditeur des schémas, `open-latest-valid.ts`).
 * - Exports : ceux des schémas (`ExportActions`), sans `.vsdx` (TB-D15 : SVG, PNG et PDF seulement).
 * - Collage et dépôt d'un contenu mis en forme, d'une adresse ou de plusieurs fichiers : refusés par l'éditeur des schémas,
 *   qui enveloppe celui-ci (réemploi, CH-12).
 * - **Images (étape TB-7)** : un seul fichier collé (Ctrl + V) ou déposé passe ici ; ses octets sont jugés, décodés et
 *   ré-encodés par `whiteboard-image-input.ts` (PNG et JPEG bornés, métadonnées retirées), puis l'image est posée au centre
 *   de la vue ou au point de dépôt. Lecture seule : refus dit ici (`readOnly`, seul juge). Une image se choisit (souris,
 *   plan), se décrit (F2), se déplace (Alt + flèches, souris), change de taille (panneau), se supprime (Suppr) et s'annule
 *   (Ctrl + Z). Aucune adresse n'est jamais suivie : aucune image distante.
 */
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent } from 'react';
import type { ApiResult } from '../../../core/contracts/api';
import { DIAGRAM_COLORS, DIAGRAM_LIMITS, displayLabel, WHITEBOARD_LIMITS, WHITEBOARD_STROKE_WIDTHS, whiteboardNodeBox, whiteboardOutlineEntries, type DiagramColor, type WhiteboardModel, type WhiteboardNode, type WhiteboardShape, type WhiteboardStrokeWidth } from '../../../core/diagrams';
import { call, toApiError, type ApiError } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import type { WhiteboardView } from '../../components/diagram/whiteboard-canvas';
import type { WhiteboardTool } from '../../components/diagram/whiteboard-flow';
import { useDirtyGuard } from '../../components/leave-guard';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, FormField, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { ExportActions, SERVICE_FORMATS } from './ExportActions';
import { DIAGRAM_COLOR_LABELS, DIAGRAM_KIND_LABELS } from './kinds';
import { cleanLabel, MOVE_BIG_STEP, MOVE_STEP } from './model-ops';
import { olderOpenSentence, RESTART_LABEL } from './open-latest-valid';
import { linkableTasks, TASK_UNAVAILABLE, taskLabeler } from './task-labels';
import { IMAGE_ADDRESS, IMAGE_READ_ONLY, imageRefusal, isAddressTransfer, isWhiteboardImageTransfer, prepareWhiteboardImageFile, transferFile, type WhiteboardImageEngine, type WhiteboardTransfer } from './whiteboard-image-input';
import { addElement, addImage, addStroke, cleanNoteText, defaultColorLabel, describeImage, eraseStroke, linkElements, moveElement, moveImage, newWhiteboardId, placeElement, placeImage, pushUndo, removeElement, removeImage, renameElement, resizeElement, resizeImage, setArrowLabel, setElementColor, setNoteItem, unlinkElements, type WhiteboardOpResult } from './whiteboard-ops';
import './whiteboard.css';
import { projectWritable } from '../../../core/domain/project-writable';

const WhiteboardCanvas = lazy(() => import('../../components/diagram/whiteboard-canvas'));

type Reading = ApiResult<'documents.readDiagram'>;

/** Lecture d'un tableau blanc faite par l'éditeur des schémas, passée telle quelle. */
export interface WhiteboardOpened {
  read: Omit<Reading, 'content'> & { content: WhiteboardModel };
  /** Versions plus récentes écartées (non valides) : voir `openLatestValid`. */
  skipped: number[];
  newerFormat: number | null;
  /** Droit d'enregistrer une version, lu par l'éditeur des schémas. */
  mayWrite: boolean;
}

export interface WhiteboardEditorProps {
  ctx: ProjectContext;
  documentId: string;
  opened: WhiteboardOpened;
  onClose(): void;
  /** Phrase annoncée (zone `aria-live`), tenue par l'éditeur des schémas ; `announce` la change. */
  message: string;
  announce(message: string): void;
  /** Moteur d'image (TB-7) : celui de la fenêtre par défaut ; les essais sans navigateur en passent un faux. */
  imageEngine?: WhiteboardImageEngine;
}

/** Noms des couleurs : ceux de l'éditeur des schémas, écrits une seule fois (`kinds.ts`, TB-D19). */
const colorLabels = DIAGRAM_COLOR_LABELS;
/** Collage de plusieurs fichiers ou d'un fichier accompagné d'un contenu mis en forme (image copiée d'une page web). */
export const IMAGE_ONE_FILE = 'collez un seul fichier image PNG ou JPEG, sans contenu mis en forme ni adresse. Une image copiée depuis une page web porte son adresse : enregistrez-la d’abord, ou faites une capture d’écran.';
export const IMAGE_NO_FILE = 'le fichier n’a pas pu être lu.';

/** Exports proposés : ceux des schémas, sans `.vsdx` (TB-D15). */
const FORMATS = SERVICE_FORMATS.filter((f) => f.format !== 'vsdx');

/** Outils, dans l'ordre de la barre ; le type des outils (liste fermée de `whiteboard-flow.ts`) exige chaque libellé. */
const TOOL_LABELS: Readonly<Record<WhiteboardTool, string>> = { select: 'Sélection', rect: 'Rectangle', ellipse: 'Ellipse', diamond: 'Losange', note: 'Note', text: 'Texte', arrow: 'Flèche', pen: 'Crayon', eraser: 'Gomme' };
const TOOLS = Object.keys(TOOL_LABELS) as WhiteboardTool[];
const SHAPE_LABELS: Readonly<Record<WhiteboardShape, string>> = { note: 'Note', text: 'Texte', rect: 'Rectangle', ellipse: 'Ellipse', diamond: 'Losange' };
/** Choix offerts par Alt + N, dans cet ordre. */
const ADD_SHAPES = Object.keys(SHAPE_LABELS) as WhiteboardShape[];
const DEFAULT_TEXT: Readonly<Record<WhiteboardShape, string>> = { note: 'Nouvelle note', text: 'Texte', rect: '', ellipse: '', diamond: '' };
const WIDTH_LABELS: Readonly<Record<WhiteboardStrokeWidth, string>> = { thin: 'Fin', medium: 'Moyen', thick: 'Épais' };
export const PEN_NO_KEYBOARD = 'Le crayon n’a pas d’équivalent au clavier : un tracé se dessine à la souris, au stylet ou au doigt. Tout le reste (formes, notes, textes, flèches) se fait aussi au clavier, depuis le plan.';
const SHORTCUTS = 'Alt+N Alt+L F2 Delete Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown Control+Z Control+S';
/** Écart entre un élément ajouté au clavier et ceux déjà posés. */
const ADD_GAP = 24;

interface OlderOpen {
  opened: number;
  skipped: number[];
  latest: number;
  newerFormat: number | null;
  restarted: boolean;
}

/** Texte tel que l'écran le range : note sur plusieurs lignes (lignes vides des deux bouts retirées), sinon une ligne. */
const cleanFor = (node: Pick<WhiteboardNode, 'shape'>, text: string) => (node.shape === 'note' ? cleanNoteText(text) : cleanLabel(text));

/** Place d'un élément ajouté au clavier : sous tous les éléments, au bord gauche du dessin ; dans les bornes du modèle. */
function freeSpot(model: WhiteboardModel): { x: number; y: number } {
  if (model.nodes.length === 0) return { x: 0, y: 0 };
  let left = Infinity;
  let bottom = -Infinity;
  for (const n of model.nodes) {
    const b = whiteboardNodeBox(n);
    left = Math.min(left, b.x);
    bottom = Math.max(bottom, b.y + b.h);
  }
  return { x: left, y: Math.min(bottom + ADD_GAP, DIAGRAM_LIMITS.coord) };
}

export default function WhiteboardEditor({ ctx, documentId, opened, onClose, message, announce, imageEngine }: WhiteboardEditorProps) {
  const toast = useToast();
  const [model, setModel] = useState<WhiteboardModel>(opened.read.content);
  const [loaded, setLoaded] = useState({ title: opened.read.title, baseVersion: opened.read.latestVersion });
  const [older, setOlder] = useState<OlderOpen | null>(opened.skipped.length > 0 ? { opened: opened.read.version, skipped: opened.skipped, latest: opened.read.latestVersion, newerFormat: opened.newerFormat, restarted: false } : null);
  const [undo, setUndo] = useState<WhiteboardModel[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tool, setTool] = useState<WhiteboardTool>('select');
  const [inkColor, setInkColor] = useState<DiagramColor>('neutral');
  const [inkWidth, setInkWidth] = useState<WhiteboardStrokeWidth>('medium');
  // Phrase d'un geste refusé, montrée sous le canevas ; remise à `null` par le geste réussi suivant (R3 de la relecture de TB-4).
  const [notice, setNotice] = useState<string | null>(null);
  // Saisie en cours du texte de l'élément choisi, attachée à lui.
  const [textDraft, setTextDraft] = useState<{ id: string; text: string } | null>(null);
  const [arrowDraft, setArrowDraft] = useState<{ from: string; to: string; text: string } | null>(null);
  const [renameAsk, setRenameAsk] = useState(0);
  const [linkTarget, setLinkTarget] = useState('');
  const textInput = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const abandoned = useRef(false);
  const linkSelect = useRef<HTMLSelectElement>(null);
  const plan = useRef<HTMLUListElement>(null);
  const addGroup = useRef<HTMLDivElement>(null);
  // Images (TB-7) : taille en cours de saisie de l'image choisie ; vue du canevas ; modèle à jour pour la fin d'une lecture.
  const [sizeDraft, setSizeDraft] = useState<{ id: string; w: string; h: string } | null>(null);
  const view = useRef<WhiteboardView | null>(null);
  const latest = useRef<WhiteboardModel>(model);
  latest.current = model;
  const imageBusy = useRef(false);

  const mayEdit = opened.mayWrite && projectWritable(ctx.project, 'documents');
  const readOnly = !mayEdit || (older !== null && !older.restarted);
  const tasks = useMemo(() => linkableTasks(ctx.items, ctx.method.definition), [ctx.items, ctx.method.definition]);
  const taskLabelOf = useMemo(() => taskLabeler(tasks), [tasks]);
  const entries = useMemo(() => whiteboardOutlineEntries(model), [model]);
  const elementEntries = entries.filter((e) => e.nodeId !== undefined && e.depth === 0);
  const selected = selectedId ? (model.nodes.find((n) => n.id === selectedId) ?? null) : null;
  const draft = selected && textDraft?.id === selected.id ? textDraft.text : (selected?.label ?? '');
  const selectedImage = selectedId ? (model.images?.find((i) => i.id === selectedId) ?? null) : null;
  const imageDraft = selectedImage && textDraft?.id === selectedImage.id ? textDraft.text : (selectedImage?.label ?? '');

  useLayoutEffect(() => {
    if (renameAsk === 0) return;
    textInput.current?.focus();
    textInput.current?.select();
  }, [renameAsk]);
  useEffect(() => setLinkTarget(''), [selectedId]);

  // L'opération a été calculée sur `base` (par défaut le modèle de ce rendu) : c'est lui qui part dans la pile d'annulation.
  const apply = (op: WhiteboardOpResult, base: WhiteboardModel = model): boolean => {
    if (readOnly) return false;
    announce(op.message);
    if (!op.ok) {
      setNotice(op.message);
      return false;
    }
    setUndo((stack) => pushUndo(stack, base));
    setModel(op.model);
    setSelectedId(op.selected);
    setNotice(null);
    setDirty(true);
    setError(null);
    return true;
  };

  /** Fond dans le modèle le texte en cours de saisie et rend le modèle à jour ; `null` : texte refusé (raison annoncée). */
  const flushText = (): WhiteboardModel | null => {
    let current = model;
    if (selected && !readOnly && textDraft?.id === selected.id) {
      const text = textDraft.text;
      setTextDraft(null);
      if (cleanFor(selected, text) !== selected.label) {
        const op = renameElement(current, selected.id, text);
        if (!apply(op, current) || !op.ok) return null;
        current = op.model;
      }
    }
    if (selectedImage && !readOnly && textDraft?.id === selectedImage.id) {
      const text = textDraft.text;
      setTextDraft(null);
      if (cleanLabel(text) !== (selectedImage.label ?? '')) {
        const op = describeImage(current, selectedImage.id, text);
        if (!apply(op, current) || !op.ok) return null;
        current = op.model;
      }
    }
    if (arrowDraft && !readOnly) {
      const { from, to, text } = arrowDraft;
      setArrowDraft(null);
      const edge = current.edges.find((e) => e.from === from && e.to === to);
      if (edge && cleanLabel(text) !== (edge.label ?? '')) {
        const op = setArrowLabel(current, from, to, text);
        if (!apply(op, current) || !op.ok) return null;
        current = op.model;
      }
    }
    return current;
  };

  const save = async (): Promise<boolean> => {
    if (readOnly || busy) return false;
    const content = flushText();
    if (!content) return false;
    setBusy(true);
    setError(null);
    try {
      const detail = await call('documents.saveDiagramVersion', { documentId, baseVersion: loaded.baseVersion, content });
      const version = detail.versions[detail.versions.length - 1]!.version;
      setLoaded({ title: detail.item.title, baseVersion: version });
      setOlder(null);
      setDirty(false);
      announce(`Version ${version} du tableau blanc enregistrée.`);
      toast.success(`Version ${version} du tableau blanc enregistrée`);
      return true;
    } catch (e) {
      const apiError = toApiError(e);
      setError(apiError);
      announce(`Enregistrement refusé : ${apiError.message}`);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const draftPending =
    !readOnly &&
    ((selected !== null && textDraft?.id === selected.id && cleanFor(selected, textDraft.text) !== selected.label) ||
      (selectedImage !== null && textDraft?.id === selectedImage.id && cleanLabel(textDraft.text) !== (selectedImage.label ?? '')) ||
      arrowDraft !== null);
  useDirtyGuard(dirty || draftPending, readOnly ? undefined : save, 'save');

  const restart = () => {
    if (!older || older.newerFormat !== null || older.restarted || !mayEdit) return;
    setOlder({ ...older, restarted: true });
    setDirty(true);
    announce(`Vous repartez de la version ${older.opened} : Enregistrer fera la version ${older.latest + 1}.`);
  };

  const undoLast = () => {
    const previous = undo[undo.length - 1];
    if (!previous || readOnly) return;
    setUndo((stack) => stack.slice(0, -1));
    setModel(previous);
    setSelectedId((id) => (id && (previous.nodes.some((n) => n.id === id) || (previous.images ?? []).some((i) => i.id === id)) ? id : null));
    setSizeDraft(null);
    setDirty(true);
    setNotice(null);
    announce('Dernier changement annulé.');
  };

  /** Ajoute un élément (clavier : sous les autres ; canevas : au point cliqué), le choisit et met son texte en saisie. */
  const add = (shape: WhiteboardShape, at?: { x: number; y: number }) => {
    const base = flushText();
    if (!base) return;
    const spot = at ?? freeSpot(base);
    if (apply(addElement(base, newWhiteboardId(base), shape, spot.x, spot.y, DEFAULT_TEXT[shape]), base)) {
      setTool('select');
      setRenameAsk((n) => n + 1);
    }
  };

  const remove = () => {
    if (readOnly) return;
    if (selectedImage) apply(removeImage(model, selectedImage.id));
    else if (selected) apply(removeElement(model, selected.id));
    else return;
    plan.current?.focus();
  };

  /** Phrase d'un refus d'image : annoncée (zone `aria-live`) et montrée sous le canevas. */
  const sayImage = (sentence: string) => {
    announce(sentence);
    setNotice(sentence);
  };

  /**
   * Reçoit le fichier d'un collage ou d'un dépôt (TB-7). Le fichier est pris du transfert **avant** toute attente (il n'est
   * plus lisible après le geste) ; l'image est préparée (contrôle, ré-encodage, contrôle), puis posée par `addImage` sur le
   * modèle du moment, au point donné ou au centre de la vue.
   */
  const receiveImage = async (how: 'paste' | 'drop', data: WhiteboardTransfer, at: { x: number; y: number } | null) => {
    if (readOnly) {
      sayImage(imageRefusal(how, IMAGE_READ_ONLY));
      return;
    }
    const file = transferFile(data);
    if (!file) {
      sayImage(imageRefusal(how, IMAGE_NO_FILE));
      return;
    }
    if (imageBusy.current) return;
    imageBusy.current = true;
    try {
      const prepared = await prepareWhiteboardImageFile(file, imageEngine);
      if (!prepared.ok) {
        sayImage(imageRefusal(how, prepared.problem));
        return;
      }
      const base = latest.current;
      const spot = at ?? view.current?.center() ?? { x: 0, y: 0 };
      const op = addImage(base, newWhiteboardId(base, 'i'), prepared.image, spot.x, spot.y);
      if (!op.ok) sayImage(imageRefusal(how, op.message));
      else if (apply(op, base)) setTool('select');
    } finally {
      imageBusy.current = false;
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const data = e.clipboardData;
    if (isWhiteboardImageTransfer(data)) {
      e.preventDefault();
      void receiveImage('paste', data, null);
      return;
    }
    const types = Array.from(data.types);
    // Déjà refusé par l'éditeur des schémas : pour des fichiers, la phrase dit ce que le tableau blanc reçoit.
    if (e.defaultPrevented) {
      if (data.files.length > 0 || types.includes('Files')) sayImage(imageRefusal('paste', IMAGE_ONE_FILE));
      return;
    }
    const target = e.target as HTMLElement;
    const typing = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
    // Une adresse collée hors d'un champ de saisie n'apporte pas d'octets : elle n'est jamais suivie.
    if (!typing && isAddressTransfer(data)) {
      e.preventDefault();
      sayImage(imageRefusal('paste', IMAGE_ADDRESS));
    }
  };
  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!isWhiteboardImageTransfer(e.dataTransfer)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = readOnly ? 'none' : 'copy';
  };
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    if (!isWhiteboardImageTransfer(e.dataTransfer)) return;
    e.preventDefault();
    void receiveImage('drop', e.dataTransfer, view.current?.at(e.clientX, e.clientY) ?? null);
  };

  /** Valide la taille saisie de l'image choisie (panneau). */
  const commitSize = () => {
    if (!selectedImage || !sizeDraft || sizeDraft.id !== selectedImage.id) return;
    const w = Number(sizeDraft.w.replace(',', '.'));
    const h = Number(sizeDraft.h.replace(',', '.'));
    setSizeDraft(null);
    if (Math.round(w) === selectedImage.w && Math.round(h) === selectedImage.h) return;
    apply(resizeImage(model, selectedImage.id, w, h));
  };

  const close = async () => {
    if (dirty && !(await askConfirm({ title: 'Fermer sans enregistrer ?', message: 'Des changements du tableau blanc ne sont pas enregistrés. Fermer sans les enregistrer ?', confirmLabel: 'Fermer sans enregistrer', cancelLabel: 'Continuer' }))) return;
    onClose();
  };

  const focusAdd = () => addGroup.current?.querySelector<HTMLButtonElement>('button')?.focus();

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const typing = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 's') {
      e.preventDefault();
      void save();
      return;
    }
    if (readOnly) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z' && !typing) {
      e.preventDefault();
      undoLast();
      return;
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const step = e.shiftKey ? MOVE_BIG_STEP : MOVE_STEP;
      const delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      const move = delta[e.key];
      if (move && selectedId) {
        e.preventDefault();
        apply(selectedImage ? moveImage(model, selectedId, move[0], move[1]) : moveElement(model, selectedId, move[0], move[1]));
        return;
      }
      if (e.code === 'KeyN') {
        e.preventDefault();
        focusAdd();
        announce('Ajouter : choisissez note, texte, rectangle, ellipse ou losange (flèches gauche et droite, puis Entrée).');
        return;
      }
      if (e.code === 'KeyL' && selected) {
        e.preventDefault();
        linkSelect.current?.focus();
        return;
      }
    }
    if (typing) return;
    if (e.key === 'F2' && selectedId) {
      e.preventDefault();
      setRenameAsk((n) => n + 1);
    } else if (e.key === 'Delete' && selectedId) {
      e.preventDefault();
      remove();
    }
  };

  const onAddKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') {
      plan.current?.focus();
      return;
    }
    const buttons = Array.from(addGroup.current?.querySelectorAll<HTMLButtonElement>('button') ?? []);
    const at = buttons.indexOf(e.target as HTMLButtonElement);
    buttons[(at + (e.key === 'ArrowRight' ? 1 : buttons.length - 1)) % buttons.length]?.focus();
  };

  const onPlanKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey || elementEntries.length === 0) return;
    const at = elementEntries.findIndex((n) => n.nodeId === selectedId);
    const last = elementEntries.length - 1;
    const next = e.key === 'ArrowDown' ? Math.min(last, at + 1) : e.key === 'ArrowUp' ? Math.max(0, at - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last : -1;
    if (next < 0) return;
    e.preventDefault();
    const entry = elementEntries[next]!;
    setSelectedId(entry.nodeId!);
    announce(`${entry.text} : élément ${next + 1} sur ${elementEntries.length}.`);
  };

  const commitText = (backToPlan: boolean) => {
    flushText();
    if (backToPlan) plan.current?.focus();
  };
  const abandonText = () => {
    abandoned.current = true;
    setTextDraft(null);
    plan.current?.focus();
    abandoned.current = false;
  };

  const outgoing = selected ? model.edges.filter((e) => e.from === selected.id) : [];
  const linkable = selected ? model.nodes.filter((n) => n.id !== selected.id && !outgoing.some((e) => e.to === n.id)) : [];
  const nameOf = (id: string) => {
    const n = model.nodes.find((x) => x.id === id);
    return n ? `${SHAPE_LABELS[n.shape]} « ${displayLabel(n.label.split('\n')[0] ?? '')} »` : '';
  };
  const linesOf = (nodeId: string) => entries.filter((e) => e.nodeId === nodeId && e.depth > 0);
  const others = entries.filter((e) => e.nodeId === undefined);

  const textField =
    selected === null ? null : selected.shape === 'note' ? (
      <textarea
        id="whiteboard-element-text"
        ref={(el) => void (textInput.current = el)}
        value={draft}
        rows={Math.min(WHITEBOARD_LIMITS.noteLines, Math.max(3, draft.split('\n').length + 1))}
        maxLength={2 * WHITEBOARD_LIMITS.noteChars}
        readOnly={readOnly}
        aria-keyshortcuts="Control+Enter Escape"
        onChange={(e) => setTextDraft({ id: selected.id, text: e.target.value })}
        onBlur={() => {
          if (!abandoned.current) commitText(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            commitText(true);
          } else if (e.key === 'Escape') {
            e.stopPropagation();
            abandonText();
          }
        }}
      />
    ) : (
      <input
        id="whiteboard-element-text"
        ref={(el) => void (textInput.current = el)}
        value={draft}
        maxLength={DIAGRAM_LIMITS.labelChars}
        readOnly={readOnly}
        onChange={(e) => setTextDraft({ id: selected.id, text: e.target.value })}
        onBlur={() => {
          if (!abandoned.current) commitText(false);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commitText(true);
          } else if (e.key === 'Escape') {
            e.stopPropagation();
            abandonText();
          }
        }}
      />
    );

  return (
    <div className="diagrams-root" data-testid="whiteboard-editor" data-diagram-kind="whiteboard" data-dirty={dirty ? 'true' : 'false'} data-version={loaded.baseVersion} data-images={model.images?.length ?? 0} onKeyDown={onKeyDown} onPaste={onPaste} onDragOver={onDragOver} onDrop={onDrop}>
      <div className="diagrams-toolbar" role="toolbar" aria-label="Actions du tableau blanc">
        <h2 className="diagrams-toolbar-title">{loaded.title}</h2>
        <span className="muted small" data-testid="diagram-version">
          {DIAGRAM_KIND_LABELS.whiteboard} · version {older ? `${older.opened} (la dernière est la ${older.latest})` : loaded.baseVersion}
          {dirty ? ' · modifié, non enregistré' : ''}
          {readOnly ? ' · lecture seule' : ''}
        </span>
        <span className="diagrams-toolbar-spacer" />
        {!readOnly && (
          <>
            <Button variant="primary" onClick={() => void save()} disabled={!(dirty || draftPending) || busy} aria-keyshortcuts="Control+S" data-testid="diagram-save">
              Enregistrer
            </Button>
            <Button onClick={undoLast} disabled={undo.length === 0} aria-keyshortcuts="Control+Z" data-testid="diagram-undo">
              Annuler
            </Button>
          </>
        )}
        {older && older.newerFormat === null && !older.restarted && mayEdit && (
          <Button variant="primary" onClick={restart} data-testid="diagram-restart">
            {RESTART_LABEL}
          </Button>
        )}
        {!older && <ExportActions documentId={documentId} title={loaded.title} version={loaded.baseVersion} dirty={dirty} formats={FORMATS} />}
        <Button onClick={() => void close()} data-testid="diagram-close">
          Fermer
        </Button>
      </div>
      {!readOnly && (
        <div className="diagrams-toolbar whiteboard-tools">
          <div className="whiteboard-tools__group" role="group" aria-label="Ajouter au tableau blanc (Alt + N)" ref={addGroup} onKeyDown={onAddKeyDown} data-testid="whiteboard-add">
            <span className="small">Ajouter :</span>
            {ADD_SHAPES.map((shape) => (
              <Button key={shape} size="sm" onClick={() => add(shape)} data-testid={`whiteboard-add-${shape}`}>
                {SHAPE_LABELS[shape]}
              </Button>
            ))}
          </div>
          <div className="whiteboard-tools__group" role="group" aria-label="Outils de dessin">
            <span className="small">Outil :</span>
            {TOOLS.map((t) => (
              <Button key={t} size="sm" aria-pressed={tool === t} onClick={() => setTool(t)} data-testid={`whiteboard-tool-${t}`}>
                {TOOL_LABELS[t]}
              </Button>
            ))}
          </div>
          <div className="whiteboard-tools__group">
            <label className="small" htmlFor="whiteboard-ink-color">
              Couleur du crayon
            </label>
            <select id="whiteboard-ink-color" value={inkColor} onChange={(e) => setInkColor(e.target.value as DiagramColor)}>
              {DIAGRAM_COLORS.map((c) => (
                <option key={c} value={c}>
                  {colorLabels[c]}
                </option>
              ))}
            </select>
            <label className="small" htmlFor="whiteboard-ink-width">
              Épaisseur
            </label>
            <select id="whiteboard-ink-width" value={inkWidth} onChange={(e) => setInkWidth(e.target.value as WhiteboardStrokeWidth)}>
              {WHITEBOARD_STROKE_WIDTHS.map((w) => (
                <option key={w} value={w}>
                  {WIDTH_LABELS[w]}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
      {!readOnly && (
        <p className="muted small" role="note" data-testid="whiteboard-pen-note">
          {PEN_NO_KEYBOARD}
        </p>
      )}
      <ErrorBanner error={error} />
      {older && (
        <p className="small" role="note" data-testid="diagram-open-notice" data-newer-format={older.newerFormat ?? undefined}>
          {olderOpenSentence(older.opened, older.skipped, older.latest, older.newerFormat)}
        </p>
      )}
      <p className="diagrams-live small" role="status" aria-live="polite" data-testid="diagram-announce">
        {message}
      </p>
      <div className="diagrams-editor">
        <Suspense fallback={<Spinner label="Chargement du dessin…" />}>
          <WhiteboardCanvas
            data-testid="whiteboard-canvas-slot"
            model={model}
            selectedId={selectedId}
            readOnly={readOnly}
            tool={readOnly ? 'select' : tool}
            label={loaded.title}
            taskLabelOf={taskLabelOf}
            inkColor={inkColor}
            inkWidth={inkWidth}
            notice={notice}
            onSelect={setSelectedId}
            onPlace={(id, x, y) => apply(model.images?.some((i) => i.id === id) ? placeImage(model, id, x, y) : placeElement(model, id, x, y))}
            onResize={(id, box) => apply(resizeElement(model, id, box))}
            onLink={(from, to) => apply(linkElements(model, from, to))}
            onCreate={(shape, x, y) => add(shape, { x, y })}
            onStroke={(points) => apply(addStroke(model, newWhiteboardId(model, 's'), points, inkColor, inkWidth))}
            onErase={(strokeId) => apply(eraseStroke(model, strokeId))}
            view={view}
          />
        </Suspense>
        <div className="diagrams-side">
          <section className="diagrams-panel" aria-labelledby="whiteboard-plan-title">
            <h3 id="whiteboard-plan-title">Plan du tableau blanc</h3>
            {elementEntries.length === 0 ? (
              <p className="muted small" data-testid="diagram-plan">
                Le tableau blanc est vide. {readOnly ? '' : '« Ajouter » (Alt + N) pose une note, un texte ou une forme ; Ctrl + V colle une image PNG ou JPEG.'}
              </p>
            ) : (
              <ul className="diagrams-plan" role="listbox" tabIndex={0} ref={plan} aria-labelledby="whiteboard-plan-title" aria-activedescendant={selectedId ? `whiteboard-plan-${selectedId}` : undefined} aria-keyshortcuts={SHORTCUTS} onKeyDown={onPlanKeyDown} data-testid="diagram-plan">
                {elementEntries.map((entry) => {
                  const node = model.nodes.find((n) => n.id === entry.nodeId);
                  const task = node?.itemId !== undefined ? taskLabelOf(node.itemId) : null;
                  return (
                    <li key={entry.nodeId} id={`whiteboard-plan-${entry.nodeId}`} role="option" aria-selected={entry.nodeId === selectedId} onClick={() => setSelectedId(entry.nodeId!)} data-plan-node={entry.nodeId}>
                      {entry.text}
                      {linesOf(entry.nodeId!).map((l, k) => (
                        <span key={k} className="whiteboard-plan__line">
                          {l.text}
                        </span>
                      ))}
                      {task !== null ? <span className="muted small"> — tâche : {task}</span> : null}
                    </li>
                  );
                })}
              </ul>
            )}
            {others.length > 0 && (
              <ul className="diagrams-plan-links small" data-testid="diagram-plan-links">
                {others.map((l, k) => (
                  <li key={k} style={{ marginLeft: l.depth * 14 }}>
                    {l.text}
                  </li>
                ))}
              </ul>
            )}
            {!readOnly && (
              <details>
                <summary className="small">Raccourcis clavier</summary>
                <ul className="diagrams-shortcuts small">
                  <li>Flèches haut et bas, dans le plan : choisir un élément</li>
                  <li>Alt + N : ajouter (puis flèches gauche et droite, Entrée)</li>
                  <li>F2 : modifier le texte ; Entrée valide (dans une note : Ctrl + Entrée ; Entrée fait un retour à la ligne)</li>
                  <li>Alt + L : relier à un autre élément</li>
                  <li>Alt + flèches : déplacer (avec Maj : grand pas)</li>
                  <li>Suppr : supprimer</li>
                  <li>Ctrl + Z : annuler ; Ctrl + S : enregistrer</li>
                  <li>Ctrl + V : coller une image PNG ou JPEG (un seul fichier) ; F2 la décrit</li>
                  <li>Crayon : à la souris, au stylet ou au doigt seulement</li>
                </ul>
              </details>
            )}
          </section>
          {selectedImage && (
            <section className="diagrams-panel" aria-labelledby="whiteboard-image-title" data-testid="whiteboard-image-panel">
              <h3 id="whiteboard-image-title">Image choisie</h3>
              <p className="muted small" data-testid="whiteboard-image-facts">
                {selectedImage.mime === 'image/png' ? 'PNG' : 'JPEG'}, {selectedImage.width} × {selectedImage.height} points. Les métadonnées du fichier d’origine (auteur, position, date) ont été retirées.
              </p>
              <FormField label="Description" htmlFor="whiteboard-image-label" hint="Lue par le lecteur d’écran et écrite dans le plan. Entrée valide ; Échap abandonne.">
                <input
                  id="whiteboard-image-label"
                  ref={(el) => void (textInput.current = el)}
                  value={imageDraft}
                  maxLength={DIAGRAM_LIMITS.labelChars}
                  readOnly={readOnly}
                  onChange={(e) => setTextDraft({ id: selectedImage.id, text: e.target.value })}
                  onBlur={() => {
                    if (!abandoned.current) commitText(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitText(true);
                    } else if (e.key === 'Escape') {
                      e.stopPropagation();
                      abandonText();
                    }
                  }}
                />
              </FormField>
              <div className="diagrams-row-inline">
                {(['w', 'h'] as const).map((side) => (
                  <FormField key={side} label={side === 'w' ? 'Largeur' : 'Hauteur'} htmlFor={`whiteboard-image-${side}`}>
                    <input
                      id={`whiteboard-image-${side}`}
                      type="number"
                      min={DIAGRAM_LIMITS.minSize}
                      max={DIAGRAM_LIMITS.maxSize}
                      step={1}
                      value={sizeDraft?.id === selectedImage.id ? sizeDraft[side] : String(selectedImage[side])}
                      readOnly={readOnly}
                      onChange={(e) => setSizeDraft({ id: selectedImage.id, w: String(selectedImage.w), h: String(selectedImage.h), ...(sizeDraft?.id === selectedImage.id ? sizeDraft : {}), [side]: e.target.value })}
                      onBlur={commitSize}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitSize();
                        } else if (e.key === 'Escape') {
                          e.stopPropagation();
                          setSizeDraft(null);
                        }
                      }}
                    />
                  </FormField>
                ))}
              </div>
              {!readOnly && (
                <div className="diagrams-row-inline">
                  <Button size="sm" variant="danger" onClick={remove} aria-keyshortcuts="Delete" data-testid="whiteboard-image-remove">
                    Supprimer l’image
                  </Button>
                </div>
              )}
            </section>
          )}
          {selected && (
            <section className="diagrams-panel" aria-labelledby="whiteboard-element-title" data-testid="whiteboard-element-panel">
              <h3 id="whiteboard-element-title">Élément choisi : {SHAPE_LABELS[selected.shape].toLowerCase()}</h3>
              <FormField label="Texte" htmlFor="whiteboard-element-text" hint={selected.shape === 'note' ? 'Entrée fait un retour à la ligne ; Ctrl + Entrée valide ; Échap abandonne.' : undefined}>
                {textField}
              </FormField>
              <FormField label="Couleur" htmlFor="whiteboard-element-color">
                <select id="whiteboard-element-color" value={selected.color ?? ''} disabled={readOnly} onChange={(e) => apply(setElementColor(model, selected.id, e.target.value === '' ? null : (e.target.value as DiagramColor)))}>
                  <option value="">Par défaut ({defaultColorLabel(selected.shape, colorLabels).toLowerCase()})</option>
                  {DIAGRAM_COLORS.map((c) => (
                    <option key={c} value={c}>
                      {colorLabels[c]}
                    </option>
                  ))}
                </select>
              </FormField>
              {selected.shape === 'note' && (
                <FormField label="Tâche reliée" htmlFor="whiteboard-element-task" hint="La note désigne une tâche du projet ; son titre suit la tâche. Seul un lien est rangé dans le tableau blanc.">
                  <select id="whiteboard-element-task" value={selected.itemId ?? ''} disabled={readOnly} onChange={(e) => apply(setNoteItem(model, selected.id, e.target.value === '' ? null : e.target.value))}>
                    <option value="">Aucune (note libre)</option>
                    {selected.itemId !== undefined && !tasks.some((t) => t.id === selected.itemId) && <option value={selected.itemId}>{TASK_UNAVAILABLE}</option>}
                    {tasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </FormField>
              )}
              <h3>Flèches qui partent de cet élément</h3>
              {outgoing.length === 0 ? (
                <p className="muted small">Aucune flèche.</p>
              ) : (
                <ul className="diagrams-links">
                  {outgoing.map((e) => (
                    <li key={e.to} data-link-to={e.to}>
                      <span className="small">vers {nameOf(e.to)}</span>
                      <span className="diagrams-row-inline">
                        <input
                          aria-label={`Libellé de la flèche vers ${nameOf(e.to)}`}
                          value={arrowDraft?.from === e.from && arrowDraft.to === e.to ? arrowDraft.text : (e.label ?? '')}
                          maxLength={DIAGRAM_LIMITS.labelChars}
                          readOnly={readOnly}
                          placeholder="Libellé (facultatif)"
                          onChange={(ev) => setArrowDraft({ from: e.from, to: e.to, text: ev.target.value })}
                          onBlur={() => void flushText()}
                          onKeyDown={(ev) => {
                            if (ev.key === 'Enter') {
                              ev.preventDefault();
                              flushText();
                            } else if (ev.key === 'Escape') {
                              ev.stopPropagation();
                              setArrowDraft(null);
                            }
                          }}
                        />
                        {!readOnly && (
                          <Button size="sm" onClick={() => apply(unlinkElements(model, e.from, e.to))} aria-label={`Retirer la flèche vers ${nameOf(e.to)}`}>
                            Retirer
                          </Button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {!readOnly && (
                <>
                  <FormField label="Relier à" htmlFor="whiteboard-element-link">
                    <select id="whiteboard-element-link" ref={linkSelect} value={linkTarget} aria-keyshortcuts="Alt+L" onChange={(e) => setLinkTarget(e.target.value)}>
                      <option value="">Choisir un élément…</option>
                      {linkable.map((n) => (
                        <option key={n.id} value={n.id}>
                          {nameOf(n.id)}
                        </option>
                      ))}
                    </select>
                  </FormField>
                  <div className="diagrams-row-inline">
                    <Button
                      size="sm"
                      disabled={linkTarget === ''}
                      onClick={() => {
                        if (apply(linkElements(model, selected.id, linkTarget))) setLinkTarget('');
                      }}
                      data-testid="whiteboard-link"
                    >
                      Relier
                    </Button>
                    <Button size="sm" variant="danger" onClick={remove} aria-keyshortcuts="Delete" data-testid="whiteboard-remove">
                      Supprimer l’élément
                    </Button>
                  </div>
                </>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
