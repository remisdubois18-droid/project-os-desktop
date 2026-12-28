/**
 * Éditeur d'un tableau blanc (chantier TABLEAU-BLANC, étape TB-5 ; UC-27 par le rangement des schémas, UC-16 par la note
 * reliée à une tâche). Ouvert par l'éditeur des schémas (`DiagramEditor.tsx`), qui lui passe **la lecture déjà faite**
 * (`openLatestValid`) et la lecture seule déjà décidée : aucune seconde lecture ici. Chargé à la demande ; le
 * canevas (`components/diagram/whiteboard-canvas.tsx`) l'est aussi.
 *
 * - Le modèle édité est celui du produit ; chaque geste passe par une opération pure (`whiteboard-ops.ts`) qui le revalide
 *   par le noyau. Annulation : 50 états, tracés partagés entre états (`pushUndo`).
 * - **Clavier** : le plan du tableau blanc (liste) porte la sélection ; Alt + N puis le choix (note, texte, rectangle, ellipse,
 *   losange, section) puis Entrée ajoute tout de suite (à la souris, le même bouton prend l'outil), F2 met le texte en saisie, Alt + L relie, Alt + flèches déplacent, Suppr supprime, Ctrl + Z annule,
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
import { DIAGRAM_COLORS, DIAGRAM_LIMITS, displayLabel, WHITEBOARD_LIMITS, WHITEBOARD_STROKE_WIDTHS, whiteboardNodeBox, whiteboardOutlineEntries, whiteboardWithGroups, type DiagramColor, type WhiteboardModel, type WhiteboardNode, type WhiteboardShape, type WhiteboardStrokeWidth } from '../../../core/diagrams';
import { toApiError, type ApiError } from '../../api/client';
import { askConfirm } from '../../components/confirm-dialog';
import type { WhiteboardView } from '../../components/diagram/whiteboard-canvas';
import type { WhiteboardTool } from '../../components/diagram/whiteboard-flow';
import { DraftNotKept, useDraftCopy, WaitingDrafts, type DraftCopy } from '../../components/draft-copy';
import { useDirtyGuard } from '../../components/leave-guard';
import { useToast } from '../../components/toast';
import { Button, ErrorBanner, FormField, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { ExportActions, SERVICE_FORMATS } from './ExportActions';
import { DIAGRAM_COLOR_LABELS, DIAGRAM_KIND_LABELS } from './kinds';
import { cleanLabel, MOVE_BIG_STEP, MOVE_STEP } from './model-ops';
import { placeOf } from './diagram-place';
import { isInDialog } from './in-dialog';
import { KeepAsTemplate } from './KeepAsTemplate';
import { olderOpenSentence, RESTART_LABEL } from './open-latest-valid';
import { linkableTasks, TASK_UNAVAILABLE, taskLabeler } from './task-labels';
import { IMAGE_ADDRESS, IMAGE_READ_ONLY, imageRefusal, isAddressTransfer, isWhiteboardImageTransfer, prepareWhiteboardImageFile, transferFile, type WhiteboardImageEngine, type WhiteboardTransfer } from './whiteboard-image-input';
import { addElement, addImage, addStroke, cleanNoteText, defaultColorLabel, describeImage, eraseStroke, linkElements, moveElement, moveImage, newWhiteboardId, placeElement, placeImage, pushUndo, removeElement, removeImage, renameElement, resizeElement, resizeImage, setArrowLabel, setElementColor, setNoteItem, unlinkElements, type WhiteboardOpResult } from './whiteboard-ops';
import { addNotes, addSection, clearVotes, duplicateMany, editSection, moveMany, removeMany, resizeSection, voteNote } from './whiteboard-arrange-ops';
import { ArrangeActions, NotesDialog, TasksFromNotes, Timer, VotesPanel } from './WhiteboardExtras';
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
  /** Absent : un modèle du Studio (D-687). */
  ctx: ProjectContext | null;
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
const TOOL_LABELS: Readonly<Record<WhiteboardTool, string>> = { select: 'Sélection', rect: 'Rectangle', ellipse: 'Ellipse', diamond: 'Losange', note: 'Note', text: 'Texte', section: 'Section', arrow: 'Flèche', pen: 'Crayon', eraser: 'Gomme', vote: 'Vote' };
/** Outils qui n'ajoutent pas d'élément : après ceux que Alt + N parcourt. */
const DRAWING_TOOLS: readonly WhiteboardTool[] = ['arrow', 'pen', 'eraser', 'vote'];
const SHAPE_LABELS: Readonly<Record<WhiteboardShape, string>> = { note: 'Note', text: 'Texte', rect: 'Rectangle', ellipse: 'Ellipse', diamond: 'Losange' };
/** Choix offerts par Alt + N, dans cet ordre. */
const ADD_SHAPES = Object.keys(SHAPE_LABELS) as WhiteboardShape[];
const DEFAULT_TEXT: Readonly<Record<WhiteboardShape, string>> = { note: 'Nouvelle note', text: 'Texte', rect: '', ellipse: '', diamond: '' };
const WIDTH_LABELS: Readonly<Record<WhiteboardStrokeWidth, string>> = { thin: 'Fin', medium: 'Moyen', thick: 'Épais' };
export const PEN_NO_KEYBOARD = 'Le crayon n’a pas d’équivalent au clavier : un tracé se dessine à la souris, au stylet ou au doigt. Tout le reste (formes, notes, textes, flèches) se fait aussi au clavier, depuis le plan.';
const SHORTCUTS = 'Alt+N Alt+L F2 Delete Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown Control+Z Control+S Control+Y Control+D Control+A Control+Space';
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
  if (model.nodes.length === 0 && !model.sections) return { x: 0, y: 0 };
  let left = Infinity;
  let bottom = -Infinity;
  for (const n of model.nodes) {
    const b = whiteboardNodeBox(n);
    left = Math.min(left, b.x);
    bottom = Math.max(bottom, b.y + b.h);
  }
  for (const s of model.sections ?? []) {
    left = Math.min(left, s.x);
    bottom = Math.max(bottom, s.y + s.h);
  }
  return { x: left, y: Math.min(bottom + ADD_GAP, DIAGRAM_LIMITS.coord) };
}

export default function WhiteboardEditor({ ctx, documentId, opened, onClose, message, announce, imageEngine }: WhiteboardEditorProps) {
  const place = placeOf(ctx);
  const toast = useToast();
  const [model, setModel] = useState<WhiteboardModel>(opened.read.content);
  const [loaded, setLoaded] = useState({ title: opened.read.title, baseVersion: opened.read.latestVersion, baseVersionId: opened.read.latestVersionId });
  const [older, setOlder] = useState<OlderOpen | null>(opened.skipped.length > 0 ? { opened: opened.read.version, skipped: opened.skipped, latest: opened.read.latestVersion, newerFormat: opened.newerFormat, restarted: false } : null);
  const [undo, setUndo] = useState<WhiteboardModel[]>([]);
  /** Modifié depuis le dernier enregistrement (ou l'ouverture) ; un texte en cours de saisie est à part (`draftPending`). */
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  /** Ce qui est choisi (D-592 : un élément ou plusieurs). Les panneaux d'un élément ne s'ouvrent que pour un choix d'un seul. */
  const [selection, setSelection] = useState<readonly string[]>([]);
  const selectedId = selection.length === 1 ? selection[0]! : null;
  const setSelectedId = (id: string | null) => setSelection(id === null ? [] : [id]);
  /** Changements annulés, à rétablir (Ctrl + Y) ; vidés par le geste suivant. */
  const [redo, setRedo] = useState<WhiteboardModel[]>([]);
  /** Ligne du plan atteinte par Ctrl + flèches sans être choisie. */
  const [planAt, setPlanAt] = useState<string | null>(null);
  const [manyNotes, setManyNotes] = useState(false);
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
  // Images (TB-7) : taille en cours de saisie de l'image choisie ; vue du canevas.
  const [sizeDraft, setSizeDraft] = useState<{ id: string; w: string; h: string } | null>(null);
  const view = useRef<WhiteboardView | null>(null);
  // Modèle à jour, sans attendre le rendu : lu à la fin d'une lecture d'image ou d'un enregistrement.
  const latest = useRef<WhiteboardModel>(model);
  latest.current = model;
  const imageBusy = useRef(false);

  const mayEdit = opened.mayWrite && (!ctx || projectWritable(ctx.project, 'documents'));
  const readOnly = !mayEdit || (older !== null && !older.restarted);
  const items = ctx?.items;
  const definition = ctx?.method.definition;
  const tasks = useMemo(() => (items && definition ? linkableTasks(items, definition) : []), [items, definition]);
  const taskLabelOf = useMemo(() => taskLabeler(tasks), [tasks]);
  const entries = useMemo(() => whiteboardOutlineEntries(model), [model]);
  const elementEntries = entries.filter((e) => e.nodeId !== undefined && e.depth === 0);
  const selected = selectedId ? (model.nodes.find((n) => n.id === selectedId) ?? null) : null;
  const draft = selected && textDraft?.id === selected.id ? textDraft.text : (selected?.label ?? '');
  const selectedImage = selectedId ? (model.images?.find((i) => i.id === selectedId) ?? null) : null;
  const selectedSection = selectedId ? (model.sections?.find((s) => s.id === selectedId) ?? null) : null;
  const sectionDraft = selectedSection && textDraft?.id === selectedSection.id ? textDraft.text : (selectedSection?.label ?? '');
  const imageDraft = selectedImage && textDraft?.id === selectedImage.id ? textDraft.text : (selectedImage?.label ?? '');

  useLayoutEffect(() => {
    if (renameAsk === 0) return;
    textInput.current?.focus();
    textInput.current?.select();
  }, [renameAsk]);
  useEffect(() => setLinkTarget(''), [selectedId]);

  // L'opération a été calculée sur `base` (par défaut le modèle de ce rendu) : c'est lui qui part dans la pile d'annulation.
  // `null` : suite d'un geste déjà rangé dans la pile.
  const apply = (op: WhiteboardOpResult, base: WhiteboardModel | null = model): boolean => {
    if (readOnly) return false;
    announce(op.message);
    if (!op.ok) {
      setNotice(op.message);
      return false;
    }
    if (base) setUndo((stack) => pushUndo(stack, base));
    setRedo([]);
    latest.current = op.model;
    setModel(op.model);
    setSelection(op.selection ?? (op.selected === null ? [] : [op.selected]));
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
    if (selectedSection && !readOnly && textDraft?.id === selectedSection.id) {
      const text = textDraft.text;
      setTextDraft(null);
      if (cleanLabel(text) !== selectedSection.label) {
        const op = editSection(current, selectedSection.id, { label: text });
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

  /** Vrai si tout est enregistré : un geste fait pendant l'enregistrement reste à enregistrer (garde de sortie, verrouillage). */
  const save = async (): Promise<boolean> => {
    if (readOnly || busy) return false;
    const content = flushText();
    if (!content) return false;
    setBusy(true);
    setError(null);
    try {
      const done = await place.save(documentId, { baseVersion: loaded.baseVersion, baseVersionId: loaded.baseVersionId }, content);
      setLoaded({ title: done.title, baseVersion: done.version, baseVersionId: done.versionId });
      setOlder(null);
      const changed = latest.current !== content;
      setDirty(changed);
      const said = place.saved(done.version, content);
      announce(`${said}.`);
      toast.success(said);
      return !changed;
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
      (selectedSection !== null && textDraft?.id === selectedSection.id && cleanLabel(textDraft.text) !== selectedSection.label) ||
      arrowDraft !== null);
  /** Fermeture déjà acceptée : changer d'écran ne repose pas la question. */
  const isLeft = useRef(false);
  useDirtyGuard(() => !isLeft.current && (dirty || draftPending), readOnly ? undefined : save, 'save');
  const copy = useDraftCopy({ kind: place.draftKind, subjectId: documentId, baseVersion: loaded.baseVersion, dirty: dirty && !readOnly, stamp: model, read: () => JSON.stringify(latest.current) });
  /** Reprend un brouillon gardé avant un arrêt ; « Annuler » rend la version ouverte. */
  const resume = async (kept: DraftCopy) => {
    if (!(await place.confirmDraft(kept, loaded.baseVersion))) return;
    const next = JSON.parse(kept.content) as WhiteboardModel;
    if (next.kind !== 'whiteboard') throw new Error('Ce brouillon n’est pas un tableau blanc.');
    if (!apply({ ok: true, model: next, selected: null, message: 'Brouillon repris : il n’est pas encore enregistré.' })) return;
    copy.adopt(kept.id);
  };

  const restart = () => {
    if (!older || older.newerFormat !== null || older.restarted || !mayEdit) return;
    setOlder({ ...older, restarted: true });
    setDirty(true);
    announce(`Vous repartez de la version ${older.opened} : Enregistrer fera la version ${older.latest + 1}.`);
  };

  /** Rend un état gardé (annuler, rétablir) ; ce qui est choisi et n'y existe plus sort du choix. */
  const restore = (to: WhiteboardModel) => {
    const known = new Set([...to.nodes, ...(to.images ?? []), ...(to.sections ?? [])].map((x) => x.id));
    latest.current = to;
    setModel(to);
    setSelection((ids) => ids.filter((id) => known.has(id)));
    setTextDraft(null);
  };
  const redoLast = () => {
    const next = redo[redo.length - 1];
    if (!next || readOnly) return;
    setRedo((stack) => stack.slice(0, -1));
    setUndo((stack) => pushUndo(stack, model));
    restore(next);
    setDirty(true);
    setNotice(null);
    announce('Changement rétabli.');
  };
  const undoLast = () => {
    const previous = undo[undo.length - 1];
    if (!previous || readOnly) return;
    setUndo((stack) => stack.slice(0, -1));
    setRedo((stack) => pushUndo(stack, model));
    restore(previous);
    setSizeDraft(null);
    setDirty(true);
    setNotice(null);
    announce('Dernier changement annulé.');
  };

  /** Gomme : tout ce qu'un même geste retire s'annule en une fois. */
  const erase = (ids: string[], more: boolean) => {
    // Un texte en cours de saisie entre d'abord dans le tableau : effacer vide le choix et ferme son champ.
    const base = more ? latest.current : flushText();
    if (!base) return;
    const op = eraseStroke(base, ids);
    // Tracé déjà retiré, encore à l'écran le temps d'un rendu : rien à dire.
    if (op.ok) apply(op, more ? null : base);
  };

  /** Ajoute un élément (clavier : sous les autres ; canevas : au point cliqué), le choisit et met son texte en saisie. */
  const add = (shape: WhiteboardShape | 'section', at?: { x: number; y: number }) => {
    const base = flushText();
    if (!base) return;
    const spot = at ?? freeSpot(base);
    if (apply(shape === 'section' ? addSection(base, spot.x, spot.y) : addElement(base, newWhiteboardId(base), shape, spot.x, spot.y, DEFAULT_TEXT[shape]), base)) {
      setTool('select');
      setRenameAsk((n) => n + 1);
    }
  };

  /** Clic dans le dessin : un membre d'un groupe choisit le groupe, puis lui seul au clic suivant ; Ctrl ajoute ou retire. */
  const choose = (id: string | null, more = false) => {
    if (id === null) {
      if (!more) setSelection([]);
      return;
    }
    const together = whiteboardWithGroups(model, [id]);
    if (more) setSelection((ids) => (ids.includes(id) ? ids.filter((x) => !together.includes(x)) : [...ids, ...together.filter((x) => !ids.includes(x))]));
    else setSelection((ids) => (together.length > 1 && !(ids.length === together.length && ids.includes(id)) ? together : [id]));
  };

  const addMany = (text: string): string | null => {
    const base = flushText();
    if (!base) return 'Le texte en cours de saisie est refusé.';
    const spot = freeSpot(base);
    const op = addNotes(base, text, spot.x, spot.y);
    apply(op, base);
    return op.ok ? null : op.message;
  };

  const remove = () => {
    if (readOnly) return;
    if (selectedImage) apply(removeImage(model, selectedImage.id));
    else if (selected) apply(removeElement(model, selected.id));
    else if (selection.length > 0) apply(removeMany(model, selection));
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
      if (!isInDialog(e.target)) void receiveImage('paste', data, null);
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
    isLeft.current = true;
    copy.drop();
    onClose();
  };

  const focusAdd = () => addGroup.current?.querySelector<HTMLButtonElement>('button')?.focus();

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (isInDialog(e.target)) return;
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
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !typing) {
      const key = e.key.toLowerCase();
      const act = key === 'y' ? redoLast : key === 'd' && selection.length > 0 ? () => apply(duplicateMany(model, selection)) : key === 'a' ? () => { setSelection(elementEntries.map((x) => x.nodeId!)); announce(`Tout est choisi : ${elementEntries.length}.`); } : null;
      if (act) {
        e.preventDefault();
        act();
        return;
      }
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey) {
      const step = e.shiftKey ? MOVE_BIG_STEP : MOVE_STEP;
      const delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      const move = delta[e.key];
      if (move && selection.length > 0) {
        e.preventDefault();
        const alone = selected ?? selectedImage;
        if (!selectedId || !alone || alone.group !== undefined) apply(moveMany(model, selection, move[0], move[1]));
        else apply(selectedImage ? moveImage(model, selectedId, move[0], move[1]) : moveElement(model, selectedId, move[0], move[1]));
        return;
      }
      if (e.code === 'KeyN') {
        e.preventDefault();
        focusAdd();
        announce('Ajouter : choisissez note, texte, rectangle, ellipse, losange, section ou plusieurs notes (flèches gauche et droite, puis Entrée).');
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
    } else if (e.key === 'Delete' && selection.length > 0) {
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
    if (e.altKey || e.metaKey || elementEntries.length === 0) return;
    if (e.ctrlKey && e.key === ' ') {
      const id = planAt ?? selection[selection.length - 1];
      e.preventDefault();
      if (id) setSelection(selection.includes(id) ? selection.filter((x) => x !== id) : [...selection, id]);
      return;
    }
    const at = elementEntries.findIndex((n) => n.nodeId === (planAt ?? selection[selection.length - 1]));
    const last = elementEntries.length - 1;
    const next = e.key === 'ArrowDown' ? Math.min(last, at + 1) : e.key === 'ArrowUp' ? Math.max(0, at - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last : -1;
    if (next < 0) return;
    e.preventDefault();
    const entry = elementEntries[next]!;
    // Maj + flèche étend le choix, ou le réduit en revenant sur ses pas ; Ctrl + flèche passe sans choisir (Ctrl + Espace choisit).
    const here = elementEntries[at]?.nodeId;
    if (e.ctrlKey) setPlanAt(entry.nodeId!);
    else {
      setPlanAt(null);
      if (!e.shiftKey) setSelectedId(entry.nodeId!);
      else if (here && selection.includes(entry.nodeId!)) setSelection([...selection.filter((id) => id !== here && id !== entry.nodeId), entry.nodeId!]);
      else setSelection([...selection, entry.nodeId!]);
    }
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

  const tasksFrom = readOnly || !ctx ? null : (
    <TasksFromNotes
      ctx={ctx}
      model={model}
      ids={selection}
      dirty={dirty || draftPending}
      saving={busy}
      documentId={documentId}
      baseVersion={loaded.baseVersion}
      baseVersionId={loaded.baseVersionId}
      current={flushText}
      saved={(r) => {
        // Seuls les liens sont repris : un changement fait pendant l'enregistrement reste, et reste à enregistrer.
        const now = latest.current;
        const changed = now !== r.base;
        const links = new Map(r.model.nodes.flatMap((n) => (n.itemId ? [[n.id, n.itemId] as const] : [])));
        setModel(changed ? { ...now, nodes: now.nodes.map((n) => (n.shape === 'note' && !n.itemId && links.has(n.id) ? { ...n, itemId: links.get(n.id)! } : n)) } : r.model);
        setLoaded((l) => ({ ...l, baseVersion: r.version, baseVersionId: r.versionId }));
        // Annuler rendrait les notes sans leurs liens, alors que les tâches existent.
        setUndo([]);
        setRedo([]);
        setOlder(null);
        setDirty(changed);
      }}
      onBusy={setBusy}
      announce={(m) => { announce(m); setNotice(m); }}
    />
  );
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

  const toolButton = (t: WhiteboardTool) => (
    <Button key={t} size="sm" variant="ghost" aria-pressed={tool === t} onClick={() => setTool(t)} data-testid={`whiteboard-tool-${t}`}>
      {TOOL_LABELS[t]}
    </Button>
  );

  return (
    <div className="diagrams-root" data-testid="whiteboard-editor" data-diagram-kind="whiteboard" data-dirty={dirty ? 'true' : 'false'} data-version={loaded.baseVersion} data-images={model.images?.length ?? 0} onKeyDown={onKeyDown} onPaste={onPaste} onDragOver={onDragOver} onDrop={onDrop}>
      <div className="diagrams-toolbar" role="toolbar" aria-label="Actions du tableau blanc">
        <div className="diagrams-toolbar-name">
          <h2 className="diagrams-toolbar-title">{loaded.title}</h2>
          <span className="muted small" data-testid="diagram-version">
            {DIAGRAM_KIND_LABELS.whiteboard} · {place.isTemplate ? 'modèle' : <>version {older ? `${older.opened} (la dernière est la ${older.latest})` : loaded.baseVersion}</>}
            {dirty ? ' · modifié, non enregistré' : ''}
            {readOnly ? ' · lecture seule' : ''}
          </span>
        </div>
        {!readOnly && (
          <>
            <Button variant="primary" onClick={() => void save()} disabled={!(dirty || draftPending) || busy} aria-keyshortcuts="Control+S" data-testid="diagram-save">
              Enregistrer
            </Button>
            <Button onClick={undoLast} disabled={undo.length === 0} aria-keyshortcuts="Control+Z" data-testid="diagram-undo">
              Annuler
            </Button>
            <Button onClick={redoLast} disabled={redo.length === 0} aria-keyshortcuts="Control+Y" data-testid="whiteboard-redo">
              Rétablir
            </Button>
          </>
        )}
        {older && older.newerFormat === null && !older.restarted && mayEdit && (
          <Button variant="primary" onClick={restart} data-testid="diagram-restart">
            {RESTART_LABEL}
          </Button>
        )}
        {ctx && !older && <ExportActions documentId={documentId} title={loaded.title} version={loaded.baseVersion} versionId={loaded.baseVersionId} dirty={dirty} formats={FORMATS} />}
        <KeepAsTemplate title={loaded.title} isCopy={place.isTemplate} current={flushText} />
        <Button onClick={() => void close()} data-testid="diagram-close">
          Fermer
        </Button>
      </div>
      {!readOnly && !dirty && <WaitingDrafts kind={place.draftKind} subjectId={documentId} latestVersion={place.isTemplate ? undefined : loaded.baseVersion} onResume={resume} />}
      <DraftNotKept copy={copy} />
      {!readOnly && (
        <div className="diagrams-tools">
          {toolButton('select')}
          {/* Un seul bouton par élément : la souris prend l'outil et dessine ; Entrée ou Espace pose l'élément tout de suite. */}
          <div className="diagrams-tools__group" role="group" aria-label="Ajouter au tableau blanc (Alt + N)" ref={addGroup} onKeyDown={onAddKeyDown} data-testid="whiteboard-add">
            {[...ADD_SHAPES, 'section' as const].map((shape) => (
              <Button
                key={shape}
                size="sm"
                variant="ghost"
                aria-pressed={tool === shape}
                title="À la souris : cliquez, puis placez l’élément dans le dessin. Au clavier : Entrée le pose tout de suite."
                onClick={(e) => (e.detail === 0 ? add(shape) : setTool(shape))}
                data-testid={`whiteboard-tool-${shape}`}
              >
                {TOOL_LABELS[shape]}
              </Button>
            ))}
            <Button size="sm" variant="ghost" onClick={() => setManyNotes(true)} data-testid="whiteboard-add-many">
              Plusieurs notes…
            </Button>
          </div>
          <div className="diagrams-tools__group" role="group" aria-label="Outils de dessin">
            {DRAWING_TOOLS.map(toolButton)}
          </div>
          <Timer announce={announce} onEnd={() => { announce('Le temps est écoulé.'); toast.info('Le temps est écoulé.'); }} />
        </div>
      )}
      {/* Réglages du crayon et sa note : seulement quand il est pris, pour laisser la place au dessin. */}
      {!readOnly && tool === 'pen' && (
        <div className="whiteboard-pen">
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
          <p className="muted small" role="note" data-testid="whiteboard-pen-note">
            {PEN_NO_KEYBOARD}
          </p>
        </div>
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
            selectedIds={selection}
            readOnly={readOnly}
            tool={readOnly ? 'select' : tool}
            label={loaded.title}
            taskLabelOf={taskLabelOf}
            inkColor={inkColor}
            inkWidth={inkWidth}
            notice={notice}
            onSelect={choose}
            onSelectMany={(ids) => {
              setSelection(whiteboardWithGroups(model, ids));
              announce(ids.length === 0 ? 'Rien n’est choisi.' : `${ids.length} choisis dans le cadre.`);
            }}
            onMove={(ids, dx, dy) => { if (Math.round(dx) !== 0 || Math.round(dy) !== 0) apply(moveMany(model, ids, dx, dy)); }}
            onVote={(id, delta) => apply(voteNote(model, id, delta))}
            onPlace={(id, x, y) => apply(model.images?.some((i) => i.id === id) ? placeImage(model, id, x, y) : placeElement(model, id, x, y))}
            onResize={(id, box) => apply(model.sections?.some((s) => s.id === id) ? resizeSection(model, id, box) : resizeElement(model, id, box))}
            onLink={(from, to) => apply(linkElements(model, from, to))}
            onCreate={(shape, x, y) => add(shape, { x, y })}
            onStroke={(points) => apply(addStroke(model, newWhiteboardId(model, 's'), points, inkColor, inkWidth))}
            onErase={erase}
            onRename={(id) => {
              setSelection([id]);
              setRenameAsk((n) => n + 1);
            }}
            view={view}
          />
        </Suspense>
        <div className="diagrams-side">
          <section className="diagrams-panel" aria-labelledby="whiteboard-plan-title">
            <h3 id="whiteboard-plan-title">Plan du tableau blanc</h3>
            {elementEntries.length === 0 ? (
              <p className="muted small" data-testid="diagram-plan">
                Le tableau blanc est vide. {readOnly ? '' : 'La barre d’outils (Alt + N) ajoute une note, un texte ou une forme ; Ctrl + V colle une image PNG ou JPEG.'}
              </p>
            ) : (
              <ul className="diagrams-plan" role="listbox" tabIndex={0} ref={plan} aria-multiselectable="true" aria-labelledby="whiteboard-plan-title" aria-activedescendant={planAt || selection.length > 0 ? `whiteboard-plan-${planAt ?? selection[selection.length - 1]}` : undefined} aria-keyshortcuts={SHORTCUTS} onKeyDown={onPlanKeyDown} data-testid="diagram-plan">
                {elementEntries.map((entry) => {
                  const node = model.nodes.find((n) => n.id === entry.nodeId);
                  const task = node?.itemId !== undefined ? taskLabelOf(node.itemId) : null;
                  return (
                    <li key={entry.nodeId} id={`whiteboard-plan-${entry.nodeId}`} role="option" data-plan-at={planAt === entry.nodeId ? true : undefined} aria-selected={selection.includes(entry.nodeId!)} onClick={(e) => (e.ctrlKey || e.metaKey ? choose(entry.nodeId!, true) : setSelectedId(entry.nodeId!))} data-plan-node={entry.nodeId}>
                      {entry.text}
                      {linesOf(entry.nodeId!).map((l, k) => (
                        <span key={k} className="whiteboard-plan__line">
                          {l.text}
                        </span>
                      ))}
                      {node?.locked || node?.group ? <span className="muted small"> — {[node.group && 'groupé', node.locked && 'verrouillé'].filter(Boolean).join(', ')}</span> : null}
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
                  <li>Suppr : supprimer ; Ctrl + D : dupliquer</li>
                  <li>Plusieurs éléments : Maj + flèches, ou Ctrl + flèches puis Ctrl + barre d’espacement, ou Ctrl + clic ; dans le dessin, Maj et glisser ; Ctrl + A pour tout</li>
                  <li>Ctrl + Z : annuler ; Ctrl + Y : rétablir ; Ctrl + S : enregistrer</li>
                  <li>Ctrl + V : coller une image PNG ou JPEG (un seul fichier) ; F2 la décrit</li>
                  <li>Crayon : à la souris, au stylet ou au doigt seulement</li>
                </ul>
              </details>
            )}
          </section>
          <VotesPanel model={model} readOnly={readOnly} onChoose={setSelectedId} onClear={() => apply(clearVotes(model))} />
          {!readOnly && selection.length > 1 && (
            <section className="diagrams-panel" aria-labelledby="whiteboard-many-title" data-testid="whiteboard-many">
              <h3 id="whiteboard-many-title">{selection.length} éléments choisis</h3>
              <ArrangeActions model={model} ids={selection} apply={apply} />
              {tasksFrom}
              <div className="diagrams-row-inline">
                <Button size="sm" variant="danger" onClick={remove} aria-keyshortcuts="Delete">
                  Supprimer ces éléments
                </Button>
              </div>
            </section>
          )}
          {selectedSection && (
            <section className="diagrams-panel" aria-labelledby="whiteboard-section-title" data-testid="whiteboard-section-panel">
              <h3 id="whiteboard-section-title">Section choisie</h3>
              <FormField label="Titre" htmlFor="whiteboard-section-label" hint="La section emporte ce qu’elle contient quand elle bouge.">
                <input
                  id="whiteboard-section-label"
                  ref={(el) => void (textInput.current = el)}
                  value={sectionDraft}
                  maxLength={DIAGRAM_LIMITS.labelChars}
                  readOnly={readOnly}
                  onChange={(e) => setTextDraft({ id: selectedSection.id, text: e.target.value })}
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
              <FormField label="Couleur" htmlFor="whiteboard-section-color">
                <select id="whiteboard-section-color" value={selectedSection.color ?? ''} disabled={readOnly} onChange={(e) => apply(editSection(model, selectedSection.id, { color: e.target.value === '' ? null : (e.target.value as DiagramColor) }))}>
                  <option value="">Par défaut ({colorLabels.neutral.toLowerCase()})</option>
                  {DIAGRAM_COLORS.map((c) => (
                    <option key={c} value={c}>
                      {colorLabels[c]}
                    </option>
                  ))}
                </select>
              </FormField>
              {!readOnly && (
                <>
                  <ArrangeActions model={model} ids={selection} apply={apply} />
                  <div className="diagrams-row-inline">
                    <Button size="sm" variant="danger" onClick={remove} aria-keyshortcuts="Delete">
                      Supprimer la section, garder son contenu
                    </Button>
                  </div>
                </>
              )}
            </section>
          )}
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
              {!readOnly && <ArrangeActions model={model} ids={selection} apply={apply} />}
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
              {ctx && selected.shape === 'note' && (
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
              {ctx && selected.itemId !== undefined && tasks.some((t) => t.id === selected.itemId) && (
                <div className="diagrams-row-inline">
                  <Button size="sm" onClick={() => ctx.openItem(selected.itemId!)} data-testid="whiteboard-open-task">
                    Ouvrir la tâche
                  </Button>
                </div>
              )}
              {selected.shape === 'note' && !readOnly && (
                <div className="diagrams-row-inline" role="group" aria-label="Votes de la note">
                  <span className="small">Votes : {selected.votes ?? 0}</span>
                  <Button size="sm" aria-label="Retirer un vote" disabled={!selected.votes} onClick={() => apply(voteNote(model, selected.id, -1))}>−</Button>
                  <Button size="sm" aria-label="Ajouter un vote" onClick={() => apply(voteNote(model, selected.id, 1))}>+</Button>
                </div>
              )}
              {!readOnly && <ArrangeActions model={model} ids={selection} apply={apply} />}
              {tasksFrom}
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
      {manyNotes && <NotesDialog onClose={() => setManyNotes(false)} onAdd={addMany} />}
    </div>
  );
}
