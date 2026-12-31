/**
 * Vue Kanban : des colonnes libres sur tous les projets, quelle que soit la méthode (D-64, K-LIBRE). Glisser une carte, Alt + flèches
 * et l'ajout rapide ne font que la ranger (`board.placeCard`, `items.reorder`) : le tableau ne change jamais l'étape d'une carte ni
 * n'avance le projet (D-66) ; l'étape se change dans la fiche, volet « Statut ». Les valeurs calculées par un module pour les types
 * de la vue (niveau de risque, document à examiner : écarts EC-09, EC-16) s'affichent sur les cartes.
 *
 * l3-6 (D-293 Q28) : le chef de projet choisit, pour son projet, si déplacer une carte change son statut (« Changer… » sur la ligne du
 * tableau). Audit US-029 : sans réponse, c'est « Oui » (les colonnes portent les statuts). En « Oui », déposer une carte (ou Alt + ← →) dans une colonne-statut d'un autre
 * statut change son statut par `use-status-follow.ts` (mêmes conditions que la fiche) ; les cartes s'affichent selon la
 * règle unique du noyau (`board-status.ts`). Les gestes groupés, les règles et les copies ne font que ranger (D-66). En « Non », le
 * tableau ne fait que ranger.
 */
import { keyForWindow } from '../../../components/covering-window';
import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent } from 'react';
import type { BoardSavedView } from '../../../../core/contracts/api/boards';
import type { Item } from '../../../../core/contracts/entities';
import type { LabelState } from '../../../../core/contracts/api/labels';
import type { ViewDef } from '../../../../core/contracts/method';
import { asNew } from '../../../../core/domain/happened-fields';
import { BOARD_MAX_COLUMNS, boardMode, compareFreeColumns } from '../../../../core/domain/board';
import { cardHasDoneBox, countedCards, doneAnnouncement } from '../../../../core/domain/board-done';
import { addWouldExceed, limitAnnouncement, limitState, reachedByAdding } from '../../../../core/domain/board-limits';
import { toIsoDate } from '../../../../core/domain/dates';
import { staysTooLong } from '../../../../core/domain/state-stay';
import { findType } from '../../../../core/domain/method-model';
import { isRollupColumn } from '../../../../core/domain/rollups';
import { moduleColumnsFor } from '../../../../core/domain/view-columns';
import { call, toApiError } from '../../../api/client';
import { refusal } from '../../../api/refusal';
import { useSlices } from '../../../components/slices';
import { useStableCallbacks } from '../../../components/stable-callbacks';
import { Button, Spinner } from '../../../components/ui';
import { KANBAN_CARDS, useRovingCards } from '../../../components/roving-cards';
import { useToast } from '../../../components/toast';
import type { ProjectContext, ViewExportScope } from '../../types';
import { isCopy } from '../copy-text';
import { useModuleColumnValues } from './module-columns';
import { CARD_KEYS_HINT, KEYBOARD_HINT, LANES_HINT, announceEdge } from './kanban-messages';
import { planDrop, rankForIndex, verticalScrollStep } from './kanban-order';
import './kanban-board.css';
import './kanban-columns.css';
import { KanbanAddColumn } from './KanbanAddColumn';
import { cardMoves, type CardDrag } from './kanban-card-moves';
import { planCopyPlacements, type PlacementInput } from './card-copy-run';
import { copyOutcome } from './kanban-card-copy-messages';
import { copyLimit } from './kanban-select-messages';
import { copyCards } from './use-card-copy';
import { buildGrid, cellLabel, changesBetween, startCell, type GridCell } from './kanban-grid';
import { cellOf, gridMoves } from './kanban-grid-moves';
import { KanbanGrouped } from './KanbanGrouped';
import { KanbanLookDialogs } from './KanbanLookDialogs';
import { DISPLAY_BUTTON, KanbanViewsRow } from './KanbanDisplayDialog';
import type { CardCover } from './KanbanCardCover';
import { cardMenuKeys, type CardMenuKey } from './KanbanCardMenu';
import type { ColumnLookNote } from './KanbanColumnNote';
import { configOf, filterOf, isCurrentView } from './kanban-view-config';
import { useBoardDisplay, useBoardLook } from './use-board-look';
import { useBoardFlow } from './use-board-flow';
import { useCurrentPerson } from './use-current-person';
import { axisChoices, knownAxis, type AxisContext } from '../../../../core/domain/board-axes';
import { sumChoices, sumOf } from '../../../../core/domain/board-display';
import { underMinimum } from '../../../../core/domain/board-look';
import { arrangeGestures } from './kanban-arrange-gestures';
import { columnGestures } from './kanban-column-gestures';
import type { BoardScope, DoneColumn, ShownColumn } from './kanban-scope';
import { KanbanBoardDialogs } from './KanbanBoardDialogs';
import { KanbanColumn, type CardCommon, type CardFacts, type CardGestures, type CardRights } from './KanbanColumn';
import { KanbanColumnDialogs } from './KanbanColumnDialogs';
import { cardIdOf, useBoardFocus } from './use-board-focus';
import { useBoardWindows } from './use-board-windows';
import { useBoardWork } from './use-board-work';
import { useMoveUndo } from './use-move-undo';
import { useProjectWorkday } from './use-project-calendars';
import { UNDO_HINT } from './kanban-undo-messages';
import { followMode, layoutFromBoard, useStatusChoice, useStatusDrop } from './use-status-follow';
import { KanbanFilterBar } from './KanbanFilterBar';
import { KanbanModeNote } from './KanbanModeNote';
import { MODE_MIXED } from './kanban-columns-messages';
import { applyFilter, cardShortcut, dueRangesOf, hiddenCardCount, isFilterActive, labelIdsByItem, matchesFilter, mayHide, peopleIn } from './kanban-filter';
import { addedButHidden, addedOutsideView, labelFilterRemoved, leftTheFilter, leftTheView } from './kanban-filter-messages';
import { useBlockedSince } from './use-blocked-since';
import { useCardCounts } from './use-card-counts';
import { useDoneState } from './use-done-state';
import { useLabelsState } from './use-labels-state';
import { limitSentenceFor, useLimitGuard } from './use-limit-guard';
import { buildColumns, stepColumnNames, useBoardState, withoutArchivedColumns } from './use-board-state';
import { DATE_PASSED_FILTER_NOTE } from './kanban-dates-messages';
import { boardHolds, boardLabelOf, labelledCards, ownBoardOf } from '../../../../core/domain/project-boards';
import { boardMenuEntries, columnMenuEntries, type BoardMenuKey, type ColumnMenuKey } from '../../../../core/domain/board-menu';
import { KanbanBoardMenu } from './KanbanBoardMenu';
import { useClosureEntry } from './use-closure-entry';
import { useBoardMenus } from './use-board-menus';
import { startDisplay } from '../../../../core/domain/view-start';
import { useViewCondition, viewStartFields } from './use-view-condition';
import { computeFilterContext, useFilterKeys, useSharedFilter } from './use-shared-filter';
import { useItemColors } from '../colors/use-item-colors';
import { useFilterFields } from './use-filter-fields';
import { intakeColumnId, withoutArchived } from '../../../../core/domain/board-archive';
import { ArchiveUndoBar } from './KanbanArchivePanel';
import { ExportScopePublisher } from './export-scope-publisher';
import { useArchiveState } from './use-archive-state';
import { pruneSelection } from '../../../../core/domain/board-selection';
import { KanbanSelectionLayer } from './KanbanSelectionBar';
import { useSelectionState } from './use-selection-state';
import { useTemplatesState } from './use-templates-state';
import { isFreeBoardProject } from '../../../../core/domain/board-copy';
import { DueRepeatLayer } from './DueRepeatLayer';
import { AutomationOpenBanner } from './AutomationOpenBanner';
import { useAutomations } from './use-automations';
import { useRulesEngine } from './use-rules-engine';
import { useDueRules } from './use-due-rules';
import { useRulesState } from './use-rules-state';
import './kanban-select.css';
import { effectiveFolded, foldRules } from '../../../../core/domain/board-arrange';
import { columnArrowKey, useColumnDrag } from './use-column-drag';
import { useColumnMoves } from './use-column-moves';
import { useFoldState } from './use-fold-state';
import { KanbanFoldedColumn } from './KanbanFoldedColumn';
import { KanbanSortBar } from './KanbanSortDialog';
import { useSortState } from './use-sort-state';
import { SORT_BAR_CLOSE, SORT_UNDO, sortBarText, undoSortName } from './kanban-sort-messages';
import { ALL_FOLDED, ALL_UNFOLDED, FOLD_HELP, columnFolded, columnUnfolded } from './kanban-fold-messages';
import { HEADER_HINT } from './kanban-arrange-messages';
import { useExportOffer } from '../../../components/ExportProjectPanel';
import { hasItemRight, hasTeamRight, ownsProject, projectWritable, typesWritable } from '../../../../core/domain/project-writable';
import { stateOfColumn, statusEligibility, switchPreview } from '../../../../core/domain/board-status';
import { KanbanStatusDialog } from './KanbanStatusDialog';
import { KanbanTransitionDialog } from './KanbanTransitionDialog';

/** Pistes de la grille posées en ligne seulement quand une colonne est repliée : la même largeur plancher que la règle des feuilles
 * (`--kanban-col-min` d'`apparence.css`, 200 px sans elle) pour les autres, afin que replier une colonne n'en rétrécisse aucune ; une bande étroite pour les repliées. */
const OPEN_TRACK = 'minmax(min(var(--kanban-col-min, 200px), 100%), 1fr)';
const FOLDED_TRACK = '48px';

const noop = (): void => undefined;
/** Avant que le tableau soit lu, il n'y a aucune carte : aucun geste ne part. */
const NO_GESTURES: CardGestures = { open: noop, dragStart: noop, dragEnd: noop, key: noop, labels: noop, archive: noop, assign: noop, choose: noop, done: noop, doneFocus: noop, doneBlur: noop, menu: noop, pick: noop };
/** Entrées d'une colonne dans un tableau regroupé : celles qui ne touchent ni à sa place, ni à son repli. */
const GROUPED_COLUMN_MENU: readonly ColumnMenuKey[] = ['fromTemplate', 'sort', 'limit', 'look', 'selectAll', 'moveAll', 'archiveCards', 'intake'];

export function KanbanView({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const def = ctx.method.definition;
  // Copie partielle (L5-3b), projet clôturé ou archivé : lecture seule — ni glisser-déposer, ni clavier, ni ajout, pas d'appel
  // aux règles des modules.
  const copy = isCopy(ctx.project);
  const readOnly = !typesWritable(ctx.project, ctx.method.definition, view.typeKeys); // F3D : une copie rendue se lit seulement (statut, copie partielle, copie rendue)
  const toast = useToast();
  const info = boardMode(def, view);
  const workflow = info.workflow;
  const board = useBoardState(ctx, view.key, info.mode, !projectWritable(ctx.project));
  const labels = useLabelsState(ctx, !projectWritable(ctx.project));
  const closure = useClosureEntry(ctx);
  const cardCounts = useCardCounts(ctx);
  // Case « Terminé » (D3) : un simple repère du tableau, que rien du projet ne lit (D-66).
  const done = useDoneState({ projectId: ctx.project.id, readOnly, copy });
  // Archive des cartes (T4a) : un repère du tableau (D-66) ; aucune lecture en copie.
  const archive = useArchiveState({ projectId: ctx.project.id, viewKey: view.key, readOnly: readOnly || !typesWritable(ctx.project, def, view.typeKeys, 'delete'), copy });
  // T4b : le tableau sans ses colonnes archivées (`board.get` les rend toujours) ; une carte rangée dans l'une d'elles est masquée avec elle.
  const visibleBoard = withoutArchivedColumns(board.board, archive.archivedColumns);
  // l3-6 (D-293) : choix du projet et colonnes-statuts visibles, lus du tableau ; `null` : tableau sans statuts communs (ou non lu).
  const statusLayout = board.fallback ? null : layoutFromBoard(board.board, archive.archivedColumns);
  // Choix de plusieurs cartes (T5a) : le mode se ferme quand le tableau passe en lecture seule.
  const selectAllowed = !readOnly && !board.fallback && info.mode !== 'mixed';
  const { open, show } = useBoardWindows(ctx.project.id, view.key);
  const { work, setWork } = useBoardWork(view.key);
  const templates = useTemplatesState(ctx.project.id, copy);
  // T9c : « Exporter le projet… » : jamais pour un projet prêté ou donné.
  const exportOffer = useExportOffer(ctx.project.id, copy);
  // Confirmation avant d'ajouter une carte à une colonne déjà à sa limite : une seule fenêtre à la fois, jamais un refus.
  const guard = useLimitGuard();
  // Filtre commun des quatre vues (TL3, D-84) : un seul état par projet, gardé dans la mémoire de l'écran (jamais stocké ni envoyé) ;
  // il survit au passage d'une vue ou d'un tableau à l'autre du projet, et s'oublie en changeant de projet ou à la fermeture.
  // Une étiquette retirée (ici ou depuis un autre poste) sort du filtre : `filter` n'est jamais recalé que sur les étiquettes qui existent.
  const known = labels.state?.labels ?? null;
  const { accountKey } = useCurrentPerson();
  const { filter, setFilter, removedLabelIds, me, currentName } = useSharedFilter(ctx.project.id, known ? known.map((l) => l.id) : null);
  const filterRules = useFilterFields({ ctx, typeKeys: view.typeKeys, labels: known, filter, today: toIsoDate(new Date()), currentName });
  const colors = useItemColors({ ctx, info: filterRules.info, typeKeys: view.typeKeys, assignments: labels.state?.assignments, archived: archive.hidden, today: toIsoDate(new Date()) });
  // D-550 à D-553 : présentation du tableau, affichage en cours, statuts passés des cartes.
  const { look, ready: lookReady } = useBoardLook(ctx.project.id, view.key, copy || info.mode === 'mixed');
  const start = startDisplay(def, view);
  const { display, setDisplay } = useBoardDisplay({ projectId: ctx.project.id, viewKey: view.key, start, look, filterReady: accountKey !== null, onOpenView: (config) => config.filter && setFilter(filterOf(config)) });
  const condition = useViewCondition(ctx, view, withoutArchived(ctx.items.filter((i) => view.typeKeys.includes(i.typeKey)), archive.hidden));
  const showsDays = workflow !== null && !display.hidden.includes('since');
  // Une durée conseillée dépassée se signale même quand les jours sont masqués (D-632).
  const limits = new Map((workflow?.states ?? []).filter((s) => s.maxDays).map((s) => [s.key, s]));
  const flow = useBoardFlow(ctx.project.id, view.key, !copy && workflow !== null && (showsDays || limits.size > 0 || open.flow), toIsoDate(new Date()));
  const lanesFold = useFoldState(ctx.project.id, `${view.key}|${display.lanes ?? ''}`);
  /** Case d'où part la carte glissée. */
  const dragSource = useRef<string | null>(null);
  const filterKeys = useFilterKeys(isFilterActive(filter), 'cartes');
  const labelNames = useRef(new Map<string, string>());
  for (const l of known ?? []) labelNames.current.set(l.id, l.name);
  // Phrase à ajouter à l'annonce de la pose d'une étiquette qui fait sortir la carte du filtre.
  const leftNote = useRef<string | null>(null);
  // Réglage des colonnes : rien à régler dans un tableau sans colonne (la fenêtre n'aurait rien à montrer).
  const arrangeable = board.canArrange && (visibleBoard?.columns.length ?? 0) > 0;
  // Repli en lecture seule (copie partielle) : aucune carte ne se déplace, rien ne se range.
  const moveLocked = readOnly || board.fallback;
  /** Régler le tableau, ses colonnes et ses affichages demande la rubrique Pilotage dans un projet partagé (D-535). */
  const canPilot = !board.fallback && projectWritable(ctx.project, 'pilotage');
  const automations = useAutomations({ projectId: ctx.project.id, viewKey: view.key, def, skip: copy, writable: !moveLocked && !copy });
  // T12a : les règles automatiques agissent à l'occasion d'un geste de la personne, sur ce poste (rien n'est publié pour ce qu'un autre poste envoie).
  const rulesUi = useRulesState({ projectId: ctx.project.id, viewKey: view.key, skip: copy, writable: canPilot });
  useRulesEngine({ projectId: ctx.project.id, viewKey: view.key, def, active: !moveLocked && !copy, onSay: (text) => toast.info(text) });
  useDueRules({ projectId: ctx.project.id, viewKey: view.key, def, active: !copy, writable: !moveLocked && !copy, onSay: (text) => toast.info(text) });
  const workdayOf = useProjectWorkday(ctx.project.id, toIsoDate(new Date()));
  useEffect(() => {
    if (!arrangeable) show({ panel: false });
  }, [arrangeable, show]);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ state: string; index: number } | null>(null);
  const [live, setLive] = useState('');
  const boardRef = useRef<HTMLDivElement>(null);
  useRovingCards(boardRef, KANBAN_CARDS); // DSA-17
  const wrapRef = useRef<HTMLDivElement>(null);
  // RCI-11 : les cartes d'une colonne s'affichent par tranches ; une carte plus loin s'affiche seule quand elle doit recevoir le focus.
  const slices = useSlices();
  const [pinned, setPinned] = useState<string | null>(null);
  const showCard = useRef<(id: string) => boolean>(() => false);
  // Rempli à chaque rendu, une fois le tableau lu (`cardGestures` ne change pas : les cartes inchangées ne sont pas redessinées).
  const [cardGestures, latestCard] = useStableCallbacks<CardGestures>(NO_GESTURES);
  const focus = useBoardFocus({ boardRef, wrapRef, firstColumnId: board.board?.columns[0]?.id, showCard, setLive });
  const { byKeyboard, doneFocus, pendingFocus, focusUi } = focus;
  // l3-6 : le choix (bandeau, « Plus tard », fenêtre « Changer… ») et le dépôt qui change le statut (refus, commentaire, exception).
  const statusChoice = useStatusChoice(ctx.project.id, (text) => setLive(text));
  const leavesView = (now: Item, next: Item) => (condition.onlyIf?.(now) && !condition.onlyIf(next) ? leftTheView(next.ref) : null);
  const statusDrop = useStatusDrop({
    leavesView,
    projectId: ctx.project.id,
    viewKey: view.key,
    def: ctx.method.definition,
    items: ctx.items,
    say: (text) => setLive(text),
    toastError: (title, lines) => toast.error(title, lines),
    askLimit: (sentence) => guard.ask(sentence),
    // « statut atteint » et « carte déplacée » sont publiés une fois chacun par `use-status-follow.ts`, après les écritures (T12a).
    onDone: (itemId) => {
      if (byKeyboard.current) focus.claimFocus(itemId);
    },
    onClosed: (itemId) => focus.focusCardSoon(itemId),
  });
  const moveUndo = useMoveUndo({
    projectId: ctx.project.id,
    viewKey: view.key,
    active: !moveLocked,
    say: setLive,
    info: (text) => toast.success(text, { group: 'kanban-move' }),
    error: (title, lines) => toast.error(title, lines),
    onBack: (itemId) => {
      if (byKeyboard.current) focus.claimFocus(itemId);
    },
  });
  // Le composant est réutilisé d'un tableau à l'autre du même projet : l'annonce, le focus en attente et les gestes commencés sur le premier
  // ne restent pas dans le second (D3, K-LIBRE leçon 6). Les fenêtres et les écritures en cours se referment d'elles-mêmes.
  useEffect(() => {
    setLive('');
    setPinned(null);
    focus.reset();
    menus.reset();
    closure.close();
    select.reset();
    columnDrag.reset();
    sort.reset();
    dragSource.current = null;
  }, [view.key]);
  const removedKey = removedLabelIds.join(',');
  useEffect(() => {
    if (removedLabelIds.length === 0) return;
    setLive(labelFilterRemoved(removedLabelIds.map((id) => labelNames.current.get(id)).filter((n): n is string => !!n)));
  }, [removedKey]);
  const select = useSelectionState({ viewKey: view.key, allowed: selectAllowed, root: wrapRef, say: setLive });
  const menus = useBoardMenus(view.key, visibleBoard?.columns.map((c) => c.id) ?? [], wrapRef);
  // T6a : repli des colonnes (état d'écran, jamais écrit), insertion d'une colonne et glisser des colonnes.
  const fold = useFoldState(ctx.project.id, view.key);
  // T6b : trier une colonne (fenêtre ouverte, message « Annuler »), remis à zéro avec le tableau.
  const sort = useSortState(view.key);
  const dropColumn = useRef<(id: string, index: number) => void>(() => undefined);
  const visibleIds = [...(visibleBoard?.columns ?? [])].sort(compareFreeColumns).map((c) => c.id);
  // D-373 : déplacements de colonne mis en file (use-column-moves.ts).
  const columnMoves = useColumnMoves();
  const columnDrag = useColumnDrag({ boardRef, visibleIds, viewKey: view.key, onDropAt: (id, index) => dropColumn.current(id, index) });
  // Projet clos ou archivé par un autre poste, repli en lecture seule : un renommage ou un ajout en tête ouvert se referme
  // (rien n'est écrit) au lieu de rester armé pour une réouverture ; le focus passe à un contrôle visible.
  useEffect(() => {
    if ((!canPilot && menus.renaming !== null) || (moveLocked && menus.topFor !== null)) menus.closeAll();
  });
  // Dernière position du pointeur pendant un glisser : le défilement vertical continue même quand la main ne bouge plus.
  const pointerY = useRef<number | null>(null);
  // Un total (D-611) ne se lit sur les cartes que si la personne l'a choisi dans « Affichage ».
  const computedDefs = moduleColumnsFor(def, view.typeKeys).filter((c) => !isRollupColumn(c.key) || display.fields.includes(c.key));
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

  // T9b : « Copier le tableau » et « Garder comme modèle » : tableau libre dont les modèles de carte sont lus, jamais une copie reçue.
  const freeBoard = isFreeBoardProject({ methodKey: ctx.project.methodKey, phases: def.phases.length, types: def.objectTypes });
  const canCopyBoard = freeBoard && !copy && templates.templates !== null && ownBoardOf(view) === null;
  const canExportProject = exportOffer.ready && !exportOffer.lent;
  useEffect(() => {
    if (((open.board === 'copy' || open.board === 'model') && !canCopyBoard) || (open.board === 'export' && !canExportProject)) show({ board: null });
  }, [open.board, canCopyBoard, canExportProject, show]);
  // D-606 : un tableau ajouté peut ne montrer que les cartes d'une étiquette.
  const inBoard = boardHolds(view, labelledCards(view, labels.state?.assignments ?? []));
  const blockedStates = new Map((workflow?.states ?? []).filter((s) => s.blocked).map((s) => [s.key, s.label]));
  const blockedSince = useBlockedSince(ctx.project.id, ctx.items.filter((i) => inBoard(i) && blockedStates.has(i.state ?? '')), copy);
  if (info.mode === 'mixed') return <p className="muted">{MODE_MIXED}</p>;
  if (!board.ready || !lookReady || (boardLabelOf(view) !== null && !labels.ready)) return <Spinner />;
  // Une carte archivée n'est plus sur le tableau (ni « 2 sur 5 », ni limite, ni glisser, ni ajout) : la règle est celle du noyau.
  const items = withoutArchived(ctx.items.filter(inBoard), archive.hidden);
  // Ce que le filtre lit des cartes, calculé à un seul endroit pour toutes les vues (`use-shared-filter.ts`). Case « Terminé » : seules
  // comptent les marques des cartes réellement affichées dans CE tableau (type sans étapes). Retard : règle du noyau (R1) et échéance
  // dépassée d'une carte sans étapes (TL1, D-66 : indication du tableau, jamais un retard du projet ; sans lecture de la marque, ni
  // mention ni retenue par le filtre « En retard »).
  const today = toIsoDate(new Date());
  const { late, datePassed, doneIds, boxCards, env: filterEnv } = computeFilterContext({ def, items, allItems: ctx.items, assignments: labels.state?.assignments ?? [], today, me, doneRows: done.rows, doneReady: done.ready, currentName });
  if (condition.onlyIf) filterEnv.onlyIf = condition.onlyIf;
  filterEnv.holds = filterRules.holds;
  // Colonne qui reçoit les cartes nouvelles (T4b) : la colonne choisie si elle est visible, sinon la première colonne visible (comme avant).
  const intakeKey = intakeColumnId(visibleBoard?.columns ?? [], new Set(), archive.intakeId);
  const built = buildColumns({ mode: info.mode, workflow, items, board: visibleBoard, intakeId: intakeKey, status: statusLayout });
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
    if (leaves) focus.focusFilter();
  };
  // Filtre : cartes affichées par colonne ; le rang, le clavier et les annonces comptent sur elles (`kanban-filter.ts`).
  const filtering = mayHide(filter, filterEnv);
  /** La condition de la vue cache au moins une carte (D-597). */
  const hiddenByView = condition.onlyIf !== undefined && condition.info!.hidden > 0;
  const shownColumns = columns.map((c) => ({ ...c, shown: filtering ? applyFilter(c.cards, filter, filterEnv) : c.cards }));
  const hiddenByFilter = (item: Item): boolean => filtering && !matchesFilter(item, filter, filterEnv);
  const hiddenCards = hiddenCardCount(columns, filter, filterEnv);
  // D-550 : axes choisis, s'ils existent encore dans ce projet ; la grille n'est bâtie que si l'un des deux est choisi.
  // L'étiquette d'un tableau ajouté n'est pas un groupe : quitter ce groupe ferait sortir la carte du tableau (D-606).
  const boardLabel = boardLabelOf(view);
  const axisCtx: AxisContext = {
    def, typeKeys: view.typeKeys, cards: shownColumns.flatMap((c) => c.cards), late, today, isWorkday: workdayOf,
    labels: (known ?? []).filter((l) => l.id !== boardLabel),
    linkable: new Map(ctx.items.map((i) => [i.id, i])),
    labelIdsOf: (id) => filterEnv.labelIdsOf(id).filter((l) => l !== boardLabel),
  };
  const axes = axisChoices(axisCtx);
  const lanesAxis = knownAxis(display.lanes, axes);
  const columnsAxis = knownAxis(display.columns, axes);
  const grid = lanesAxis || columnsAxis ? buildGrid({ shownColumns, lanes: lanesAxis, columns: columnsAxis, hideEmpty: display.hideEmpty, ctx: axisCtx }) : null;
  const openCells = grid ? grid.lanes.filter((l) => !lanesFold.ids.has(l.key)).flatMap((l) => l.cells) : [];
  // T6a : colonnes repliées (état d'écran) et rangement des colonnes (hors lecture seule).
  const foldedNow: ReadonlySet<string> = grid ? new Set() : effectiveFolded(visibleIds, fold.ids);
  const foldInfo = foldRules(visibleIds, fold.ids);
  const canRangeColumns = board.canArrange && !board.fallback;
  const allColumnCount = board.board?.columns.length ?? 0;
  // Choix de plusieurs cartes (T5a) : seules les cartes réellement affichées peuvent rester choisies (`pruneSelection`, règle du noyau).
  const shownIds = grid ? [...new Set(openCells.flatMap((c) => c.shown.map((i) => i.id)))] : shownColumns.filter((c) => !foldedNow.has(c.key)).flatMap((c) => c.shown.map((i) => i.id));
  const selected = select.active ? pruneSelection(select.raw, shownIds) : [];
  // Ce que l'export peut offrir (TL3C, D-97) : « affiché » = les cartes réellement dessinées dans les colonnes ; un élément hors colonne
  // affichée (étapes fixes) n'y est pas, mais il est dans « tout » ; « tout » = éléments des types de la vue, archivés compris.
  const exportScope: ViewExportScope = {
    total: ctx.items.filter(inBoard).length,
    shownIds: shownColumns.flatMap((c) => c.shown.map((i) => i.id)),
    filterActive: isFilterActive(filter) || hiddenByView,
    byView: !isFilterActive(filter),
    archived: archive.hidden.size === 0 ? 0 : ctx.items.filter((i) => inBoard(i) && archive.hidden.has(i.id)).length,
    colors,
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
    if (open.labelsFor && filtering) {
      const was = matchesFilter(open.labelsFor, filter, filterEnv);
      const byItem = labelIdsByItem(next.assignments);
      const now = matchesFilter(open.labelsFor, filter, { ...filterEnv, labelIdsOf: (id) => byItem.get(id) ?? [] });
      leftNote.current = was && !now ? leftTheFilter(open.labelsFor.ref) : null;
    } else leftNote.current = null;
    labels.apply(next);
  };
  const onLabelsAnnounce = (text: string) => {
    setLive(leftNote.current ? `${text} ${leftNote.current}` : text);
    leftNote.current = null;
  };

  const scope: BoardScope = { projectId: ctx.project.id, view, def, allItems: ctx.items, inBoard, items, board, visibleBoard, visibleIds, archive, statusLayout, columns, shownColumns, doneIds, intakeKey, moveLocked, toast, setLive };
  const drag: CardDrag = { dragging, setDragging, setOver, setDrop, pointerY };
  const moves = cardMoves(scope, { drag, focus, guard, statusDrop, stateLabels, foldedNow, limitNote, limitAskFor, say, undo: moveUndo, leavesView });
  const { onDragOverColumn, onDrop, onCardKey } = moves;
  const inGrid = grid && gridMoves(scope, { grid, ctx: axisCtx, moves, drag, source: dragSource, closedLanes: lanesFold.ids, cardCell: focus.cardCell });
  const { arrangeColumns, moveNow } = arrangeGestures(scope, { busy: work.arranging, setBusy: (arranging) => setWork({ arranging }), focusUi });
  const gestures = columnGestures(scope, { open, show, work, setWork, sort, menus, focus, limitNote, moveUndo });
  showCard.current = (id) => {
    if (grid) {
      const cells = openCells.filter((c) => c.shown.some((i) => i.id === id));
      const beyond = cells.length > 0 && cells.every((c) => c.shown.findIndex((i) => i.id === id) >= slices.limitOf(c.key));
      if (beyond) setPinned(id);
      return beyond;
    }
    const col = shownColumns.find((c) => !foldedNow.has(c.key) && c.shown.some((i) => i.id === id));
    const beyond = col !== undefined && col.shown.findIndex((i) => i.id === id) >= slices.limitOf(col.key);
    if (beyond) setPinned(id);
    return beyond;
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

  // Menu du tableau (modèle pur) : l'historique y est toujours, comme l'onglet « Historique ».
  const boardKeys = boardMenuEntries({
    status: ctx.project.status,
    owner: ownsProject(ctx.project),
    canColumns: arrangeable,
    canBoards: canPilot,
    canFlow: workflow !== null,
    canFoldAll: !grid && !board.fallback && foldInfo.foldAllIds.length > 0,
    canUnfoldAll: !grid && !board.fallback && foldInfo.canUnfoldAll,
    copy,
    canLabels: labels.canEdit && labels.state !== null,
    canArchive: !copy && archive.ready && !archive.failed,
    canSelect: select.allowed && !select.active,
    canTemplates: !copy && templates.templates !== null,
    canAutomations: !copy && automations.ready && !automations.hidden,
    canRules: !copy && rulesUi.ready && !rulesUi.hidden,
    canCopyBoard,
    canSaveModel: canCopyBoard,
    canPrint: !copy && shownColumns.some((c) => !c.provisional),
    canExportProject,
  });
  // T5b : modèles de carte actifs et lisibles dont le type est dans ce tableau (« Ajouter une carte depuis un modèle… » n'est proposée que s'il y en a).
  const usableTemplates = (templates.templates ?? []).filter((t) => t.archivedAt === null && t.usable && view.typeKeys.includes(t.typeKey) && hasItemRight(ctx.project, def, t.typeKey)).length;
  const onColumnEntry = (columnId: string, key: ColumnMenuKey) => {
    if (key === 'rename') menus.startRename(columnId);
    else if (key === 'addTop') menus.openTop(columnId);
    else if (key === 'archive') void gestures.archiveColumn(columnId);
    else if (key === 'intake') void gestures.setIntake(columnId);
    else if (key === 'fromTemplate') show({ templates: { kind: 'create', columnKey: columnId } });
    else if (key === 'insertLeft') show({ insertAt: { anchorId: columnId, side: 'before' } });
    else if (key === 'insertRight') show({ insertAt: { anchorId: columnId, side: 'after' } });
    else if (key === 'moveLeft') void moveByKey(columnId, -1);
    else if (key === 'moveRight') void moveByKey(columnId, 1);
    else if (key === 'fold') foldColumn(columnId);
    else if (key === 'copy') {
      setWork({ copyError: null });
      sort.openCopy(columnId);
    } else if (key === 'sort') {
      setWork({ sortError: null });
      sort.openFor(columnId);
    }
    else if (key === 'look') show({ lookFor: columnId });
    else if (key === 'archiveCards') show({ bulk: { kind: 'archive', columnId } });
    else if (key === 'moveAll') show({ bulk: { kind: 'move', columnId } });
    else if (key === 'selectAll') {
      const col = shownColumns.find((c) => c.key === columnId);
      select.chooseColumn(col?.shown.map((i) => i.id) ?? [], col?.label ?? '');
    }
    else show({ limitFor: columnId });
  };
  const onBoardEntry = (key: BoardMenuKey) => {
    if (key === 'columns') show({ panel: true });
    else if (key === 'boards') show({ boards: true });
    else if (key === 'flow') show({ flow: true });
    else if (key === 'foldAll') {
      fold.foldMany(foldInfo.foldAllIds);
      setLive(ALL_FOLDED);
      focusUi('[data-testid="kanban-board-menu"]');
    } else if (key === 'unfoldAll') {
      fold.unfoldAll();
      setLive(ALL_UNFOLDED);
      focusUi('[data-testid="kanban-board-menu"]');
    }
    else if (key === 'labels') show({ labelsProject: true });
    else if (key === 'archive') show({ archive: true });
    else if (key === 'select') select.enter();
    else if (key === 'templates') show({ templates: { kind: 'list' } });
    else if (key === 'automations') show({ automations: true });
    else if (key === 'rules') show({ rules: true }); // T12a : jamais la clôture du projet (la clé sans branche l'ouvrirait)
    else if (key === 'copyBoard') show({ board: 'copy' });
    else if (key === 'saveModel') show({ board: 'model' });
    else if (key === 'print') show({ board: 'print' });
    else if (key === 'exportProject') show({ board: 'export' });
    else if (key === 'history') ctx.showTab('history');
    else closure.start(key);
  };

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
  columnMoves.latest.current = { ids: visibleIds, busy: work.arranging, move: moveNow };
  const moveByKey = columnMoves.moveByKey;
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

  // Entrées du menu de la colonne (modèle pur).
  const menuKeysOf = (col: ShownColumn, index: number) =>
    columnMenuEntries({
      provisional: col.provisional === true,
      locked: moveLocked && !canPilot,
      canRename: canPilot,
      canAddTop: !moveLocked && createHere(col.key),
      canLimit: board.canArrange,
      canLook: board.canArrange && look !== null,
      canArchive: canPilot && archive.ready && !archive.failed && hasTeamRight(ctx.project, 'pilotage', 'delete') && !board.fallback && !col.provisional && columns.length > 1 && col.key !== intakeKey,
      canArchiveCards: archive.canWrite && !moveLocked && !board.fallback && !col.provisional && col.cards.length > 0,
      canIntake: canPilot && !moveLocked && archive.ready && !archive.failed && !board.fallback && !col.provisional,
      canSelectAll: select.active && !col.provisional && col.shown.length > 0,
      canFromTemplate: !moveLocked && usableTemplates > 0 && !col.provisional && createHere(col.key),
      canMoveAll: !moveLocked && archive.ready && !archive.failed && !board.fallback && !col.provisional && col.cards.length > 0 && columns.length > 1,
      canInsert: canRangeColumns && !col.provisional && allColumnCount < BOARD_MAX_COLUMNS,
      canMoveLeft: canRangeColumns && !col.provisional && index > 0,
      canMoveRight: canRangeColumns && !col.provisional && index < shownColumns.length - 1,
      canFold: !board.fallback && !col.provisional && foldInfo.canFold(col.key),
      canCopy: canPilot && !board.fallback && !col.provisional && allColumnCount < BOARD_MAX_COLUMNS,
      canSort: !moveLocked && !board.fallback && !col.provisional && col.cards.length > 1,
    });
  const isBlocking = (col: ShownColumn): boolean => statusLayout?.follows === true && blockedStates.has(stateOfColumn(statusLayout, col.key) ?? '');
  /** La carte glissée quitte une colonne ou une case. */
  const leaveDrop = (e: DragEvent<HTMLElement>, key: string) => {
    if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
    setOver((o) => (o === key ? null : o));
    setDrop((d) => (d && d.state === key ? null : d));
  };
  // Propriétés communes de l'ajout en bas et de l'ajout en tête : mêmes règles (type, champ obligatoire, limite, refus dits).
  const quickAddOf = (col: ShownColumn) => ({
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
      const hiddenNote = filtering && !matchesFilter(created, filter, filterEnv) ? (condition.onlyIf?.(created) === false ? addedOutsideView : addedButHidden)(created.ref) : null;
      say(hiddenNote, placed ? limitNote(col, created.id) : null);
      setPinned(created.id);
    },
  });
  /** D-550 : ajout dans une case ; `null` quand aucun type du tableau ne peut entrer dans ce groupe. */
  const quickAddInCell = (cell: GridCell) => {
    const col = shownColumns.find((c) => c.key === (columnsAxis ? intakeKey : cell.column)) ?? (columnsAxis ? shownColumns[0] : undefined);
    if (!grid || !col || readOnly || !createHere(col.key)) return null;
    const changes = (typeKey: string) => changesBetween(grid, { id: '', typeKey, fields: viewStartFields(ctx, view, typeKey), phase: ctx.project.currentPhase }, startCell(grid, typeKey), cell, axisCtx);
    const typeKeys = view.typeKeys.filter((k) => changes(k).ok);
    if (typeKeys.length === 0) return null;
    return { ...quickAddOf(col), stateLabel: cellLabel(grid, cell), group: { cell: cell.key, typeKeys, changes } };
  };
  /** Consigne, couleur, total et minimum d'une colonne (D-551). */
  const sumField = display.sum === null ? undefined : sumChoices(def, view.typeKeys).find((f) => f.key === display.sum);
  const noteOf = (col: ShownColumn | null, shown: readonly Item[]): ColumnLookNote => {
    const own = col ? look?.columns.find((c) => c.columnId === col.key) : undefined;
    const total = sumField ? sumOf(shown, sumField.key) : null;
    return {
      ...(own?.color ? { color: own.color } : {}),
      ...(own?.note ? { note: own.note } : {}),
      ...(sumField && total !== null ? { total: `${sumField.label} : ${total.toLocaleString('fr-FR')}` } : {}),
      ...(col && own && underMinimum(countedIn(col), own.minCards) ? { missing: own.minCards! - countedIn(col) } : {}),
    };
  };
  const config = configOf(display, filter);
  const applyView = (saved: BoardSavedView) => {
    setDisplay(saved.config.display);
    setFilter(filterOf(saved.config));
    setLive(`Affichage « ${saved.name} ».`);
  };
  const covers = new Map((look?.covers ?? []).map((c): [string, CardCover] => [c.itemId, 'color' in c ? { color: c.color } : { fileId: c.fileId }]));
  const rightsOf = (typeKey?: string): CardRights => {
    const may = (right: 'edit' | 'delete') => typeKey === undefined || hasItemRight(ctx.project, def, typeKey, right);
    const write = !moveLocked && may('edit');
    const canLabel = labels.canEdit && write;
    const canArchive = archive.canWrite && !moveLocked && may('delete');
    return { readOnly: !write, canLabel, canArchive, menu: cardMenuKeys({ write, labels: canLabel, cover: look !== null, archive: canArchive }) };
  };
  const common: CardCommon = {
    def,
    stateLabels,
    ...rightsOf(),
    today,
    hidden: display.hidden,
    extraFields: display.fields,
    compact: display.compact,
  };
  /** Données pour ranger une copie sous son original, lues aussi par le mode « Choisir des cartes ». */
  const placement: PlacementInput = {
    viewKey: view.key,
    columns: board.board?.columns ?? [],
    placements: board.board?.placements ?? [],
    limits: (board.board?.limits ?? []).map((l) => ({ columnKey: l.columnKey, limit: l.limit })),
    archivedColumnIds: archive.archivedColumns,
    archivedCardIds: archive.archivedCards,
    intakeId: archive.intakeId,
    items,
    doneIds,
  };
  const copyCard = async (item: Item) => {
    const plan = planCopyPlacements(placement, [item.id]);
    if (plan.overLimit.length > 0 && !(await guard.ask(copyLimit(plan.overLimit.map((o) => ({ column: o.label, count: o.count, limit: o.limit })))))) return;
    try {
      const [result] = await copyCards([{ item: asNew(def, item), type: findType(def, item.typeKey)! }], plan);
      if (!result) return;
      const { ok, text } = copyOutcome(result, { placementWanted: true, hidden: result.item !== null && hiddenByFilter(result.item) });
      if (ok) toast.success(text);
      else toast.error(text);
      setLive(text);
      if (result.item) setPinned(result.item.id);
    } catch (e) {
      const { title, lines } = refusal(toApiError(e));
      toast.error(title, lines);
    }
  };
  const onCardMenu = (item: Item, key: CardMenuKey) => {
    if (key === 'open') ctx.openItem(item.id);
    else if (key === 'labels') show({ labelsFor: item });
    else if (key === 'copy') void copyCard(item);
    else if (key === 'archive') cardGestures.archive(item, '');
    else show({ card: { kind: key, itemId: item.id } });
  };
  /** « Déplacer vers… » : tout en haut ou tout en bas de la colonne, cartes masquées comprises. */
  const moveFromMenu = (item: Item, columnKey: string, at: 'top' | 'bottom') => {
    const column = columns.find((c) => c.key === columnKey);
    if (!column || moveLocked) return;
    try {
      const plan = planDrop(column.cards, item, at === 'top' ? 0 : column.cards.filter((c) => c.id !== item.id).length);
      moves.byPointer();
      if (plan.noop) setLive(announceEdge(at === 'top' ? 'first' : 'last', item.ref, column.label));
      else void moves.commit({ item, column, plan, label: column.label }).then((moved) => moved && focus.focusCardSoon(item.id));
    } catch (e) {
      moves.failure(e);
    }
  };
  const doneRows = new Map(done.rows.map((r) => [r.itemId, r.doneAt]));
  const stayOf = (i: Item): Pick<CardFacts, 'since' | 'advised'> => {
    const state = limits.get(i.state ?? '');
    const days = flow.daysOf(i.id);
    const late = staysTooLong(state, days);
    return { since: showsDays || late ? days : undefined, advised: late ? state!.maxDays : undefined };
  };
  const factsOf = (i: Item): CardFacts => ({
    color: colors.of(i.id),
    ...(ctx.project.teamRights ? rightsOf(i.typeKey) : {}),
    overdue: late.has(i.id),
    blocked: blockedStates.has(i.state ?? '') ? { label: blockedStates.get(i.state ?? '')!, days: blockedSince.get(i.id) ?? null } : undefined,
    datePassed: datePassed.has(i.id),
    // L'étiquette d'un tableau ajouté est sur toutes ses cartes : elle ne s'y répète pas.
    labels: labels.labelsOf(i.id).filter((l) => l.id !== boardLabel),
    counts: cardCounts.of(i.id),
    done: cardHasDoneBox(def, i.typeKey) ? { isDone: doneIds.has(i.id), doneAt: doneRows.get(i.id) ?? null, box: done.canSet && hasItemRight(ctx.project, def, i.typeKey) ? { busy: done.busy(i.id), error: done.errorOf(i.id) } : null } : undefined,
    cover: covers.get(i.id),
    ...stayOf(i),
    archiving: work.archiving === i.id,
    chosen: select.active ? selected.includes(i.id) : undefined,
  });
  const cellsOf = (i: Item) => Object.fromEntries(computedDefs.map((c) => [c.key, computed.data?.[c.key]?.[i.id]]));
  latestCard.current = {
    open: (item) => ctx.openItem(item.id),
    dragStart: (e, item) => {
      if (readOnly) return;
      e.dataTransfer.setData('text/plain', item.id);
      e.dataTransfer.effectAllowed = 'move';
      dragSource.current = cellOf(e.currentTarget);
      setDragging(item.id);
    },
    dragEnd: () => {
      pointerY.current = null;
      setDragging(null);
      setDrop(null);
      setOver(null);
    },
    key: (e, item) => hasItemRight(ctx.project, def, item.typeKey) && (inGrid ? inGrid.onCardKey : onCardKey)(e, item),
    menu: onCardMenu,
    pick: (item) => {
      if (!select.allowed) return;
      if (!select.active) select.enter();
      select.toggle(item.id);
    },
    labels: (item) => show({ labelsFor: item }),
    archive: (item, columnKey) => {
      const col = shownColumns.find((c) => c.key === columnKey) ?? shownColumns.find((c) => c.cards.some((i) => i.id === item.id));
      if (col) void gestures.archiveCard(item, col);
    },
    assign: (item, name) => {
      const key = findType(def, item.typeKey)?.roles?.assignee;
      if (!key) return;
      call('items.update', { id: item.id, rev: item.rev, fields: { [key]: name } }).then(
        () => {
          toast.success(name ? `« ${item.title} » : ${name} est responsable` : `« ${item.title} » : plus de responsable`);
          // La carte quitte le filtre « Personnes » : une phrase le dit et le focus va au bouton « Filtrer ».
          const after = { ...item, fields: { ...item.fields, [key]: name } };
          if (!filtering || !matchesFilter(item, filter, filterEnv) || matchesFilter(after, filter, { ...filterEnv, personOf: () => name })) return;
          say((condition.onlyIf?.(after) === false ? leftTheView : leftTheFilter)(item.ref), null);
          focus.focusFilter();
        },
        (failure: unknown) => {
          const { title, lines } = refusal(toApiError(failure));
          toast.error(title, lines);
        },
      );
    },
    choose: (item) => select.toggle(item.id),
    done: (item, next) => void toggleDone(item, next),
    doneFocus: (item) => (doneFocus.current = { id: item.id, ref: item.ref }),
    doneBlur: (item, toOther) => {
      if (toOther && doneFocus.current?.id === item.id) doneFocus.current = null;
    },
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
        const target0 = e.target as HTMLElement;
        const own = e.defaultPrevented || moveLocked || select.active ? undefined : items.find((i) => i.id === cardIdOf(target0) && hasItemRight(ctx.project, def, i.typeKey));
        const shortcut = own && cardShortcut({ key: e.key, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey, repeat: e.repeat, isComposing: e.nativeEvent.isComposing, target: target0 }, filterKeys.keys.enabled, keyForWindow(target0));
        if (own && shortcut && (shortcut !== 'labels' || labels.canEdit)) {
          e.preventDefault();
          onCardMenu(own, shortcut);
          return;
        }
        // Échap quitte le mode « Choisir des cartes », sauf si une fenêtre est ouverte ou si un champ de saisie a le focus (ils gardent la main).
        if (e.key !== 'Escape' || !select.active || select.busy || e.defaultPrevented || keyForWindow(e.target)) return;
        const target = e.target as HTMLElement;
        if (target.closest('[role="menu"]') || (target.matches('input, textarea, select') && !target.matches('input[type="checkbox"]'))) return;
        e.preventDefault();
        select.leave();
      }}
    >
      <ExportScopePublisher projectId={ctx.project.id} viewKey={view.key} scope={exportScope} />
      {statusDrop.dialog && <KanbanTransitionDialog key={`${statusDrop.dialog.cardRef}:${statusDrop.dialog.kind}`} {...statusDrop.dialog} />}
      {open.status && statusLayout && (
        <KanbanStatusDialog
          current={followMode(board.board?.statusChoice) === 'oui'}
          previewYes={statusPreview(true)}
          previewNo={statusPreview(false)}
          busy={statusChoice.busy}
          error={statusChoice.error}
          onConfirm={(follows) =>
            void statusChoice.set(follows).then((ok) => {
              if (ok) show({ status: false });
            })
          }
          onClose={() => show({ status: false })}
        />
      )}
      {/* F1 (UI-R01) : la ligne du tableau (colonnes, « Pourquoi ? », menu, suivi du statut) rejoint celle du bouton « Filtrer ». */}
      <KanbanFilterBar colors={colors} condition={condition.info} rules={filterRules.info} shared what="cartes" me={me} keys={filterKeys.keys} filter={filter} onChange={setFilter} labels={known} people={peopleIn(items, filterEnv.personOf)} hidden={hiddenCards} doneInfo={boxCards > 0 ? { done: doneIds.size, total: boxCards } : null}
        inline={
          <>
          {!copy && (
            <Button size="sm" data-testid="kanban-display-open" aria-haspopup="dialog" onClick={() => show({ display: true })}>
              {[DISPLAY_BUTTON, ...axes.filter((a) => a.key === lanesAxis || a.key === columnsAxis).map((a) => a.label)].join(' · ')}
            </Button>
          )}
          <KanbanBoardMenu keys={boardKeys} status={ctx.project.status} copy={copy} onSelect={onBoardEntry} archivedCount={archive.cards.length + archive.columns.length} rulesPaused={rulesUi.state?.paused === true} />
          </>
        }
      />
      {look && <KanbanViewsRow views={look.views} current={look.views.find((v) => isCurrentView(v.config, display, filter))?.id ?? null} onApply={applyView} />}
      {dueRangesOf(filter).includes('late') && info.mode === 'free' ? (
        <p className="muted small" data-testid="kanban-date-passed-note">
          {DATE_PASSED_FILTER_NOTE}
        </p>
      ) : null}
      {(select.active || select.undo) && (
        <KanbanSelectionLayer
          projectId={ctx.project.id}
          viewKey={view.key}
          def={def}
          select={select}
          selected={selected}
          columns={columns}
          placement={placement}
          statusLayout={statusLayout}
          undo={moveUndo}
          labels={labels}
          canArchive={archive.canWrite}
          guard={guard}
          hiddenByFilter={hiddenByFilter}
          archiveMany={archive.archive}
          restoreMany={(ids) => archive.restore(ids.map((itemId) => ({ itemId, columnId: null })))}
          say={setLive}
        />
      )}
      {sort.undo && <KanbanSortBar text={sortBarText(sort.undo.label, sort.undo.criterion)} undoName={undoSortName(sort.undo.label)} busy={work.sorting} onUndo={() => void gestures.undoSort()} onClose={() => sort.setUndo(null)} closeName={SORT_BAR_CLOSE} undoLabel={SORT_UNDO} />}
      {work.undo && <ArchiveUndoBar itemRef={work.undo.ref} title={work.undo.title} busy={work.archiving === work.undo.id} onUndo={() => void gestures.undoArchive()} onClose={() => setWork({ undo: null })} {...(work.undo.many ? { many: work.undo.many } : {})} />}
      <div
        className={`view kanban${grid ? ' is-grouped' : ''}`}
        data-view={view.key}
        data-board-mode="free"
        ref={boardRef}
        {...(grid
          ? { style: { '--kanban-count': grid.columns.length } as CSSProperties }
          : foldedNow.size > 0
          ? { style: { gridTemplateColumns: shownColumns.map((c) => (foldedNow.has(c.key) ? FOLDED_TRACK : OPEN_TRACK)).join(' ') } }
          : {})}
        onDragOver={(e) => {
          autoScroll(e);
          columnDrag.boardProps.onDragOver(e);
        }}
        onDragLeave={columnDrag.boardProps.onDragLeave}
        onDrop={columnDrag.boardProps.onDrop}
      >
        <span id="kanban-col-hint" className="sr-only">{HEADER_HINT}</span>
        {grid && inGrid && (
          <KanbanGrouped
            grid={grid}
            closed={lanesFold.ids}
            onToggleLane={(key) => (lanesFold.ids.has(key) ? lanesFold.unfold(key) : lanesFold.fold(key))}
            cards={{ common, factsOf, cellsOf, on: cardGestures, dragging, pinned }}
            limitOf={slices.limitOf}
            onMore={slices.more}
            over={over}
            lineAt={(key) => (drop && drop.state === key && dragging ? drop.index : null)}
            onDragOver={inGrid.onDragOverCell}
            onDragLeave={(e, cell) => leaveDrop(e, cell.key)}
            onDrop={inGrid.onDropCell}
            doneIn={doneIn}
            menuKeysOf={(col) => menuKeysOf(col, shownColumns.indexOf(col)).filter((key) => GROUPED_COLUMN_MENU.includes(key))}
            onEntry={onColumnEntry}
            intakeKey={intakeKey}
            lookOf={(col) => noteOf(col.board, col.shown)}
            isBlocking={isBlocking}
            quickAddOf={quickAddInCell}
          />
        )}
        {!grid && shownColumns.map((col, index) => {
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
          const place = drop && drop.state === col.key && dragging ? drop.index : null;
          return (
            <KanbanColumn
              key={col.key}
              projectId={ctx.project.id}
              col={col}
              index={index}
              columnCount={shownColumns.length}
              limit={slices.limitOf(col.key)}
              pinned={pinned}
              onMore={() => slices.more(col.key)}
              common={common}
              factsOf={factsOf}
              cellsOf={cellsOf}
              on={cardGestures}
              dragging={dragging}
              over={over === col.key}
              lineAt={place}
              moving={{ dragging: columnDrag.dragging === col.key, spot: columnDrag.spotOf(col.key) }}
              dropZone={{
                onDragOver: (e) => onDragOverColumn(e, col.key),
                onDragLeave: (e) => leaveDrop(e, col.key),
                onDrop: (e) => onDrop(e, col.key),
              }}
              grip={!board.fallback && !col.provisional && visibleIds.length > 0 ? { ...columnDrag.gripProps(col.key, canRangeColumns && menus.renaming === null), onKeyDown: columnKeys(col.key) } : null}
              done={doneIn(col)}
              canArrange={board.canArrange}
              menuKeys={menuKeysOf(col, index)}
              isIntake={col.key === intakeKey}
              blocking={isBlocking(col)}
              look={noteOf(col, col.shown)}
              onEntry={(key) => onColumnEntry(col.key, key)}
              menus={menus}
              quickAdd={quickAddOf(col)}
              rankAtTop={() => rankForIndex(col.cards, 0)}
              canAdd={!(readOnly || (board.fallback && index > 0) || !createHere(col.key))}
            />
          );
        })}
        {board.canArrange && !grid && (
          <KanbanAddColumn
            projectId={ctx.project.id}
            viewKey={view.key}
            columns={visibleBoard?.columns ?? []}
            allColumns={board.board?.columns ?? []}
            provisional={columns[0]?.provisional === true}
            stepNames={stepColumnNames(workflow)}
            onStarted={() => (focus.startFocus.current = true)}
          />
        )}
        <KanbanColumnDialogs project={ctx.project} scope={scope} open={open} show={show} work={work} sort={sort} gestures={gestures} arrangeColumns={arrangeColumns} moveByKey={moveByKey} arrangeable={arrangeable} filtering={isFilterActive(filter) || hiddenByView} byView={!isFilterActive(filter)} countedIn={countedIn} doneIn={doneIn} />
        <KanbanLookDialogs
          ctx={ctx}
          labels={known ?? []}
          scope={scope}
          open={open}
          show={show}
          look={look}
          display={display}
          start={start}
          setDisplay={setDisplay}
          axes={axes}
          config={config}
          onApplyView={applyView}
          flow={flow}
          workflow={workflow}
          today={today}
          onOpenItem={ctx.openItem}
          onMove={moveFromMenu}
        />
        <KanbanBoardDialogs
          ctx={ctx}
          scope={scope}
          open={open}
          show={show}
          focus={focus}
          guard={guard}
          gestures={gestures}
          labels={labels}
          onLabelsState={onLabelsState}
          onLabelsAnnounce={onLabelsAnnounce}
          closure={closure}
          rules={rulesUi}
          automations={automations}
          templates={templates}
          countedIn={countedIn}
          hiddenCards={hiddenCards}
          hiddenByFilter={hiddenByFilter}
        />
      </div>
      <DueRepeatLayer projectId={ctx.project.id} viewKey={view.key} def={def} skip={copy} writable={!moveLocked && !copy} />
      <AutomationOpenBanner projectId={ctx.project.id} viewKey={view.key} def={def} skip={copy} writable={!moveLocked && !copy} />
      <div className="kanban-foot">
        <KanbanModeNote
          steps={workflow !== null}
          methodName={ctx.method.definition.name}
          copy={board.fallback}
          {...(statusLayout
            ? {
                follow: {
                  mode: followMode(board.board?.statusChoice),
                  canChange: board.canArrange && !copy,
                  noStatusColumn: statusEligibilityHere === 'no-status-column',
                  onChange: () => {
                    statusChoice.clearError();
                    show({ status: true });
                  },
                },
              }
            : {})}
        />
        {!moveLocked && <p className="kanban-hint small muted">{[KEYBOARD_HINT, UNDO_HINT, lanesAxis ? LANES_HINT : null, filterKeys.keys.enabled ? CARD_KEYS_HINT : null].filter(Boolean).join(' ')}</p>}
      </div>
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
