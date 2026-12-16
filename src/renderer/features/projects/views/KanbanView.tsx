/**
 * Vue Kanban : des colonnes libres sur tous les projets, quelle que soit la méthode (D-64, K-LIBRE). Glisser une carte, Alt + flèches
 * et l'ajout rapide ne font que la ranger (`board.placeCard`, `items.reorder`) : le tableau ne change jamais l'étape d'une carte ni
 * n'avance le projet (D-66) ; l'étape se change dans la fiche, volet « Statut ». Les valeurs calculées par un module pour les types
 * de la vue (niveau de risque, document à examiner : écarts EC-09, EC-16) s'affichent sur les cartes.
 *
 * l3-6 (D-293 Q28) : le chef de projet choisit, pour son projet, si déplacer une carte change son statut (« Changer… » sur la ligne du
 * tableau). Audit US-029 : sans réponse, c'est « Oui » (les colonnes portent les statuts). En « Oui », déposer une carte (ou Alt + ← →) dans une colonne-statut d'un autre
 * statut change son statut par `use-status-follow.ts` (mêmes droits et conditions que la fiche) ; les cartes s'affichent selon la
 * règle unique du noyau (`board-status.ts`). Les gestes groupés, les règles et les copies ne font que ranger (D-66). En « Non », le
 * tableau ne fait que ranger.
 */
import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { LabelState } from '../../../../core/contracts/api/labels';
import type { ViewDef } from '../../../../core/contracts/method';
import { BOARD_MAX_COLUMNS, COLUMN_RANK_OVERFLOW_MESSAGE, boardMode, compareFreeColumns } from '../../../../core/domain/board';
import { cardHasDoneBox, countedCards, doneAnnouncement } from '../../../../core/domain/board-done';
import { addWouldExceed, limitAnnouncement, limitState, reachedByAdding } from '../../../../core/domain/board-limits';
import { toIsoDate } from '../../../../core/domain/dates';
import { moduleColumnsFor } from '../../../../core/domain/view-columns';
import { call, toApiError, withBatch, type Atomic } from '../../../api/client';
import { useToast } from '../../../components/toast';
import type { ProjectContext, ViewExportScope } from '../../types';
import { isCopy } from '../copy-text';
import { useModuleColumnValues } from './module-columns';
import { announceEdge, announcePosition, KEYBOARD_HINT } from './kanban-messages';
import { insertionIndex, rankForIndex, verticalScrollStep, type KeyDirection } from './kanban-order';
import { RANK_OVERFLOW_MESSAGE } from '../../../../core/domain/rank';
import './kanban-board.css';
import './kanban-columns.css';
import { KanbanAddColumn } from './KanbanAddColumn';
import { KanbanCard } from './KanbanCard';
import { KanbanColumnHeader } from './KanbanColumnHeader';
import { KanbanColumnMenu } from './KanbanColumnMenu';
import { KanbanColumnTitle } from './KanbanColumnTitle';
import { KanbanFilterBar } from './KanbanFilterBar';
import { KanbanLabelsDialog } from './KanbanLabelsDialog';
import { KanbanLimitConfirm, KanbanLimitDialog } from './KanbanLimitDialog';
import { KanbanColumnsPanel } from './KanbanColumnsPanel';
import { KanbanModeNote } from './KanbanModeNote';
import { KanbanQuickAdd } from './KanbanQuickAdd';
import { MODE_MIXED, columnPosition } from './kanban-columns-messages';
import { applyFilter, dueRangesOf, hiddenCardCount, isFilterActive, labelIdsByItem, matchesFilter, peopleIn, planFilteredDrop, planFilteredKeyMove } from './kanban-filter';
import { addedButHidden, labelFilterRemoved, leftTheFilter } from './kanban-filter-messages';
import { LABELS_LIMITED } from './kanban-labels-messages';
import { doneCardGone } from './kanban-done-messages';
import { useCardCounts } from './use-card-counts';
import { useDoneState } from './use-done-state';
import { useLabelsState } from './use-labels-state';
import { limitSentenceFor, useLimitGuard } from './use-limit-guard';
import { buildColumns, stepColumnNames, useBoardState, withoutArchivedColumns, type ViewColumn } from './use-board-state';
import { DATE_PASSED_FILTER_NOTE } from './kanban-dates-messages';
import { boardMenuEntries, columnMenuEntries, type BoardMenuKey, type ColumnMenuKey } from '../../../../core/domain/board-menu';
import { usePilotRights } from '../../../components/pilot-rights';
import { ClosureEntryDialogs, KanbanBoardMenu } from './KanbanBoardMenu';
import { useClosureEntry } from './use-closure-entry';
import { useBoardMenus, useMenuRights } from './use-board-menus';
import { computeFilterContext, useFilterKeys, useSharedFilter } from './use-shared-filter';
import { intakeColumnId, ranksToAppend, withoutArchived } from '../../../../core/domain/board-archive';
import { ArchivePanel, ArchiveUndoBar } from './KanbanArchivePanel';
import { ExportScopePublisher } from './export-scope-publisher';
import { INTAKE_ALREADY, archiveAllFailed, archiveFailed, archiveColumnFailed, cardsArchivedAnnouncement, cardsMovedAnnouncement, cardsRestoredAnnouncement, columnArchivedAnnouncement, intakeFailed, intakeSetAnnouncement, intakeTooMany, moveAllFailed, restoreFailed } from './kanban-archive-messages';
import { ArchiveAllDialog, MoveAllDialog } from './KanbanMoveAllDialog';
import { useArchiveState } from './use-archive-state';
import { pruneSelection } from '../../../../core/domain/board-selection';
import { KanbanSelectionLayer } from './KanbanSelectionBar';
import { useSelectionRights, useSelectionState } from './use-selection-state';
import { useCopyRights } from './use-card-copy';
import type { CopyCall } from './card-copy-run';
import { copyColumn } from './column-copy-run';
import { copiedMessage } from './kanban-select-messages';
import { KanbanTemplateLayer, type TemplateLayerOpen } from './KanbanTemplatesDialog';
import { fromTemplateLimit } from './kanban-template-messages';
import { useTemplatesState } from './use-templates-state';
import { AutomationsDialog } from './AutomationsDialog';
import { KanbanCopyBoardDialog } from './KanbanCopyBoardDialog';
import { KanbanModelDialog } from './KanbanModelDialog';
import { useBoardCopyRights } from './use-board-copy';
import { isFreeBoardProject } from '../../../../core/domain/board-copy';
import { useNavigation } from '../../../shell/navigation';
import { DueRepeatLayer } from './DueRepeatLayer';
import { AutomationOpenBanner } from './AutomationOpenBanner';
import { useAutomations } from './use-automations';
import { publishCardMoved } from './rules-events';
import { useRulesEngine } from './use-rules-engine';
import { useDueRules } from './use-due-rules';
import { useRulesState } from './use-rules-state';
import { KanbanRulesDialog } from './KanbanRulesDialog';
import './kanban-select.css';
import { CREATED, dragCarriesColumn, effectiveFolded, foldRules, intakeAfterSteps, neighbourPlacement, planArrangement, rankAfterSource, runArrangement, type ArrangeAction } from '../../../../core/domain/board-arrange';
import { columnArrowKey, useColumnDrag } from './use-column-drag';
import { useFoldState } from './use-fold-state';
import { InsertColumnDialog, KanbanFoldedColumn } from './KanbanFoldedColumn';
import { KanbanSortBar, KanbanSortDialog } from './KanbanSortDialog';
import { useReadsEachItem, wholeColumnGestures } from '../reads-each-item';
import { BOARD_PARTIAL_READ, readColumn, useSortRights, useSortState } from './use-sort-state';
import { KanbanCopyColumnDialog } from './KanbanCopyColumnDialog';
import { columnCopied, columnCopyFailed } from './kanban-copy-messages';
import { SORT_ALREADY, SORT_BAR_CLOSE, SORT_UNDO, sortBarText, sortFailed, sortedAnnouncement, undoDone, undoFailed, undoSortName } from './kanban-sort-messages';
import { planRestore, planSort, type SortKind } from '../../../../core/domain/board-sort';
import { findType, roleDate } from '../../../../core/domain/method-model';
import { ALL_FOLDED, ALL_UNFOLDED, FOLD_HELP, FOLD_SKIPPED, columnFolded, columnUnfolded } from './kanban-fold-messages';
import { HEADER_HINT, NO_EDGE_LEFT, NO_EDGE_RIGHT, arrangeFailed, arrangeFailedAfterIntake, arrangeFailedIntakeMoved, columnInserted, insertedAtEnd, columnPlace, headerName, keptAsIntake } from './kanban-arrange-messages';
import { KanbanPrintDialog } from './KanbanPrintDialog';
import { Button, Modal } from '../../../components/ui';
import { ExportProjectPanel, useExportOffer } from '../../../components/ExportProjectPanel';
import { EXPORT_CLOSE, EXPORT_TITLE } from '../../../components/export-project-messages';
import { projectWritable } from '../../../../core/domain/project-writable';
import { dropIntent, needsIntake, stateOfColumn, statusEligibility, switchPreview } from '../../../../core/domain/board-status';
import { KanbanStatusDialog } from './KanbanStatusDialog';
import { KanbanTransitionDialog } from './KanbanTransitionDialog';
import { groupedKept } from './kanban-status-messages';
import { followMode, groupedMoveSplit, layoutFromBoard, shownPlacements, useStatusChoice, useStatusDrop } from './use-status-follow';

/** Pistes de la grille posées en ligne seulement quand une colonne est repliée : la règle de `styles.css` pour les autres, une bande étroite pour les repliées. */
const OPEN_TRACK = 'minmax(min(200px, 100%), 1fr)';
const FOLDED_TRACK = '48px';

/** Colonne du tableau avec les cartes terminées du tableau (elles ne comptent pas dans la limite, D3). */
type DoneColumn = ViewColumn & { done: ReadonlySet<string> };

/** kanban-focus (CH-363) : annonce d'une touche Alt + flèche ignorée tant que le geste précédent n'est pas revenu dans la liste. */
const KEY_BUSY = 'Déplacement en cours : réessayez dans un instant.';

/** Identifiant de la carte qui contient cet élément (`null` hors carte). */
function cardIdOf(el: EventTarget | Element | null): string | null {
  return el instanceof HTMLElement ? (el.closest<HTMLElement>('.kanban-card')?.dataset.itemId ?? null) : null;
}

export function KanbanView({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  // Copie partielle (L5-3b), projet clôturé ou archivé : lecture seule — ni glisser-déposer, ni clavier, ni ajout, pas d'appel
  // aux règles des modules.
  const copy = isCopy(ctx.project);
  const readOnly = !projectWritable(ctx.project); // F3D : une copie rendue se lit seulement (statut, copie partielle, copie rendue)
  const toast = useToast();
  const info = boardMode(def, view);
  const workflow = info.workflow;
  const board = useBoardState(ctx, view.key, info.mode, readOnly);
  const labels = useLabelsState(ctx, readOnly);
  // Menus (TL2) : droits lus sans trace, renommage et ajout en tête ouverts, focus rendu ; remis à zéro avec le tableau.
  const pilot = usePilotRights(ctx.project);
  const closure = useClosureEntry(ctx);
  // Fenêtre « Étiquettes du projet » ouverte depuis le menu du tableau (sans carte).
  const [labelsProject, setLabelsProject] = useState(false);
  const menuRights = useMenuRights(ctx.project.id, readOnly || board.fallback || info.mode === 'mixed');
  const cardCounts = useCardCounts(ctx);
  // Case « Terminé » (D3) : un simple repère du tableau, que rien du projet ne lit (D-66).
  const done = useDoneState({ projectId: ctx.project.id, readOnly, copy });
  // Archive des cartes (T4a) : un repère du tableau (D-66) ; droit lu sans trace, aucune lecture en copie ou en lecture limitée.
  const archive = useArchiveState({ projectId: ctx.project.id, viewKey: view.key, readOnly, copy });
  // T4b : le tableau sans ses colonnes archivées (`board.get` les rend toujours) ; une carte rangée dans l'une d'elles est masquée avec elle.
  const visibleBoard = withoutArchivedColumns(board.board, archive.archivedColumns);
  // l3-6 (D-293) : choix du projet et colonnes-statuts visibles, lus du tableau ; `null` : tableau sans statuts communs (ou non lu).
  const statusLayout = board.fallback ? null : layoutFromBoard(board.board, archive.archivedColumns);
  // Choix de plusieurs cartes (T5a) : le mode, le choix et les droits des actions groupées (lus sans trace). Le mode se ferme avec le droit.
  const selectRights = useSelectionRights(ctx.project.id, readOnly || board.fallback || info.mode === 'mixed');
  const copyRights = useCopyRights(ctx.project.id, readOnly || board.fallback || info.mode === 'mixed');
  const selectAllowed = !readOnly && !board.fallback && info.mode !== 'mixed' && (selectRights.move || selectRights.label || archive.canWrite || copyRights.create);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [undo, setUndo] = useState<{ ids: string[]; id: string; ref: string; title: string; many?: { count: number; column: string } } | null>(null);
  // T4b : fenêtre de « Archiver toutes les cartes » ou de « Déplacer toutes les cartes » ouverte sur une colonne.
  const [bulk, setBulk] = useState<{ kind: 'archive' | 'move'; columnId: string } | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  // T5b : fenêtre des modèles de carte (liste, ou création dans une colonne) ; droits et modèles lus sans trace pour un compte limité.
  const [tplOpen, setTplOpen] = useState<TemplateLayerOpen>(null);
  const [automationsOpen, setAutomationsOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  // T9b : fenêtre « Copier le tableau » ou « Garder comme modèle de tableau » ; remise à zéro quand le projet, le tableau ou le droit change (leçon 6).
  const [boardDialog, setBoardDialog] = useState<'copy' | 'model' | 'print' | 'export' | null>(null);
  const { navigate } = useNavigation();
  // L6 : la vue est réutilisée d'un projet à l'autre ; la fenêtre ne reste pas ouverte sur le projet suivant.
  useEffect(() => setAutomationsOpen(false), [ctx.project.id]);
  useEffect(() => setRulesOpen(false), [ctx.project.id, view.key]);
  const templates = useTemplatesState(ctx.project.id, copy);
  const boardCopyRights = useBoardCopyRights(copy);
  // T9c : « Exporter le projet… » : droit d'administration de sauvegarde lu sans trace, jamais en équipe, ni prêté ou donné (aucun refus au Journal).
  const exportOffer = useExportOffer(ctx.project.id, copy);
  const [archiveBusy, setArchiveBusy] = useState<string | null>(null);
  // Carte dont la case a le focus : si la carte disparaît du tableau (retirée par un autre poste), le focus va au bouton « Filtrer ».
  const doneFocus = useRef<{ id: string; ref: string } | null>(null);
  // Confirmation avant d'ajouter une carte à une colonne déjà à sa limite : une seule fenêtre à la fois, jamais un refus.
  const guard = useLimitGuard();
  // Carte dont la fenêtre « Étiquettes » est ouverte (rendue ici, au niveau du tableau).
  const [labelsFor, setLabelsFor] = useState<Item | null>(null);
  // Filtre commun des quatre vues (TL3, D-84) : un seul état par projet, gardé dans la mémoire de l'écran (jamais stocké ni envoyé) ;
  // il survit au passage d'une vue ou d'un tableau à l'autre du projet, et s'oublie en changeant de projet, de compte ou à la fermeture.
  // Une étiquette retirée (ici ou depuis un autre poste) sort du filtre : `filter` n'est jamais recalé que sur les étiquettes qui existent.
  const known = labels.limited ? null : (labels.state?.labels ?? null);
  const { filter, setFilter, removedLabelIds, me } = useSharedFilter(ctx.project.id, known ? known.map((l) => l.id) : null);
  const filterKeys = useFilterKeys(isFilterActive(filter), 'cartes');
  const labelNames = useRef(new Map<string, string>());
  for (const l of known ?? []) labelNames.current.set(l.id, l.name);
  // Phrase à ajouter à l'annonce de la pose d'une étiquette qui fait sortir la carte du filtre.
  const leftNote = useRef<string | null>(null);
  // Colonne dont la fenêtre « Limite de cartes » est ouverte (clé de la colonne ; rendue ici, au niveau du tableau).
  const [limitFor, setLimitFor] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  // Réglage des colonnes : rien à régler dans un tableau sans colonne (la fenêtre n'aurait rien à montrer).
  const arrangeable = board.canArrange && (visibleBoard?.columns.length ?? 0) > 0;
  // Repli en lecture seule (lecture limitée, copie partielle) : aucune carte ne se déplace, rien ne se range.
  const moveLocked = readOnly || board.fallback;
  const automations = useAutomations({ projectId: ctx.project.id, viewKey: view.key, def, skip: copy, writable: !moveLocked && !copy });
  // T12a : les règles automatiques agissent à l'occasion d'un geste de la personne, sur ce poste (rien n'est publié pour ce qu'un autre poste envoie).
  const rulesUi = useRulesState({ projectId: ctx.project.id, viewKey: view.key, skip: copy, writable: !moveLocked && !copy });
  useRulesEngine({ projectId: ctx.project.id, viewKey: view.key, def, active: !moveLocked && !copy, onSay: (text) => toast.info(text) });
  useDueRules({ projectId: ctx.project.id, viewKey: view.key, def, active: !copy, writable: !moveLocked && !copy, onSay: (text) => toast.info(text) });
  // « Commencer avec les étapes de la méthode » vient de créer les colonnes : le focus passe à la première, quand elle apparaît.
  const startFocus = useRef(false);
  useEffect(() => {
    if (!arrangeable) setPanelOpen(false);
  }, [arrangeable]);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ state: string; index: number } | null>(null);
  const [live, setLive] = useState('');
  // l3-6 : le choix (bandeau, « Plus tard », fenêtre « Changer… ») et le dépôt qui change le statut (refus, commentaire, exception).
  const statusChoice = useStatusChoice(ctx.project.id, (text) => setLive(text));
  const [statusDialog, setStatusDialog] = useState(false);
  const statusDrop = useStatusDrop({
    projectId: ctx.project.id,
    viewKey: view.key,
    say: (text) => setLive(text),
    toastError: (title, lines) => toast.error(title, lines),
    askLimit: (sentence) => guard.ask(sentence),
    // « statut atteint » et « carte déplacée » sont publiés une fois chacun par `use-status-follow.ts`, après les écritures (T12a).
    onDone: (itemId) => {
      if (byKeyboard.current) claimFocus(itemId);
    },
    onClosed: (itemId) => focusCardSoon(itemId),
  });
  // Le composant est réutilisé d'un tableau à l'autre du même projet : l'annonce, la carte à case focalisée, la fenêtre « Colonnes »,
  // la limite et les étiquettes ouvertes sur le premier ne restent pas dans le second (D3, K-LIBRE leçon 6).
  useEffect(() => {
    setLive('');
    doneFocus.current = null;
    startFocus.current = false;
    setPanelOpen(false);
    setLimitFor(null);
    setLabelsFor(null);
    menus.reset();
    setLabelsProject(false);
    closure.close();
    setArchiveOpen(false);
    setUndo(null);
    setArchiveBusy(null);
    setBulk(null);
    setBulkBusy(false);
    setTplOpen(null);
    select.reset();
    setInsertAt(null);
    setArrangeBusy(false);
    uiFocus.current = null;
    columnDrag.reset();
    sort.reset();
    setSortBusy(false);
    setSortError(null);
    setCopyError(null);
    setCopyBusy(false);
    setStatusDialog(false);
  }, [view.key]);
  const removedKey = removedLabelIds.join(',');
  useEffect(() => {
    if (removedLabelIds.length === 0) return;
    setLive(labelFilterRemoved(removedLabelIds.map((id) => labelNames.current.get(id)).filter((n): n is string => !!n)));
  }, [removedKey]);
  const boardRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const select = useSelectionState({ viewKey: view.key, allowed: selectAllowed, root: wrapRef, say: setLive });
  const menus = useBoardMenus(view.key, visibleBoard?.columns.map((c) => c.id) ?? [], wrapRef);
  // T6a : repli des colonnes (état d'écran, jamais écrit), insertion d'une colonne et glisser des colonnes.
  const fold = useFoldState(ctx.project.id, view.key);
  // T6b : trier une colonne (droit lu sans trace, fenêtre ouverte, message « Annuler »), remis à zéro avec le tableau.
  const columnRights = useSortRights(ctx.project.id, readOnly || board.fallback || info.mode === 'mixed');
  // Décision (f) de la relance 1 de 1b : le compte lit-il chaque élément du projet ? (`null` : pas encore lu ; rien n'est alors offert sur « tout ».)
  const readsEach = useReadsEachItem(ctx.project);
  // Décision (k) de l'étape 1b-suite : copier une colonne, déplacer ou archiver toutes ses cartes — seulement pour qui lit chaque élément.
  const columnAll = wholeColumnGestures(readsEach, { copy: columnRights.copy, moveAll: archive.canMoveAll, archiveAll: archive.canArchiveAll });
  const sortRight = columnRights.sort;
  const sort = useSortState(view.key);
  const [sortBusy, setSortBusy] = useState(false);
  const [sortError, setSortError] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [copyBusy, setCopyBusy] = useState(false);
  const [insertAt, setInsertAt] = useState<{ anchorId: string; side: 'before' | 'after' } | null>(null);
  const [arrangeBusy, setArrangeBusy] = useState(false);
  const uiFocus = useRef<{ selector: string; until: number } | null>(null);
  const dropColumn = useRef<(id: string, index: number) => void>(() => undefined);
  const visibleIds = [...(visibleBoard?.columns ?? [])].sort(compareFreeColumns).map((c) => c.id);
  /**
   * D-373 (recette Windows du 16/12/2026) : déplacements de colonne au clavier ou au menu mis en file. Un appui arrivé avant que
   * le tableau ait relu le déplacement précédent se calculait sur l'ancien ordre et se perdait : chaque déplacement attend
   * le tableau relu (`latest`, renseigné à chaque rendu) avant le suivant.
   */
  const columnMoves = useRef<{ queue: Promise<void>; latest: { ids: readonly string[]; busy: boolean; move: (id: string, delta: -1 | 1) => Promise<string | null> } | null }>({ queue: Promise.resolve(), latest: null });
  const columnDrag = useColumnDrag({ boardRef, visibleIds, viewKey: view.key, onDropAt: (id, index) => dropColumn.current(id, index) });
  // Projet clos ou archivé par un autre poste, repli en lecture seule, droit retiré : un renommage ou un ajout en tête ouvert se referme
  // (rien n'est écrit) au lieu de rester armé pour une réouverture ; le focus passe à un contrôle visible.
  useEffect(() => {
    if ((menus.renaming !== null && (moveLocked || !menuRights.rename)) || (menus.topFor !== null && (moveLocked || !menuRights.create))) menus.closeAll();
  });
  const pendingFocus = useRef<{ id: string; until: number } | null>(null);
  /**
   * kanban-focus (CH-363) : au retour d'une écriture, le focus en attente n'est reposé sur la carte du geste que si la personne n'a pas
   * choisi une autre carte entre-temps (sinon le prochain rendu lui reprendrait ce choix, et la touche suivante partirait de l'ancienne carte).
   */
  const claimFocus = (id: string, from: string = id) => {
    const chosen = cardIdOf(document.activeElement);
    if (chosen !== null && chosen !== id && chosen !== from) {
      if (pendingFocus.current?.id === id) pendingFocus.current = null;
      return;
    }
    pendingFocus.current = { id, until: Date.now() + 2500 };
  };
  // Une touche est ignorée tant que l'écriture de la précédente n'est pas revenue dans la liste (sinon elle partirait de l'ancien ordre).
  const keyLock = useRef<{ items: Item[]; until: number } | null>(null);
  // Dernier geste : au clavier, le focus est rendu à la carte même quand une fenêtre (commentaire, justification) s'est intercalée.
  const byKeyboard = useRef(false);
  // Dernière position du pointeur pendant un glisser : le défilement vertical continue même quand la main ne bouge plus.
  const pointerY = useRef<number | null>(null);
  const computedDefs = moduleColumnsFor(def, view.typeKeys);
  const computed = useModuleColumnValues(
    ctx,
    copy ? [] : computedDefs.map((c) => c.key),
  );

  // Colonne plus haute que la fenêtre : près du bord haut ou bas, le conteneur défilant le plus proche défile pendant le glisser.
  useEffect(() => {
    if (!dragging) return;
    const timer = setInterval(() => {
      const y = pointerY.current;
      const board = boardRef.current;
      if (y === null || !board) return;
      for (let el: HTMLElement | null = board.parentElement; el; el = el.parentElement) {
        const scrollable = /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight;
        if (!scrollable && el !== document.documentElement) continue;
        const rect = el === document.documentElement ? { top: 0, bottom: window.innerHeight } : el.getBoundingClientRect();
        const step = verticalScrollStep(y, Math.max(rect.top, 0), Math.min(rect.bottom, window.innerHeight));
        if (step === 0) return;
        const before = el.scrollTop;
        el.scrollTop += step;
        if (el.scrollTop !== before) return;
      }
    }, 40);
    return () => clearInterval(timer);
  }, [dragging]);

  // Le nœud de la carte change de place quand l'ordre change : le focus est rendu explicitement à la carte déplacée.
  useEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    const active = document.activeElement;
    if (Date.now() > pending.until || (active && active !== document.body && !active.closest('.kanban-card'))) {
      pendingFocus.current = null;
      return;
    }
    const button = boardRef.current?.querySelector<HTMLElement>(`.kanban-card[data-item-id="${pending.id}"] .kanban-card-open`);
    if (button && document.activeElement !== button) button.focus();
  });

  // T6a : le focus demandé (en-tête d'une colonne déplacée ou dépliée, bande qui vient de se replier) est rendu dès que sa cible existe.
  useEffect(() => {
    const want = uiFocus.current;
    if (!want) return;
    const el = wrapRef.current?.querySelector<HTMLElement>(want.selector);
    if (el) {
      uiFocus.current = null;
      el.focus();
    } else if (Date.now() > want.until) uiFocus.current = null;
  });

  // Les colonnes créées par une invite : le focus passe à la première (le bouton de l'invite a disparu avec elle).
  useEffect(() => {
    if (!startFocus.current) return;
    const first = board.board?.columns[0];
    if (!first) return;
    startFocus.current = false;
    document.getElementById(`kanban-quick-${first.id}-open`)?.focus();
  });

  // La case d'une carte retirée du tableau pendant qu'elle avait le focus : le focus ne se perd pas, une phrase le dit.
  useEffect(() => {
    const f = doneFocus.current;
    if (!f || !boardRef.current) return;
    if (boardRef.current.querySelector(`.kanban-card[data-item-id="${f.id}"]`)) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    doneFocus.current = null;
    wrapRef.current?.querySelector<HTMLElement>('.kanban-filter-open')?.focus();
    setLive(doneCardGone(f.ref));
  });

  // T9b : « Copier le tableau » et « Garder comme modèle » : tableau libre, lu en entier (droit lu sans trace, comme les modèles de carte), jamais une copie reçue.
  const freeBoard = isFreeBoardProject({ methodKey: ctx.project.methodKey, phases: def.phases.length, types: def.objectTypes });
  // EQUIPE-DROITS, relance 1 de 1b, décision (f) : et chaque élément du projet (aide commune) — sans cela, la copie ou le modèle ne porterait que
  // les cartes lues, sous un message « tableau lu en entier ».
  const readsAll = !copy && !board.fallback && !labels.limited && !archive.limited && templates.rights.read && templates.templates !== null && readsEach === true;
  const canCopyBoard = freeBoard && readsAll && boardCopyRights.create;
  const canSaveModel = freeBoard && readsAll && boardCopyRights.model;
  const canExportProject = !copy && exportOffer.allowed && !exportOffer.lent;
  useEffect(() => {
    setBoardDialog(null);
  }, [ctx.project.id, view.key]);
  useEffect(() => {
    if ((boardDialog === 'copy' && !canCopyBoard) || (boardDialog === 'model' && !canSaveModel) || (boardDialog === 'export' && !canExportProject)) setBoardDialog(null);
  }, [boardDialog, canCopyBoard, canSaveModel, canExportProject]);
  // Un changement de compte ferme la fenêtre : le nom saisi et la copie en cours n'appartiennent pas au nouveau compte (leçon 6).
  const dialogAccount = useRef(boardCopyRights.account);
  useEffect(() => {
    if (!boardCopyRights.ready) return;
    if (dialogAccount.current !== boardCopyRights.account) setBoardDialog(null);
    dialogAccount.current = boardCopyRights.account;
  }, [boardCopyRights.ready, boardCopyRights.account]);
  if (info.mode === 'mixed') return <p className="muted">{MODE_MIXED}</p>;
  if (!board.ready) return null;
  // Une carte archivée n'est plus sur le tableau (ni « 2 sur 5 », ni limite, ni glisser, ni ajout) : la règle est celle du noyau.
  const items = withoutArchived(ctx.items.filter((i) => view.typeKeys.includes(i.typeKey)), archive.hidden);
  // Ce que le filtre lit des cartes, calculé à un seul endroit pour toutes les vues (`use-shared-filter.ts`). Case « Terminé » : seules
  // comptent les marques des cartes réellement affichées dans CE tableau (type sans étapes). Retard : règle du noyau (R1) et échéance
  // dépassée d'une carte sans étapes (TL1, D-66 : indication du tableau, jamais un retard du projet ; sans lecture de la marque, ni
  // mention ni retenue par le filtre « En retard »).
  const today = toIsoDate(new Date());
  const { late, datePassed, doneIds, boxCards, env: filterEnv } = computeFilterContext({ def, items, allItems: ctx.items, assignments: labels.state?.assignments ?? [], today, me, doneRows: done.rows, doneLimited: done.limited, doneReady: done.ready });
  // Colonne qui reçoit les cartes nouvelles (T4b) : la colonne choisie si elle est visible, sinon la première colonne visible (comme avant).
  const intakeKey = intakeColumnId(visibleBoard?.columns ?? [], new Set(), archive.intakeId);
  const built = buildColumns({ mode: info.mode, workflow, items, board: visibleBoard, limited: board.limited, intakeId: intakeKey, status: statusLayout });
  // l3-6 : une carte naît à l'état initial ; en « Oui », aucune carte ne se crée dans une colonne-statut d'un autre statut.
  const createHere = (key: string): boolean => {
    if (!statusLayout?.follows) return true;
    const st = stateOfColumn(statusLayout, key);
    return st === null || st === workflow?.initial;
  };
  // Éligibilité du tableau (règle du noyau) : des statuts communs et au moins une colonne-statut visible.
  const statusEligibilityHere = statusLayout ? statusEligibility(def, [view], { [view.key]: statusLayout.statusColumns }) : 'no-shared-status';
  const statusPreview = (next: boolean): string[] =>
    statusLayout && board.board ? switchPreview(items, board.board.placements, { ...statusLayout, intakeId: intakeKey }, next) : [];
  const { stateLabels } = built;
  // Les cartes terminées ne comptent pas dans la limite de cartes d'une colonne : chaque colonne porte l'ensemble.
  const columns: DoneColumn[] = built.columns.map((c) => ({ ...c, done: doneIds }));
  const countedIn = (col: DoneColumn) => countedCards(col.cards.map((c) => c.id), doneIds);
  const doneIn = (col: DoneColumn) => col.cards.filter((c) => doneIds.has(c.id)).length;
  const toggleDone = async (item: Item, next: boolean) => {
    // Cocher pendant que « Masquer les cartes terminées » est actif fait disparaître la carte : une phrase le dit et le focus va au
    // bouton « Filtrer » (la case n'est plus là pour le garder).
    const leaves = next ? filter.hideDone === true || (dueRangesOf(filter).includes('late') && datePassed.has(item.id)) : filter.doneOnly === true;
    const col = columns.find((c) => c.cards.some((x) => x.id === item.id));
    const counted = col ? countedIn(col) : 0;
    if (leaves) doneFocus.current = null;
    const r = await done.set(item, next);
    if (!r) return;
    if (!r.ok) {
      setLive(r.message);
      return;
    }
    // Décocher peut faire atteindre ou dépasser la limite de la colonne : l'annonce le dit, jamais un refus.
    const reached = !r.done && col?.limit !== undefined && ['reached', 'exceeded'].includes(limitState(counted + 1, col.limit)) ? limitAnnouncement(col.label, counted + 1, col.limit) : null;
    say([doneAnnouncement(item.ref, r.done), leaves ? leftTheFilter(item.ref) : null].filter(Boolean).join(' '), reached);
    if (leaves) wrapRef.current?.querySelector<HTMLElement>('.kanban-filter-open')?.focus();
  };
  const doneFor = (i: Item) =>
    done.limited || !cardHasDoneBox(def, i.typeKey)
      ? undefined
      : {
          isDone: doneIds.has(i.id),
          doneAt: done.rows.find((r) => r.itemId === i.id)?.doneAt ?? null,
          box: done.canSet
            ? {
                busy: done.busy(i.id),
                error: done.errorOf(i.id),
                onChange: (next: boolean) => void toggleDone(i, next),
                onFocus: () => (doneFocus.current = { id: i.id, ref: i.ref }),
                onBlur: (toOther: boolean) => {
                  if (toOther && doneFocus.current?.id === i.id) doneFocus.current = null;
                },
              }
            : null,
        };
  // Filtre : cartes affichées par colonne ; le rang, le clavier et les annonces comptent sur elles (`kanban-filter.ts`).
  const filtering = isFilterActive(filter);
  const shownColumns = columns.map((c) => ({ ...c, shown: filtering ? applyFilter(c.cards, filter, filterEnv) : c.cards }));
  const hiddenCards = hiddenCardCount(columns, filter, filterEnv);
  // T6a : colonnes repliées (état d'écran) et droit de ranger les colonnes (droit de `board.updateColumn` lu sans trace, hors lecture seule).
  const foldedNow = effectiveFolded(visibleIds, fold.ids);
  const foldInfo = foldRules(visibleIds, fold.ids);
  const canRangeColumns = board.canArrange && menuRights.rename && !moveLocked && !board.fallback;
  const allColumnCount = board.board?.columns.length ?? 0;
  // Choix de plusieurs cartes (T5a) : seules les cartes réellement affichées peuvent rester choisies (`pruneSelection`, règle du noyau).
  const shownIds = shownColumns.filter((c) => !foldedNow.has(c.key)).flatMap((c) => c.shown.map((i) => i.id));
  const selected = select.active ? pruneSelection(select.raw, shownIds) : [];
  // Ce que l'export peut offrir (TL3C, D-97) : « affiché » = les cartes réellement dessinées dans les colonnes ; un élément hors colonne
  // affichée (étapes fixes, lecture limitée) n'y est pas, mais il est dans « tout » ; « tout » = éléments des types de la vue, archivés compris.
  const exportScope: ViewExportScope = {
    total: ctx.items.filter((i) => view.typeKeys.includes(i.typeKey)).length,
    shownIds: shownColumns.flatMap((c) => c.shown.map((i) => i.id)),
    filterActive: filtering,
    archived: archive.hidden.size === 0 ? 0 : ctx.items.filter((i) => view.typeKeys.includes(i.typeKey) && archive.hidden.has(i.id)).length,
  };
  // Limite de cartes : un geste qui fait atteindre ou dépasser la limite de la colonne d'arrivée l'annonce (jamais un refus).
  const limitNote = (to: DoneColumn | undefined, itemId: string): string | null => {
    if (!to || to.limit === undefined || doneIds.has(itemId)) return null;
    return reachedByAdding(countedIn(to), to.limit, to.cards.some((c) => c.id === itemId)) ? limitAnnouncement(to.label, countedIn(to) + 1, to.limit) : null;
  };
  // Une carte terminée ne demande jamais de confirmation de limite (elle ne compte pas).
  const limitAskFor = (col: DoneColumn | undefined, item: { id: string; ref: string }) => limitSentenceFor(col, { id: item.id, ref: item.ref, done: doneIds.has(item.id) });
  const say = (announce: string | null, note: string | null) => {
    const text = [announce, note].filter(Boolean).join(' ');
    if (text) setLive(text);
  };
  const onLabelsState = (next: LabelState) => {
    if (labelsFor && filtering) {
      const was = matchesFilter(labelsFor, filter, filterEnv);
      const byItem = labelIdsByItem(next.assignments);
      const now = matchesFilter(labelsFor, filter, { ...filterEnv, labelIdsOf: (id) => byItem.get(id) ?? [] });
      leftNote.current = was && !now ? leftTheFilter(labelsFor.ref) : null;
    } else leftNote.current = null;
    labels.apply(next);
  };
  const onLabelsAnnounce = (text: string) => {
    setLive(leftNote.current ? `${text} ${leftNote.current}` : text);
    leftNote.current = null;
  };

  /** Rangement brut d'une carte dans ce tableau (`null` : aucun). */
  const rawPlacement = (itemId: string): string | null => board.board?.placements.find((p) => p.itemId === itemId)?.columnId ?? null;

  /** Change la place d'une carte dans sa colonne. */
  const reorder = async (item: Item, rank: string, announce: string): Promise<boolean> => {
    try {
      await call('items.reorder', { id: item.id, rank });
      setLive(announce);
      return true;
    } catch (e) {
      const err = toApiError(e);
      toast.error(err.message, err.reasons);
      return false;
    }
  };

  /**
   * Range la carte dans une colonne, à la position `rank` si elle est donnée. Aucune étape n'est écrite (`board.placeCard` ne
   * passe jamais par les règles d'étape, D-66) : la carte garde son étape, le tableau de bord et les rappels ne bougent pas.
   * Rend `true` si la carte a bougé.
   */
  const place = async (item: Item, to: DoneColumn, rank: string | null, announce: string): Promise<boolean> => {
    if (moveLocked || to.provisional) return false;
    try {
      const limitAsk = limitAskFor(to, item);
      if (limitAsk && !(await guard.ask(limitAsk))) return false;
      await call('board.placeCard', { itemId: item.id, viewKey: view.key, columnId: to.key, ...(rank ? { rank } : {}) });
      publishCardMoved(ctx.project.id, item.id); // T12a : réveille les règles de la personne (jamais celles d'un geste groupé, d'une copie ni d'un tri)
      statusDrop.dismiss(); // l3-6 : un panneau de refus d'une autre carte n'a plus lieu d'être
      toast.success(`${item.ref} → ${to.label}`);
      say(announce, limitNote(to, item.id));
      if (byKeyboard.current) claimFocus(item.id);
      return true;
    } catch (e) {
      const err = toApiError(e);
      toast.error(err.message, err.reasons);
      return false;
    }
  };

  const failure = (e: unknown) => toast.error(e instanceof Error && e.message === RANK_OVERFLOW_MESSAGE ? RANK_OVERFLOW_MESSAGE : 'Cette carte ne peut pas être placée ici.');

  const indexAt = (section: HTMLElement, clientY: number): number => {
    const boxes = Array.from(section.querySelectorAll<HTMLElement>('.kanban-card')).map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.dataset.itemId ?? '', top: r.top, bottom: r.bottom };
    });
    return insertionIndex(clientY, boxes, dragging);
  };

  const onDragOverColumn = (e: DragEvent<HTMLElement>, state: string) => {
    if (dragCarriesColumn(Array.from(e.dataTransfer.types))) return; // un glisser de colonne n'est jamais une carte
    e.preventDefault();
    setOver(state);
    const index = indexAt(e.currentTarget, e.clientY);
    setDrop((d) => (d && d.state === state && d.index === index ? d : { state, index }));
  };

  const onDrop = (e: DragEvent<HTMLElement>, state: string) => {
    if (dragCarriesColumn(Array.from(e.dataTransfer.types))) return; // la colonne est déposée par le tableau, pas par une colonne
    e.preventDefault();
    setOver(null);
    setDrop(null);
    pointerY.current = null;
    byKeyboard.current = false;
    if (moveLocked) return;
    const id = e.dataTransfer.getData('text/plain') || dragging;
    const item = items.find((i) => i.id === id);
    setDragging(null);
    if (!item) return;
    const column = shownColumns.find((c) => c.key === state)!;
    try {
      const plan = planFilteredDrop(column.cards, column.shown, item, indexAt(e.currentTarget, e.clientY));
      if (plan.noop) return;
      const announce = announcePosition(item.ref, plan.position, plan.total, column.label);
      const from = columns.find((c) => c.cards.some((x) => x.id === item.id));
      const intent = statusLayout ? dropIntent({ state: item.state, columnId: from?.key ?? null }, column.key, statusLayout) : null;
      if (column.cards.some((c) => c.id === item.id)) {
        if (plan.rank) void reorder(item, plan.rank, announce);
      } else if (intent?.kind === 'transition') {
        void statusDrop.start({ item, to: intent.to, stateLabels, column: { key: column.key, label: column.label }, fromColumnLabel: from?.label ?? '', rawColumn: rawPlacement(item.id), rank: plan.rank, position: plan.position, total: plan.total, limitAsk: limitAskFor(column, item), note: limitNote(column, item.id) });
      } else void place(item, column, plan.rank, announce);
    } catch (err) {
      failure(err);
    }
  };

  /** Alt + flèches : haut / bas = une place dans la colonne ; gauche / droite = colonne voisine, en bas. */
  const onCardKey = (e: KeyboardEvent<HTMLElement>, item: Item) => {
    if (moveLocked || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const direction: KeyDirection | undefined = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key] as KeyDirection | undefined;
    if (!direction) return;
    e.preventDefault();
    byKeyboard.current = true;
    if (keyLock.current && keyLock.current.items === ctx.items && Date.now() < keyLock.current.until) {
      // kanban-focus R2 : la touche reste ignorée (elle partirait de l'ancien ordre), mais elle n'est plus perdue en silence.
      setLive(KEY_BUSY);
      return;
    }
    const label = columns.find((c) => c.cards.some((x) => x.id === item.id))?.label ?? '';
    try {
      const openColumns = shownColumns.filter((c) => !foldedNow.has(c.key));
      const plan = planFilteredKeyMove(openColumns, item.id, direction);
      if (!plan) return;
      if (plan.kind === 'edge') {
        setLive(announceEdge(plan.edge, item.ref, label));
        return;
      }
      pendingFocus.current = { id: item.id, until: Date.now() + 2500 };
      keyLock.current = { items: ctx.items, until: Date.now() + 2000 };
      const release = (done: boolean) => {
        if (!done) keyLock.current = null;
      };
      if (plan.kind === 'reorder') void reorder(item, plan.rank, announcePosition(item.ref, plan.position, plan.total, label)).then(release);
      else {
        const target = columns.find((c) => c.key === plan.to)!;
        const skipped = Math.abs(shownColumns.findIndex((c) => c.key === plan.to) - shownColumns.findIndex((c) => c.cards.some((x) => x.id === item.id))) > 1;
        const announce = `${announcePosition(item.ref, plan.position, plan.total, target.label)}${skipped ? ` ${FOLD_SKIPPED}` : ''}`;
        const fromKey = columns.find((c) => c.cards.some((x) => x.id === item.id))?.key ?? null;
        const intent = statusLayout ? dropIntent({ state: item.state, columnId: fromKey }, target.key, statusLayout) : null;
        if (intent?.kind === 'transition') {
          const note = [skipped ? FOLD_SKIPPED : null, limitNote(target, item.id)].filter(Boolean).join(' ') || null;
          void statusDrop.start({ item, to: intent.to, stateLabels, column: { key: target.key, label: target.label }, fromColumnLabel: label, rawColumn: rawPlacement(item.id), rank: plan.rank, position: plan.position, total: plan.total, limitAsk: limitAskFor(target, item), note }).then(release);
        } else void place(item, target, plan.rank, announce).then(release);
      }
    } catch (err) {
      failure(err);
    }
  };

  /**
   * Pendant un glisser, défile automatiquement le tableau quand le pointeur approche de son bord gauche ou droit :
   * les colonnes hors écran restent atteignables (demande B-6). Plus le pointeur est près du bord, plus c'est rapide.
   */
  const autoScroll = (e: DragEvent<HTMLDivElement>) => {
    pointerY.current = e.clientY;
    const el = boardRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const r = el.getBoundingClientRect();
    const edge = Math.min(96, r.width / 4);
    if (e.clientX > r.right - edge) el.scrollLeft += 6 + Math.round((e.clientX - (r.right - edge)) / 3);
    else if (e.clientX < r.left + edge) el.scrollLeft -= 6 + Math.round((r.left + edge - e.clientX) / 3);
  };

  // Menu du tableau (modèle pur) : droits de clôture lus sans trace ; l'historique y est toujours, comme l'onglet « Historique ».
  const boardKeys = boardMenuEntries({
    status: ctx.project.status,
    canColumns: arrangeable,
    canFoldAll: !board.fallback && foldInfo.foldAllIds.length > 0,
    canUnfoldAll: !board.fallback && foldInfo.canUnfoldAll,
    copy,
    canLabels: !labels.limited && labels.state !== null && (labels.canCreate || labels.canManage),
    canArchive: !copy && archive.ready && !archive.limited && !archive.failed,
    canSelect: select.allowed && !select.active,
    canTemplates: !copy && templates.rights.read && templates.templates !== null,
    canAutomations: !copy && automations.ready && !automations.hidden,
    canRules: !copy && rulesUi.ready && !rulesUi.hidden,
    canCopyBoard: canCopyBoard,
    canSaveModel: canSaveModel,
    canPrint: !copy && shownColumns.some((c) => !c.provisional),
    canExportProject,
    canClose: pilot?.('projects.close') === true,
    canReopen: pilot?.('projects.reopen') === true,
  });
  // T5b : modèles de carte actifs et lisibles dont le type est dans ce tableau (« Ajouter une carte depuis un modèle… » n'est proposée que s'il y en a).
  const usableTemplates = (templates.templates ?? []).filter((t) => t.archivedAt === null && t.usable && view.typeKeys.includes(t.typeKey)).length;
  const onColumnEntry = (columnId: string, key: ColumnMenuKey) => {
    if (key === 'rename') menus.startRename(columnId);
    else if (key === 'addTop') menus.openTop(columnId);
    else if (key === 'archive') void archiveColumn(columnId);
    else if (key === 'intake') void setIntake(columnId);
    else if (key === 'fromTemplate') setTplOpen({ kind: 'create', columnKey: columnId });
    else if (key === 'insertLeft') setInsertAt({ anchorId: columnId, side: 'before' });
    else if (key === 'insertRight') setInsertAt({ anchorId: columnId, side: 'after' });
    else if (key === 'moveLeft') void moveByKey(columnId, -1);
    else if (key === 'moveRight') void moveByKey(columnId, 1);
    else if (key === 'fold') foldColumn(columnId);
    else if (key === 'copy') {
      setCopyError(null);
      sort.openCopy(columnId);
    } else if (key === 'sort') {
      setSortError(null);
      sort.openFor(columnId);
    }
    else if (key === 'archiveCards') setBulk({ kind: 'archive', columnId });
    else if (key === 'moveAll') setBulk({ kind: 'move', columnId });
    else if (key === 'selectAll') {
      const col = shownColumns.find((c) => c.key === columnId);
      select.chooseColumn(col?.shown.map((i) => i.id) ?? [], col?.label ?? '');
    }
    else setLimitFor(columnId);
  };
  const onBoardEntry = (key: BoardMenuKey) => {
    if (key === 'columns') setPanelOpen(true);
    else if (key === 'foldAll') {
      fold.foldMany(foldInfo.foldAllIds);
      setLive(ALL_FOLDED);
      focusUi('[data-testid="kanban-board-menu"]');
    } else if (key === 'unfoldAll') {
      fold.unfoldAll();
      setLive(ALL_UNFOLDED);
      focusUi('[data-testid="kanban-board-menu"]');
    }
    else if (key === 'labels') setLabelsProject(true);
    else if (key === 'archive') setArchiveOpen(true);
    else if (key === 'select') select.enter();
    else if (key === 'templates') setTplOpen({ kind: 'list' });
    else if (key === 'automations') setAutomationsOpen(true);
    else if (key === 'rules') setRulesOpen(true); // T12a : jamais la clôture du projet (la clé sans branche l'ouvrirait)
    else if (key === 'copyBoard') setBoardDialog('copy');
    else if (key === 'saveModel') setBoardDialog('model');
    else if (key === 'print') setBoardDialog('print');
    else if (key === 'exportProject') setBoardDialog('export');
    else if (key === 'history') ctx.showTab('history');
    else closure.start(key);
  };

  /** Rend le focus à un contrôle dès qu'il existe (au prochain rendu, 2 s au plus). */
  const focusUi = (selector: string) => {
    uiFocus.current = { selector, until: Date.now() + 2000 };
  };
  const headerSelector = (id: string) => `.kanban-col[data-column-id="${id}"] .kanban-col-header, .kanban-col[data-column-id="${id}"] [data-testid="kanban-fold-open"]`;
  const foldColumn = (id: string) => {
    const label = columns.find((c) => c.key === id)?.label ?? '';
    fold.fold(id);
    setLive(columnFolded(label));
    focusUi(`.kanban-col[data-column-id="${id}"] [data-testid="kanban-fold-open"]`);
  };
  const unfoldColumn = (id: string) => {
    const label = columns.find((c) => c.key === id)?.label ?? '';
    fold.unfold(id);
    setLive(columnUnfolded(label));
    focusUi(`.kanban-col[data-column-id="${id}"] .kanban-col-header`);
  };
  /** Unplaced : les cartes sans rangement du tableau (celles que la colonne des cartes nouvelles reçoit), comparées à l'état réel par le service. */
  const unplacedIds = (): string[] => {
    const known = new Set((board.board?.columns ?? []).map((c) => c.id));
    const placed = new Map((board.board?.placements ?? []).map((p) => [p.itemId, p.columnId]));
    return ctx.items
      .filter((i) => view.typeKeys.includes(i.typeKey) && !archive.archivedCards.has(i.id))
      .filter((i) => (statusLayout?.follows ? needsIntake({ ...statusLayout, raw: placed.get(i.id), state: i.state }) : !known.has(placed.get(i.id) ?? '')))
      .map((i) => i.id);
  };
  /**
   * Insère ou déplace une colonne (T6a) : le rang est calculé sur tous les rangs (`board-arrange.ts`), les écritures sont jouées dans l'ordre
   * (réglage de la colonne des cartes nouvelles, puis le geste). Rend la phrase d'un refus, ou `null` quand c'est écrit.
   */
  const arrangeColumns = async (action: ArrangeAction, opts: { focus?: boolean } = {}): Promise<string | null> => {
    if (arrangeBusy) return null;
    const all = board.board?.columns ?? [];
    const labelOf = (id: string) => all.find((c) => c.id === id)?.label ?? '';
    const plan = planArrangement({ all, visible: visibleBoard?.columns ?? [], chosen: archive.intakeId, unplaced: unplacedIds(), action });
    if (!plan.ok) {
      setLive(arrangeFailed(plan.message));
      toast.error(plan.message);
      return plan.message;
    }
    setArrangeBusy(true);
    let createdId: string | null = null;
    const known = new Set(all.map((c) => c.id));
    const result = await runArrangement(
      {
        intake: async (columnId, previousId, cardIds) => archive.setIntake(columnId, previousId, cardIds),
        rank: async (id, rank) => void (await call('board.updateColumn', { projectId: ctx.project.id, id, rank })),
        create: async (label, rank) => {
          const next = await call('board.createColumn', { projectId: ctx.project.id, viewKey: view.key, label, rank });
          createdId = next.columns.find((c) => !known.has(c.id))?.id ?? null;
          if (!createdId) throw new Error('La colonne ajoutée n’a pas été retrouvée.');
          return createdId;
        },
      },
      plan.steps,
    );
    setArrangeBusy(false);
    if (!result.ok) {
      const reason = result.error instanceof Error && result.error.message === COLUMN_RANK_OVERFLOW_MESSAGE ? result.error.message : toApiError(result.error).message;
      // La phrase dit l'état réel : quelle colonne reçoit maintenant les cartes nouvelles, et si la colonne créée est restée à la fin.
      const received = plan.keep ? intakeAfterSteps(plan.steps, result.done, createdId) : null;
      const labelNow = (id: string) => labelOf(id) || (action.kind === 'insert' && id === createdId ? action.label.trim() : '');
      let message = !plan.keep || received === null ? arrangeFailed(reason) : received === plan.keep ? arrangeFailedAfterIntake(labelOf(plan.keep), reason) : arrangeFailedIntakeMoved(labelNow(received), labelOf(plan.keep), reason);
      if (action.kind === 'insert' && createdId) message = `${message} ${insertedAtEnd(action.label.trim())}`;
      setLive(message);
      toast.error(message);
      return message;
    }
    const movedId = action.kind === 'move' ? action.id : createdId;
    const where = plan.after.map((id) => (id === CREATED ? (createdId ?? id) : id));
    const place = where.indexOf(movedId ?? '') + 1;
    const name = action.kind === 'move' ? labelOf(action.id) : action.label.trim();
    const first = action.kind === 'insert' ? columnInserted(name, action.side, labelOf(action.anchorId)) : columnPlace(name, place, where.length);
    setLive([first, plan.keep ? keptAsIntake(labelOf(plan.keep)) : null].filter(Boolean).join(' '));
    if (movedId && opts.focus !== false) focusUi(headerSelector(movedId));
    return null;
  };
  /** Déplace la colonne d'une place (menu ou clavier) ; au bord, une phrase le dit. Calculé sur l'ordre affiché à jour. */
  const moveNow = async (id: string, delta: -1 | 1): Promise<string | null> => {
    const target = neighbourPlacement(visibleIds, id, delta);
    if (!target) {
      setLive(delta < 0 ? NO_EDGE_LEFT : NO_EDGE_RIGHT);
      return null;
    }
    return arrangeColumns({ kind: 'move', id, anchorId: target.anchorId, side: target.side });
  };
  columnMoves.current.latest = { ids: visibleIds, busy: arrangeBusy, move: moveNow };
  /** Attend que le tableau ait relu l'ordre écrit (et que l'écran ne soit plus occupé), 5 s au plus. */
  const settled = (before: readonly string[]) =>
    new Promise<void>((resolve) => {
      const until = Date.now() + 5_000;
      const look = () => {
        const l = columnMoves.current.latest;
        const changed = !!l && (l.ids.length !== before.length || l.ids.some((x, i) => x !== before[i]));
        if ((changed && !l.busy) || Date.now() > until) resolve();
        else window.setTimeout(look, 16);
      };
      look();
    });
  const moveByKey = (id: string, delta: -1 | 1): Promise<void> => {
    const run = async () => {
      const l = columnMoves.current.latest;
      if (!l) return;
      const before = l.ids;
      const failed = await l.move(id, delta);
      // Déplacement écrit (et pas au bord) : le suivant attend l'ordre relu ; un échec ou le bord ne retient rien.
      if (failed === null && l.ids.indexOf(id) !== (delta < 0 ? 0 : l.ids.length - 1)) await settled(before);
    };
    const next = columnMoves.current.queue.then(run, run);
    columnMoves.current.queue = next.catch(() => undefined);
    return next;
  };
  // Glisser une colonne : l'index est celui parmi les autres colonnes visibles ; déposée à sa place, rien n'est écrit.
  dropColumn.current = (id, index) => {
    if (!canRangeColumns) return;
    const others = visibleIds.filter((x) => x !== id);
    if (index === visibleIds.indexOf(id)) return;
    const anchorId = index < others.length ? others[index]! : others[others.length - 1]!;
    void arrangeColumns({ kind: 'move', id, anchorId, side: index < others.length ? 'before' : 'after' });
  };
  /** Prise de glisser et clavier de l'en-tête (ou de la bande) d'une colonne. */
  const columnKeys = (id: string) => (e: KeyboardEvent<HTMLElement>) => {
    if (!canRangeColumns || menus.renaming !== null) return;
    const delta = columnArrowKey(e);
    if (delta === 0) return;
    if (e.currentTarget.tagName === 'HEADER' && e.target !== e.currentTarget) return;
    e.preventDefault();
    void moveByKey(id, delta);
  };

  /** Archive la carte ; le focus passe à la carte suivante, sinon à la précédente, sinon au « Menu » de la colonne ; « Annuler » la restaure à sa place. */
  const archiveCard = async (item: Item, column: { key: string; shown: Item[] }) => {
    const at = column.shown.findIndex((c) => c.id === item.id);
    const neighbour = column.shown[at + 1] ?? column.shown[at - 1];
    setArchiveBusy(item.id);
    try {
      await archive.archive([item.id]);
      setUndo({ ids: [item.id], id: item.id, ref: item.ref, title: item.title });
      setLive(`${item.ref} archivée.`);
      // kanban-focus R3 : la voisine ne reprend pas le focus que la personne a mis sur une autre carte pendant l'archivage.
      if (neighbour) claimFocus(neighbour.id, item.id);
      else menus.closeTop(column.key);
    } catch (e) {
      const message = archiveFailed(item.ref, toApiError(e).message);
      setLive(message);
      toast.error(message);
    } finally {
      setArchiveBusy(null);
    }
  };
  const undoArchive = async () => {
    if (!undo) return;
    setArchiveBusy(undo.id);
    try {
      await archive.restore(undo.ids.map((itemId) => ({ itemId, columnId: null })));
      pendingFocus.current = { id: undo.ids[0]!, until: Date.now() + 2500 };
      // Le bouton « Annuler » a le focus tant que le message est affiché : si un rendu passe avant son retrait, le focus en attente est
      // abandonné. On le rend donc aussi explicitement, par petites reprises, dès que la carte restaurée est dans le tableau.
      focusCardSoon(undo.ids[0]!);
      setLive(undo.many ? cardsRestoredAnnouncement(undo.many.count) : `${undo.ref} restaurée.`);
      setUndo(null);
    } catch (e) {
      const message = restoreFailed(undo.many ? `${undo.many.count} cartes` : undo.ref, toApiError(e).message);
      setLive(message);
      toast.error(message);
    } finally {
      setArchiveBusy(null);
    }
  };
  /** Archive la colonne avec ses cartes ; le focus passe au menu de la colonne voisine (celle d'après, sinon celle d'avant). */
  const archiveColumn = async (columnId: string) => {
    const at = columns.findIndex((c) => c.key === columnId);
    const label = columns[at]?.label ?? '';
    const neighbour = columns[at + 1] ?? columns[at - 1];
    try {
      await archive.archiveColumn(columnId);
      setLive(columnArchivedAnnouncement(label));
      if (neighbour) menus.closeTop(neighbour.key);
    } catch (e) {
      const message = archiveColumnFailed(label, toApiError(e).message);
      setLive(message);
      toast.error(message);
    }
  };
  /**
   * Choisit la colonne des cartes nouvelles. Les cartes qui n'avaient pas de rangement sont rangées, par la même opération, dans l'ancienne
   * colonne d'accueil : aucune carte ne change de place à l'écran. La liste vient de l'état lu (comparée à l'état réel par le service).
   */
  const setIntake = async (columnId: string) => {
    const label = columns.find((c) => c.key === columnId)?.label ?? '';
    // l3-6 : la même liste que `unplacedIds` (en « Oui », les cartes sans colonne-statut visible : `needsIntake`, comme le service).
    const unplaced = unplacedIds();
    if (unplaced.length > 500) {
      const message = intakeFailed(label, intakeTooMany(unplaced.length));
      setLive(message);
      toast.error(message);
      return;
    }
    try {
      await archive.setIntake(columnId, intakeKey, unplaced);
      setLive(intakeSetAnnouncement(label));
      menus.closeTop(columnId);
    } catch (e) {
      const message = intakeFailed(label, toApiError(e).message);
      setLive(message);
      toast.error(message);
    }
  };
  /** Rend le focus au bouton d'ouverture d'une carte dès qu'elle est affichée (reprises de 50 ms, 2 s au plus ; le focus n'est pas volé à un autre contrôle choisi entre-temps). */
  const focusCardSoon = (id: string) => {
    let tries = 0;
    const attempt = () => {
      const button = boardRef.current?.querySelector<HTMLElement>(`.kanban-card[data-item-id="${id}"] .kanban-card-open`);
      const active = document.activeElement;
      const free = !active || active === document.body || !active.isConnected || active.closest('[data-testid="kanban-archive-bar"]') !== null || active.closest('.kanban-card') !== null;
      if (button && free) {
        button.focus();
        if (document.activeElement === button) return;
      }
      if (++tries < 40 && (button === null || button === undefined || free)) window.setTimeout(attempt, 50);
    };
    window.setTimeout(attempt, 0);
  };
  /** Rend le focus au menu de la colonne d'où la fenêtre est partie (l'entrée du menu a disparu à la fermeture du menu). */
  const focusColumnMenu = (columnId: string) =>
    window.setTimeout(() => wrapRef.current?.querySelector<HTMLElement>(`.kanban-col[data-column-id="${columnId}"] [data-testid="kanban-col-menu"]`)?.focus(), 0);
  const closeBulk = () => {
    const id = bulk?.columnId;
    setBulk(null);
    if (id) focusColumnMenu(id);
  };
  /** Archive toutes les cartes de la colonne (liste comparée à l'état réel par le service) ; « Annuler » les restaure toutes à leur place. */
  const confirmArchiveAll = async (col: DoneColumn) => {
    if (!columnAll.archiveAll) return;
    const ids = col.cards.map((c) => c.id);
    setBulkBusy(true);
    try {
      await archive.archiveColumnCards(col.key, ids);
      setUndo({ ids, id: col.key, ref: '', title: '', many: { count: ids.length, column: col.label } });
      setLive(cardsArchivedAnnouncement(ids.length, col.label));
    } catch (e) {
      const message = archiveAllFailed(col.label, toApiError(e).message);
      setLive(message);
      toast.error(message);
    } finally {
      setBulkBusy(false);
      closeBulk();
    }
  };
  /** Déplace toutes les cartes de la colonne à la fin de la colonne d'arrivée, dans l'ordre d'avant (places absolues) ; aucune étape n'est touchée. */
  const confirmMoveAll = async (from: DoneColumn, toKey: string) => {
    const to = columns.find((c) => c.key === toKey);
    if (!to) return;
    if (!columnAll.moveAll) return;
    setBulkBusy(true);
    try {
      const last = [...to.cards].reverse().find((c) => !!c.rank)?.rank ?? null;
      const ranks = ranksToAppend(last, from.cards.length);
      await archive.moveAllCards(from.key, to.key, from.cards.map((c, i) => ({ itemId: c.id, rank: ranks[i]! })));
      // l3-6 : en « Oui », vers une colonne-statut, une carte d'un autre statut est rangée mais reste affichée dans la colonne de son statut.
      const { moved, kept } = groupedMoveSplit(from.cards, to.key, statusLayout);
      setLive([moved > 0 ? cardsMovedAnnouncement(moved, from.label, to.label) : null, kept > 0 ? groupedKept(kept, to.label) : null].filter(Boolean).join(' '));
    } catch (e) {
      const message = moveAllFailed(from.label, e instanceof Error && e.message === RANK_OVERFLOW_MESSAGE ? RANK_OVERFLOW_MESSAGE : toApiError(e).message);
      setLive(message);
      toast.error(message);
    } finally {
      setBulkBusy(false);
      closeBulk();
    }
  };
  const closeSort = () => {
    const id = sort.columnId;
    sort.close();
    setSortError(null);
    if (id) focusColumnMenu(id);
  };
  /** Trie la colonne : relit la colonne entière (filtre ignoré), calcule l'ordre, envoie des rangs absolus ; propose « Annuler ». */
  const confirmSort = async (col: DoneColumn, kind: SortKind) => {
    setSortBusy(true);
    setSortError(null);
    try {
      const cards = await readColumn(ctx.project.id, view.key, col.key, def, view.typeKeys, archive);
      const plan = planSort(cards, kind);
      if (!plan.ok) throw new Error(plan.message);
      if (plan.same) {
        setLive(SORT_ALREADY);
        closeSort();
        return;
      }
      await call('board.sortColumn', { projectId: ctx.project.id, viewKey: view.key, columnId: col.key, criterion: kind, cards: plan.cards });
      sort.setUndo({ columnId: col.key, label: col.label, criterion: kind, before: plan.before });
      setLive(sortedAnnouncement(col.label, kind));
      closeSort();
    } catch (e) {
      const reason = e instanceof Error && !(e as { code?: unknown }).code ? e.message : toApiError(e).message;
      const message = sortFailed(col.label, reason);
      setSortError(message);
      setLive(message);
      toast.error(message);
    } finally {
      setSortBusy(false);
    }
  };
  const closeCopy = () => {
    const id = sort.copyId;
    sort.closeCopy();
    setCopyError(null);
    if (id) focusColumnMenu(id);
  };
  /** Copie la colonne, avec ou sans ses cartes, en entier ou pas du tout (`column-copy-run.ts`, DATA-01, D-351). */
  const confirmCopy = async (col: DoneColumn, choice: { name: string; withCards: boolean }) => {
    if (!columnAll.copy) return;
    setCopyBusy(true);
    setCopyError(null);
    let newId: string | null = null;
    try {
      const rank = rankAfterSource(board.board?.columns ?? [], col.key);
      if (!rank.ok) throw new Error(rank.message);
      const cards = choice.withCards ? col.cards.map((item) => ({ item, type: def.objectTypes.find((t) => t.key === item.typeKey)!, rank: item.rank })) : [];
      const base: CopyCall = (m, p) => (call as (m: string, p: unknown) => Promise<unknown>)(m, p);
      const result = await copyColumn(base, withBatch as unknown as Atomic<CopyCall>, { projectId: ctx.project.id, viewKey: view.key, sourceId: col.key, label: choice.name, rank: rank.rank, cards, rights: copyRights.rights });
      newId = result.id;
      const text = choice.withCards ? `${columnCopied(col.label, choice.name)} ${copiedMessage(result.results.length, cards.length)}` : columnCopied(col.label, choice.name);
      setLive(text);
      focusUi(`.kanban-col[data-column-id="${newId}"] .kanban-col-header`);
      sort.closeCopy();
      setCopyError(null);
    } catch (e) {
      const reason = e instanceof Error && !(e as { code?: unknown }).code ? e.message : toApiError(e).message;
      const message = columnCopyFailed(reason);
      setCopyError(message);
      setLive(message);
      toast.error(message);
    } finally {
      setCopyBusy(false);
    }
  };
  /** « Annuler » : relit la colonne, ne remet que les cartes qui y sont encore (anciens rangs), et dit les autres. */
  const undoSort = async () => {
    const u = sort.undo;
    if (!u) return;
    setSortBusy(true);
    try {
      const now = await readColumn(ctx.project.id, view.key, u.columnId, def, view.typeKeys, archive);
      const plan = planRestore(u.before, now);
      if (!plan.ok) throw new Error(plan.message);
      await call('board.sortColumn', { projectId: ctx.project.id, viewKey: view.key, columnId: u.columnId, criterion: 'restore', cards: plan.cards });
      setLive(undoDone(u.label, plan.skipped));
      sort.setUndo(null);
      focusColumnMenu(u.columnId);
    } catch (e) {
      const message = undoFailed(e instanceof Error && !(e as { code?: unknown }).code ? e.message : toApiError(e).message);
      setLive(message);
      toast.error(message);
    } finally {
      setSortBusy(false);
    }
  };
  const closeArchivePanel = () => {
    setArchiveOpen(false);
    window.setTimeout(() => wrapRef.current?.querySelector<HTMLElement>('[data-testid="kanban-board-menu"]')?.focus(), 0);
  };
  /** Limite de la colonne d'arrivée d'une carte restaurée : signalée, jamais un refus. */
  const restoredLimitNote = (itemId: string, columnId: string | null): string | null => {
    const key = columnId ?? archive.cards.find((c) => c.itemId === itemId)?.columnId ?? intakeKey ?? columns[0]?.key;
    return limitNote(columns.find((c) => c.key === key), itemId);
  };

  return (
    <div
      className="kanban-wrap"
      ref={wrapRef}
      data-filter-frame=""
      {...filterKeys.frameProps}
      onFocus={(e) => {
        // kanban-focus (CH-363) : la personne place le focus sur une autre carte ; le focus en attente du geste précédent est abandonné,
        // sinon le prochain rendu le rendrait à l'ancienne carte et la touche suivante partirait d'elle.
        const pending = pendingFocus.current;
        const target = cardIdOf(e.target);
        if (pending && target !== null && target !== pending.id) pendingFocus.current = null;
      }}
      onKeyDown={(e) => {
        // Les touches « f » et « x » du filtre (TL3) restent servies : mon gestionnaire s'ajoute au sien, il ne le remplace pas.
        filterKeys.frameProps.onKeyDown(e);
        // Échap quitte le mode « Choisir des cartes », sauf si une fenêtre est ouverte ou si un champ de saisie a le focus (ils gardent la main).
        if (e.key !== 'Escape' || !select.active || select.busy || e.defaultPrevented || document.querySelector('[role="dialog"]')) return;
        const target = e.target as HTMLElement;
        if (target.closest('[role="menu"]') || (target.matches('input, textarea, select') && !target.matches('input[type="checkbox"]'))) return;
        e.preventDefault();
        select.leave();
      }}
    >
      <ExportScopePublisher projectId={ctx.project.id} viewKey={view.key} scope={exportScope} />
      <KanbanModeNote
        steps={workflow !== null}
        methodName={ctx.method.definition.name}
        limited={board.fallback}
        {...(statusLayout
          ? {
              follow: {
                mode: followMode(board.board?.statusChoice),
                canChange: board.canChooseStatus && !moveLocked && !copy,
                noStatusColumn: statusEligibilityHere === 'no-status-column',
                onChange: () => {
                  statusChoice.clearError();
                  setStatusDialog(true);
                },
              },
            }
          : {})}
        menu={<KanbanBoardMenu keys={boardKeys} status={ctx.project.status} copy={copy} onSelect={onBoardEntry} archivedCount={archive.cards.length + archive.columns.length} rulesPaused={rulesUi.state?.paused === true} />} />
      {statusDrop.dialog && <KanbanTransitionDialog key={`${statusDrop.dialog.cardRef}:${statusDrop.dialog.kind}`} {...statusDrop.dialog} />}
      {statusDialog && statusLayout && (
        <KanbanStatusDialog
          current={followMode(board.board?.statusChoice) === 'oui'}
          previewYes={statusPreview(true)}
          previewNo={statusPreview(false)}
          busy={statusChoice.busy}
          error={statusChoice.error}
          onConfirm={(follows) =>
            void statusChoice.set(follows).then((ok) => {
              if (ok) setStatusDialog(false);
            })
          }
          onClose={() => setStatusDialog(false)}
        />
      )}
      <KanbanFilterBar shared what="cartes" me={me} keys={filterKeys.keys} filter={filter} onChange={setFilter} labels={labels.limited ? null : (labels.state?.labels ?? null)} people={peopleIn(items, filterEnv.personOf)} hidden={hiddenCards} doneInfo={boxCards > 0 && !done.limited ? { done: doneIds.size, total: boxCards } : null} />
      {dueRangesOf(filter).includes('late') && info.mode === 'free' ? (
        <p className="muted small" data-testid="kanban-date-passed-note">
          {DATE_PASSED_FILTER_NOTE}
        </p>
      ) : null}
      {!copy && readsEach === false && (
        <p className="small muted" role="note" data-testid="kanban-partial-read">
          {BOARD_PARTIAL_READ}
        </p>
      )}
      {labels.limited && (
        <p className="kanban-labels-limited small muted" data-testid="kanban-labels-limited">
          {LABELS_LIMITED}
        </p>
      )}
      {(select.active || select.undo) && (
        <KanbanSelectionLayer
          projectId={ctx.project.id}
          viewKey={view.key}
          def={def}
          select={select}
          selected={selected}
          columns={columns}
          placement={{
            viewKey: view.key,
            columns: board.board?.columns ?? [],
            placements: board.board?.placements ?? [],
            limits: (board.board?.limits ?? []).map((l) => ({ columnKey: l.columnKey, limit: l.limit })),
            archivedColumnIds: archive.archivedColumns,
            archivedCardIds: archive.archivedCards,
            intakeId: archive.intakeId,
            items,
            doneIds,
          }}
          labels={labels}
          rights={selectRights}
          canArchive={archive.canWrite}
          copyRights={copyRights}
          guard={guard}
          hiddenByFilter={(item) => filtering && !matchesFilter(item, filter, filterEnv)}
          archiveMany={archive.archive}
          restoreMany={(ids) => archive.restore(ids.map((itemId) => ({ itemId, columnId: null })))}
          say={setLive}
        />
      )}
      {sort.undo && <KanbanSortBar text={sortBarText(sort.undo.label, sort.undo.criterion)} undoName={undoSortName(sort.undo.label)} busy={sortBusy} onUndo={() => void undoSort()} onClose={() => sort.setUndo(null)} closeName={SORT_BAR_CLOSE} undoLabel={SORT_UNDO} />}
      {undo && <ArchiveUndoBar itemRef={undo.ref} title={undo.title} busy={archiveBusy === undo.id} onUndo={() => void undoArchive()} onClose={() => setUndo(null)} {...(undo.many ? { many: undo.many } : {})} />}
      <div
        className="view kanban"
        data-view={view.key}
        data-board-mode="free"
        ref={boardRef}
        {...(foldedNow.size > 0
          ? { style: { gridTemplateColumns: shownColumns.map((c) => (foldedNow.has(c.key) ? FOLDED_TRACK : OPEN_TRACK)).join(' ') } }
          : {})}
        onDragOver={(e) => {
          autoScroll(e);
          columnDrag.boardProps.onDragOver(e);
        }}
        onDragLeave={columnDrag.boardProps.onDragLeave}
        onDrop={columnDrag.boardProps.onDrop}
      >
        <span id="kanban-col-hint" className="sr-only">
          {HEADER_HINT}
        </span>
        {shownColumns.map((col, index) => {
          if (foldedNow.has(col.key)) {
            return (
              <KanbanFoldedColumn
                key={col.key}
                columnId={col.key}
                label={col.label}
                cards={col.cards.length}
                limit={col.limit ?? null}
                counted={countedIn(col)}
                done={doneIn(col)}
                className={`${columnDrag.dragging === col.key ? 'col-dragging' : ''} ${col.category ? `cat-${col.category}` : ''}`}
                dropSpot={columnDrag.spotOf(col.key)}
                onUnfold={() => unfoldColumn(col.key)}
                onKeyDown={columnKeys(col.key)}
                dragProps={columnDrag.gripProps(col.key, canRangeColumns)}
              />
            );
          }
          const lineAt = drop && drop.state === col.key && dragging ? drop.index : null;
          const others = col.shown.filter((c) => c.id !== dragging);
          let seen = 0;
          // Entrées du menu de la colonne (modèle pur) : ajouter en tête exige de créer puis de placer, droits lus sans trace.
          const menuKeys = columnMenuEntries({
            provisional: col.provisional === true,
            locked: moveLocked,
            canRename: menuRights.rename,
            canAddTop: menuRights.create && (col.key === (intakeKey ?? columns[0]?.key) ? menuRights.reorder : menuRights.place) && createHere(col.key),
            canLimit: board.canLimit,
            canArchive: archive.canColumns && !moveLocked && !board.fallback && !col.provisional && columns.length > 1 && col.key !== intakeKey,
            canArchiveCards: columnAll.archiveAll && !moveLocked && !board.fallback && !col.provisional && col.cards.length > 0,
            canIntake: archive.canIntake && !moveLocked && !board.fallback && !col.provisional,
            canSelectAll: select.active && !col.provisional && col.shown.length > 0,
            canFromTemplate: !moveLocked && usableTemplates > 0 && templates.rights.create && !col.provisional && (col.key === (intakeKey ?? columns[0]?.key) || templates.rights.place) && createHere(col.key),
            canMoveAll: columnAll.moveAll && !moveLocked && !board.fallback && !col.provisional && col.cards.length > 0 && columns.length > 1,
            canInsert: canRangeColumns && !col.provisional && allColumnCount < BOARD_MAX_COLUMNS,
            canMoveLeft: canRangeColumns && !col.provisional && index > 0,
            canMoveRight: canRangeColumns && !col.provisional && index < shownColumns.length - 1,
            canFold: !board.fallback && !col.provisional && foldInfo.canFold(col.key),
            canCopy: columnAll.copy && !moveLocked && !board.fallback && !col.provisional && allColumnCount < BOARD_MAX_COLUMNS,
            canSort: sortRight && !moveLocked && !board.fallback && !col.provisional && col.cards.length > 1,
          });
          // Propriétés communes de l'ajout en bas et de l'ajout en tête : mêmes règles (type, champ obligatoire, limite, refus dits).
          const quickAddShared = {
            ctx,
            view,
            state: col.key,
            stateLabel: col.label,
            // l3-6 : en « Oui », une carte créée dans une colonne libre d'accueil y est rangée (sans rangement, elle irait dans la colonne de son statut).
            ...(!board.fallback && !col.provisional ? { place: { columnId: col.key, first: col.key === (intakeKey ?? columns[0]!.key) && !(statusLayout?.follows && stateOfColumn(statusLayout, col.key) === null) } } : {}),
            ...(col.limit !== undefined && addWouldExceed(countedIn(col), col.limit, false)
              ? { confirmBefore: (title: string) => guard.ask(limitSentenceFor(col, { ref: `la carte « ${title} »` })!) }
              : {}),
            // T5b, collage : la limite est dite dans l'aperçu (une seule fenêtre) et le filtre actif masque-t-il les cartes créées.
            ...(col.limit !== undefined ? { limitCounts: { counted: countedIn(col), limit: col.limit } } : {}),
            countHidden: (created: Item[]) => (filtering ? created.filter((c) => !matchesFilter(c, filter, filterEnv)).length : 0),
            onCreated: (created: Item, placed: boolean) => {
              const hiddenNote = filtering && !matchesFilter(created, filter, filterEnv) ? addedButHidden(created.ref) : null;
              say(hiddenNote, placed ? limitNote(col, created.id) : null);
            },
          };
          return (
            <section
              key={col.key}
              className={`kanban-col ${over === col.key ? 'drop-target' : ''}${col.category ? ` cat-${col.category}` : ''}${columnDrag.dragging === col.key ? ' col-dragging' : ''}${columnDrag.spotOf(col.key) ? ` col-drop-${columnDrag.spotOf(col.key)}` : ''}`}
              aria-label={`Colonne ${col.label}`}
              aria-describedby={`kanban-position-${col.key}`}
              data-column-id={col.key}
              onDragOver={(e) => onDragOverColumn(e, col.key)}
              onDragLeave={(e) => {
                if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
                setOver((o) => (o === col.key ? null : o));
                setDrop((d) => (d && d.state === col.key ? null : d));
              }}
              onDrop={(e) => onDrop(e, col.key)}
            >
              <span id={`kanban-position-${col.key}`} className="sr-only">
                {columnPosition(index + 1, shownColumns.length)}
              </span>
              <KanbanColumnHeader
                label={col.label}
                count={col.shown.length}
                total={col.cards.length}
                done={doneIn(col)}
                limit={col.limit ?? null}
                provisional={col.provisional === true && board.canLimit}
                {...(!board.fallback && !col.provisional && visibleIds.length > 0
                  ? {
                      grip: {
                        ...columnDrag.gripProps(col.key, canRangeColumns && menus.renaming === null),
                        role: 'group',
                        tabIndex: 0,
                        'aria-label': headerName(col.label, index + 1, shownColumns.length),
                        'aria-describedby': 'kanban-col-hint',
                        onKeyDown: columnKeys(col.key),
                      },
                    }
                  : {})}
                {...(menuKeys.includes('rename')
                  ? { title: <KanbanColumnTitle projectId={ctx.project.id} columnId={col.key} label={col.label} editing={menus.renaming === col.key} canRename onStart={() => menus.startRename(col.key)} onDone={() => menus.endRename(col.key)} /> }
                  : {})}
                {...(menuKeys.length > 0
                  ? { menu: <KanbanColumnMenu label={col.label} keys={menuKeys} onSelect={(key) => onColumnEntry(col.key, key)} disabled={col.key === intakeKey ? { intake: INTAKE_ALREADY } : {}} /> }
                  : {})}
              />
              {menus.topFor === col.key && <KanbanQuickAdd {...quickAddShared} at="top" open onClose={() => menus.closeTop(col.key)} rankAtTop={() => rankForIndex(col.cards, 0)} readOnly={moveLocked} />}
              <ul className="kanban-cards">
                {col.shown.map((i) => {
                  // Trait d'insertion : porté par la carte voisine (avant elle, ou après la dernière), sans rien ajouter à la mise en page.
                  const rank = i.id === dragging ? -1 : seen++;
                  const dropSpot = lineAt === null || rank < 0 ? undefined : rank === lineAt ? 'before' : rank === others.length - 1 && lineAt >= others.length ? 'after' : undefined;
                  return (
                    <KanbanCard
                      key={i.id}
                      item={i}
                      def={def}
                      stateLabels={stateLabels}
                      dragging={dragging === i.id}
                      overdue={late.has(i.id)}
                      datePassed={datePassed.has(i.id)}
                      dropSpot={dropSpot}
                      readOnly={moveLocked}
                      computedKeys={computedDefs.map((c) => c.key)}
                      computed={computed.data}
                      onOpen={() => ctx.openItem(i.id)}
                      onDragStart={(e) => {
                        if (readOnly) return;
                        e.dataTransfer.setData('text/plain', i.id);
                        e.dataTransfer.effectAllowed = 'move';
                        setDragging(i.id);
                      }}
                      onDragEnd={() => {
                        pointerY.current = null;
                        setDragging(null);
                        setDrop(null);
                        setOver(null);
                      }}
                      onKeyDown={(e) => onCardKey(e, i)}
                      labels={labels.labelsOf(i.id)}
                      onLabels={labels.canAttach || labels.canCreate || labels.canManage ? () => setLabelsFor(i) : undefined}
                      counts={cardCounts.of(i.id)}
                      done={doneFor(i)}
                      archive={archive.canWrite && !moveLocked ? { busy: archiveBusy === i.id, onArchive: () => void archiveCard(i, col) } : undefined}
                      choice={select.active ? { checked: selected.includes(i.id), onChange: () => select.toggle(i.id) } : undefined}
                    />
                  );
                })}
              </ul>
              <KanbanQuickAdd {...quickAddShared} readOnly={readOnly || (board.fallback && index > 0) || !createHere(col.key)} />
            </section>
          );
        })}
        {board.canArrange && (
          <KanbanAddColumn
            projectId={ctx.project.id}
            viewKey={view.key}
            columns={visibleBoard?.columns ?? []}
            allColumns={board.board?.columns ?? []}
            provisional={columns[0]?.provisional === true}
            stepNames={stepColumnNames(workflow)}
            onStarted={() => (startFocus.current = true)}
          />
        )}
        {panelOpen && arrangeable && (
          <KanbanColumnsPanel
            projectId={ctx.project.id}
            viewKey={view.key}
            columns={visibleBoard?.columns ?? []}
            placements={shownPlacements(items, visibleBoard?.placements ?? [], statusLayout)}
            allColumns={board.board?.columns ?? []}
            onMove={async (id, delta) => {
              const target = neighbourPlacement(visibleIds, id, delta);
              if (!target) return false;
              return (await arrangeColumns({ kind: 'move', id, anchorId: target.anchorId, side: target.side }, { focus: false })) === null;
            }}
            items={items}
            intakeId={intakeKey}
            {...(archive.canColumns ? { onArchive: archive.archiveColumn } : {})}
            onClose={() => setPanelOpen(false)}
          />
        )}
        {limitFor !== null && columns.some((c) => c.key === limitFor) && (
          <KanbanLimitDialog
            projectId={ctx.project.id}
            viewKey={view.key}
            columnKey={limitFor}
            label={columns.find((c) => c.key === limitFor)!.label}
            current={columns.find((c) => c.key === limitFor)!.limit ?? null}
            cards={countedIn(columns.find((c) => c.key === limitFor)!)}
            notCounted={doneIn(columns.find((c) => c.key === limitFor)!)}
            onClose={() => setLimitFor(null)}
            onState={() => board.reload()}
          />
        )}
        {(labelsFor || labelsProject) && labels.state && (
          <KanbanLabelsDialog
            {...(labelsFor ? { item: { id: labelsFor.id, ref: labelsFor.ref } } : {})}
            projectId={ctx.project.id}
            state={labels.state}
            access={{ canCreate: labels.canCreate, canAttach: labels.canAttach, canManage: labels.canManage }}
            onClose={() => {
              // La carte de la fenêtre peut être sortie du filtre par la pose : sa pastille n'existe plus, le focus va au bouton « Filtrer ».
              const gone = labelsFor !== null && filtering && !matchesFilter(labelsFor, filter, filterEnv);
              setLabelsFor(null);
              setLabelsProject(false);
              if (gone) setTimeout(() => wrapRef.current?.querySelector<HTMLElement>('.kanban-filter-open')?.focus(), 0);
            }}
            onState={onLabelsState}
            onAnnounce={onLabelsAnnounce}
          />
        )}
        {archiveOpen && !archive.limited && (
          <ArchivePanel
            cards={archive.cards}
            items={ctx.items}
            columns={[...(visibleBoard?.columns ?? [])].sort((a, b) => (a.id === intakeKey ? -1 : b.id === intakeKey ? 1 : 0)).map((c) => ({ id: c.id, label: c.label }))}
            allColumns={(board.board?.columns ?? []).map((c) => ({ id: c.id, label: c.label }))}
            archivedColumns={archive.columns}
            canRestoreColumns={archive.canColumns}
            onRestoreColumn={archive.restoreColumn}
            ready={archive.ready}
            failed={archive.failed}
            canRestore={archive.canWrite}
            readOnly={readOnly}
            onRestore={archive.restore}
            limitNote={restoredLimitNote}
            onClose={closeArchivePanel}
          />
        )}
        {bulk?.kind === 'archive' && columns.some((c) => c.key === bulk.columnId) && (
          <ArchiveAllDialog
            label={columns.find((c) => c.key === bulk.columnId)!.label}
            count={columns.find((c) => c.key === bulk.columnId)!.cards.length}
            busy={bulkBusy}
            onConfirm={() => void confirmArchiveAll(columns.find((c) => c.key === bulk.columnId)!)}
            onClose={closeBulk}
          />
        )}
        {bulk?.kind === 'move' && columns.some((c) => c.key === bulk.columnId) && (
          <MoveAllDialog
            label={columns.find((c) => c.key === bulk.columnId)!.label}
            count={columns.find((c) => c.key === bulk.columnId)!.cards.length}
            counted={countedIn(columns.find((c) => c.key === bulk.columnId)!)}
            destinations={columns.filter((c) => c.key !== bulk.columnId && !c.provisional).map((c) => ({ id: c.key, label: c.label, counted: countedIn(c), limit: c.limit }))}
            busy={bulkBusy}
            onConfirm={(toKey) => void confirmMoveAll(columns.find((c) => c.key === bulk.columnId)!, toKey)}
            onClose={closeBulk}
          />
        )}
        {sort.columnId !== null && columns.some((c) => c.key === sort.columnId) && (
          <KanbanSortDialog
            label={columns.find((c) => c.key === sort.columnId)!.label}
            cards={columns.find((c) => c.key === sort.columnId)!.cards.map((i) => ({ id: i.id, ref: i.ref, typeKey: i.typeKey, title: i.title, createdAt: i.createdAt, due: roleDate(findType(def, i.typeKey), i.fields, 'due', 'date') }))}
            filtering={filtering}
            busy={sortBusy}
            error={sortError}
            onConfirm={(kind) => void confirmSort(columns.find((c) => c.key === sort.columnId)!, kind)}
            onClose={closeSort}
          />
        )}
        {sort.copyId !== null && columns.some((c) => c.key === sort.copyId) && (
          <KanbanCopyColumnDialog
            label={columns.find((c) => c.key === sort.copyId)!.label}
            cardCount={columns.find((c) => c.key === sort.copyId)!.cards.length}
            canCopyCards={copyRights.create}
            filtering={filtering}
            busy={copyBusy}
            error={copyError}
            onConfirm={(choice) => void confirmCopy(columns.find((c) => c.key === sort.copyId)!, choice)}
            onClose={closeCopy}
          />
        )}
        {insertAt !== null && columns.some((c) => c.key === insertAt.anchorId) && (
          <InsertColumnDialog
            side={insertAt.side}
            anchorLabel={columns.find((c) => c.key === insertAt.anchorId)!.label}
            busy={arrangeBusy}
            onClose={() => setInsertAt(null)}
            onSubmit={async (name) => {
              const refused = await arrangeColumns({ kind: 'insert', label: name, anchorId: insertAt.anchorId, side: insertAt.side });
              if (refused === null) setInsertAt(null);
              return refused;
            }}
          />
        )}
        <ClosureEntryDialogs ctx={ctx} entry={closure} />
        {boardDialog === 'copy' && <KanbanCopyBoardDialog project={ctx.project} view={view} types={def.objectTypes} cardCount={columns.reduce((n, c) => n + c.cards.length, 0)} onClose={() => { setBoardDialog(null); focusUi('[data-testid="kanban-board-menu"]'); }} onOpen={(id) => navigate({ kind: 'project', projectId: id, tab: 'view:kanban' })} />}
        {boardDialog === 'model' && <KanbanModelDialog project={ctx.project} view={view} types={def.objectTypes} cardCount={columns.reduce((n, c) => n + c.cards.length, 0)} onClose={() => { setBoardDialog(null); focusUi('[data-testid="kanban-board-menu"]'); }} />}
        {boardDialog === 'print' && (
          <KanbanPrintDialog
            project={ctx.project}
            view={view}
            columns={shownColumns.filter((c) => !c.provisional).map((c) => ({ label: c.label, ids: c.shown.map((i) => i.id) }))}
            hiddenCount={hiddenCards}
            onClose={() => { setBoardDialog(null); focusUi('[data-testid="kanban-board-menu"]'); }}
          />
        )}
        {boardDialog === 'export' && (
          <Modal title={EXPORT_TITLE} onClose={() => { setBoardDialog(null); focusUi('[data-testid="kanban-board-menu"]'); }} footer={<Button onClick={() => { setBoardDialog(null); focusUi('[data-testid="kanban-board-menu"]'); }}>{EXPORT_CLOSE}</Button>}>
            <ExportProjectPanel projectId={ctx.project.id} projectName={ctx.project.name} focusSubmit />
          </Modal>
        )}
        {rulesOpen && <KanbanRulesDialog ui={rulesUi} onClose={() => { setRulesOpen(false); focusUi('[data-testid="kanban-board-menu"]'); }} />}
        {automationsOpen && <AutomationsDialog ui={automations} onClose={() => setAutomationsOpen(false)} editorBoard={automations.board} />}
        <KanbanTemplateLayer
          open={tplOpen}
          onClose={() => setTplOpen(null)}
          state={templates}
          def={def}
          view={view}
          projectId={ctx.project.id}
          locked={moveLocked}
          columnInfo={(key) => {
            const col = columns.find((c) => c.key === key);
            if (!col) return null;
            const counted = countedIn(col as DoneColumn);
            return { label: col.label, first: key === (intakeKey ?? columns[0]?.key), limitNote: col.limit !== undefined && addWouldExceed(counted, col.limit, false) ? fromTemplateLimit(col.label, counted, col.limit) : null };
          }}
          hiddenByFilter={(item) => filtering && !matchesFilter(item, filter, filterEnv)}
        />
        {guard.pending !== null && <KanbanLimitConfirm sentence={guard.pending} onConfirm={() => guard.answer(true)} onCancel={() => guard.answer(false)} />}
      </div>
      <DueRepeatLayer projectId={ctx.project.id} viewKey={view.key} def={def} skip={copy} writable={!moveLocked && !copy} />
      <AutomationOpenBanner projectId={ctx.project.id} viewKey={view.key} def={def} skip={copy} writable={!moveLocked && !copy} />
      {!moveLocked && <p className="kanban-hint small muted">{KEYBOARD_HINT}</p>}
      {foldedNow.size > 0 && (
        <p className="kanban-fold-help small muted" data-testid="kanban-fold-help">
          {FOLD_HELP}
        </p>
      )}
      <p className="sr-only" role="status" aria-live="polite" data-testid="kanban-live">
        {live}
      </p>
    </div>
  );
}
