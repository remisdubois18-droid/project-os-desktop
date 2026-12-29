/** Gestes sur une carte archivée ou sur toute une colonne du tableau : archiver, restaurer, déplacer, trier, copier, choisir la colonne d'accueil. */
import type { Item } from '../../../../core/contracts/entities';
import { asNew } from '../../../../core/domain/happened-fields';
import { ranksToAppend } from '../../../../core/domain/board-archive';
import { rankAfterSource } from '../../../../core/domain/board-arrange';
import { planRestore, planSort, SORT_EMPTY_MESSAGE, type SortKind } from '../../../../core/domain/board-sort';
import { RANK_OVERFLOW_MESSAGE } from '../../../../core/domain/rank';
import { call, toApiError, withBatch, type Atomic } from '../../../api/client';
import type { CopyCall } from './card-copy-run';
import { copyColumn } from './column-copy-run';
import { undoGroupMove, type GroupMove } from './group-undo';
import { archiveAllFailed, archiveColumnFailed, archiveFailed, cardsArchivedAnnouncement, cardsMovedAnnouncement, cardsRestoredAnnouncement, columnArchivedAnnouncement, intakeFailed, intakeSetAnnouncement, intakeTooMany, moveAllFailed, restoreFailed } from './kanban-archive-messages';
import { unplacedIds } from './kanban-arrange-gestures';
import { columnCopied, columnCopyFailed } from './kanban-copy-messages';
import type { BoardScope, DoneColumn } from './kanban-scope';
import { copiedMessage } from './kanban-select-messages';
import { SORT_ALREADY, sortFailed, sortGone, sortedAnnouncement, undoDone, undoFailed } from './kanban-sort-messages';
import { groupedKept } from './kanban-status-messages';
import { UNDO_MOVE, groupBack } from './kanban-undo-messages';
import type { BoardFocus } from './use-board-focus';
import type { BoardMenus } from './use-board-menus';
import type { BoardWindows, ShowWindow } from './use-board-windows';
import type { BoardWork, SetWork } from './use-board-work';
import type { MoveUndo } from './use-move-undo';
import { readColumn, type SortState, type SortUndo } from './use-sort-state';
import { groupedMoveSplit } from './use-status-follow';

export interface ColumnTools {
  open: BoardWindows;
  show: ShowWindow;
  work: BoardWork;
  setWork: SetWork;
  sort: SortState;
  menus: BoardMenus;
  focus: BoardFocus;
  limitNote: (to: DoneColumn | undefined, itemId: string) => string | null;
  /** Suite des gestes que Ctrl + Z défait. */
  moveUndo: MoveUndo;
}

export function columnGestures(scope: BoardScope, { open, show, work, setWork, sort, menus, focus, limitNote, moveUndo }: ColumnTools) {
  const { projectId, view, def, inBoard, board, archive, statusLayout, columns, intakeKey, moveLocked, toast, setLive } = scope;
  const { undo } = work;
  const { bulk } = open;
  const { claimFocus, pendingFocus, focusCardSoon, focusBoardMenu, focusColumnMenu, focusUi } = focus;
  /** Archive la carte ; le focus passe à la carte suivante, sinon à la précédente, sinon au « Menu » de la colonne ; « Annuler » la restaure à sa place. */
  const archiveCard = async (item: Item, column: { key: string; shown: Item[] }) => {
    const at = column.shown.findIndex((c) => c.id === item.id);
    const neighbour = column.shown[at + 1] ?? column.shown[at - 1];
    setWork({ archiving: item.id });
    try {
      await archive.archive([item.id]);
      setWork({ undo: { ids: [item.id], id: item.id, ref: item.ref, title: item.title } });
      setLive(`${item.ref} archivée.`);
      // kanban-focus R3 : la voisine ne reprend pas le focus que la personne a mis sur une autre carte pendant l'archivage.
      if (neighbour) claimFocus(neighbour.id, item.id);
      else menus.closeTop(column.key);
    } catch (e) {
      const message = archiveFailed(item.ref, toApiError(e).message);
      setLive(message);
      toast.error(message);
    } finally {
      setWork({ archiving: null });
    }
  };
  const undoArchive = async () => {
    if (!undo) return;
    setWork({ archiving: undo.id });
    try {
      await archive.restore(undo.ids.map((itemId) => ({ itemId, columnId: null })));
      pendingFocus.current = { id: undo.ids[0]!, until: Date.now() + 2500 };
      // Le bouton « Annuler » a le focus tant que le message est affiché : si un rendu passe avant son retrait, le focus en attente est
      // abandonné. On le rend donc aussi explicitement, par petites reprises, dès que la carte restaurée est dans le tableau.
      focusCardSoon(undo.ids[0]!);
      setLive(undo.many ? cardsRestoredAnnouncement(undo.many.count) : `${undo.ref} restaurée.`);
      setWork({ undo: null });
    } catch (e) {
      const message = restoreFailed(undo.many ? `${undo.many.count} cartes` : undo.ref, toApiError(e).message);
      setLive(message);
      toast.error(message);
    } finally {
      setWork({ archiving: null });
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
    const unplaced = unplacedIds(scope);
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
  const closeBulk = () => {
    const id = bulk?.columnId;
    show({ bulk: null });
    if (id) focusColumnMenu(id);
  };
  /** Archive toutes les cartes de la colonne (liste comparée à l'état réel par le service) ; « Annuler » les restaure toutes à leur place. */
  const confirmArchiveAll = async (col: DoneColumn) => {
    if (!archive.canWrite) return;
    const ids = col.cards.map((c) => c.id);
    setWork({ bulk: true });
    try {
      await archive.archiveColumnCards(col.key, ids);
      setWork({ undo: { ids, id: col.key, ref: '', title: '', many: { count: ids.length, column: col.label } } });
      setLive(cardsArchivedAnnouncement(ids.length, col.label));
    } catch (e) {
      const message = archiveAllFailed(col.label, toApiError(e).message);
      setLive(message);
      toast.error(message);
    } finally {
      setWork({ bulk: false });
      closeBulk();
    }
  };
  /** Déplace toutes les cartes de la colonne à la fin de la colonne d'arrivée, dans l'ordre d'avant (places absolues) ; aucune étape n'est touchée. */
  const confirmMoveAll = async (from: DoneColumn, toKey: string) => {
    const to = columns.find((c) => c.key === toKey);
    // Déplacer ne demande pas le droit d'archiver : l'entrée du menu a déjà regardé le bon droit.
    if (!to) return;
    setWork({ bulk: true });
    try {
      const last = [...to.cards].reverse().find((c) => !!c.rank)?.rank ?? null;
      const ranks = ranksToAppend(last, from.cards.length);
      await archive.moveAllCards(from.key, to.key, from.cards.map((c, i) => ({ itemId: c.id, rank: ranks[i]! })));
      // l3-6 : en « Oui », vers une colonne-statut, une carte d'un autre statut est rangée mais reste affichée dans la colonne de son statut.
      const { moved, kept } = groupedMoveSplit(from.cards, to.key, statusLayout);
      const text = [moved > 0 ? cardsMovedAnnouncement(moved, from.label, to.label) : null, kept > 0 ? groupedKept(kept, to.label) : null].filter(Boolean).join(' ');
      const move: GroupMove = {
        projectId, viewKey: view.key,
        after: from.cards.map((c, i) => ({ itemId: c.id, columnId: to.key, rank: ranks[i]! })),
        // Une carte sans rang d'origine garde celui qu'elle a reçu : sa colonne revient, pas sa position.
        before: from.cards.map((c, i) => ({ itemId: c.id, columnId: from.key, rank: c.rank || ranks[i]! })),
      };
      const run = moveUndo.push({
        viewKey: view.key,
        undo: async () => {
          const result = await undoGroupMove(move, withBatch);
          return { done: result.back > 0, text: groupBack(result) };
        },
      });
      setLive(text);
      toast.success(text, { group: 'kanban-move', actions: [{ label: UNDO_MOVE, run }] });
    } catch (e) {
      const message = moveAllFailed(from.label, e instanceof Error && e.message === RANK_OVERFLOW_MESSAGE ? RANK_OVERFLOW_MESSAGE : toApiError(e).message);
      setLive(message);
      toast.error(message);
    } finally {
      setWork({ bulk: false });
      closeBulk();
    }
  };
  const closeSort = () => {
    const id = sort.columnId;
    sort.close();
    setWork({ sortError: null });
    if (id) focusColumnMenu(id);
  };
  /** Trie la colonne : relit la colonne entière (filtre ignoré), calcule l'ordre, envoie des rangs absolus ; propose « Annuler ». */
  const confirmSort = async (col: DoneColumn, kind: SortKind) => {
    setWork({ sorting: true, sortError: null });
    try {
      const cards = await readColumn(projectId, view.key, col.key, def, inBoard, archive);
      const plan = planSort(cards, kind);
      if (!plan.ok) throw new Error(plan.message);
      if (plan.same) {
        setLive(SORT_ALREADY);
        closeSort();
        return;
      }
      await call('board.sortColumn', { projectId: projectId, viewKey: view.key, columnId: col.key, criterion: kind, cards: plan.cards });
      const done: SortUndo = { columnId: col.key, label: col.label, criterion: kind, before: plan.before };
      done.step = { viewKey: view.key, undo: () => sort.restore.current!(done) };
      moveUndo.push(done.step);
      sort.setUndo(done);
      setLive(sortedAnnouncement(col.label, kind));
      closeSort();
    } catch (e) {
      const reason = e instanceof Error && !(e as { code?: unknown }).code ? e.message : toApiError(e).message;
      const message = sortFailed(col.label, reason);
      setWork({ sortError: message });
      setLive(message);
      toast.error(message);
    } finally {
      setWork({ sorting: false });
    }
  };
  const closeCopy = () => {
    const id = sort.copyId;
    sort.closeCopy();
    setWork({ copyError: null });
    if (id) focusColumnMenu(id);
  };
  /** Copie la colonne, avec ou sans ses cartes, en entier ou pas du tout (`column-copy-run.ts`, DATA-01, D-351). */
  const confirmCopy = async (col: DoneColumn, choice: { name: string; withCards: boolean }) => {
    if (moveLocked && choice.withCards) return;
    setWork({ copying: true, copyError: null });
    let newId: string | null = null;
    try {
      const rank = rankAfterSource(board.board?.columns ?? [], col.key);
      if (!rank.ok) throw new Error(rank.message);
      const cards = choice.withCards ? col.cards.map((item) => ({ item: asNew(def, item), type: def.objectTypes.find((t) => t.key === item.typeKey)!, rank: item.rank })) : [];
      const base: CopyCall = (m, p) => (call as (m: string, p: unknown) => Promise<unknown>)(m, p);
      const result = await copyColumn(base, withBatch as unknown as Atomic<CopyCall>, { projectId: projectId, viewKey: view.key, sourceId: col.key, label: choice.name, rank: rank.rank, cards });
      newId = result.id;
      const text = choice.withCards ? `${columnCopied(col.label, choice.name)} ${copiedMessage(result.results.length, cards.length)}` : columnCopied(col.label, choice.name);
      setLive(text);
      focusUi(`.kanban-col[data-column-id="${newId}"] .kanban-col-header`);
      sort.closeCopy();
      setWork({ copyError: null });
    } catch (e) {
      const reason = e instanceof Error && !(e as { code?: unknown }).code ? e.message : toApiError(e).message;
      const message = columnCopyFailed(reason);
      setWork({ copyError: message });
      setLive(message);
      toast.error(message);
    } finally {
      setWork({ copying: false });
    }
  };
  /** Relit la colonne, ne remet que les cartes qui y sont encore (anciens rangs), et dit les autres. */
  sort.restore.current = async (u) => {
    const now = await readColumn(projectId, view.key, u.columnId, def, inBoard, archive);
    const plan = planRestore(u.before, now);
    if (plan.ok) await call('board.sortColumn', { projectId: projectId, viewKey: view.key, columnId: u.columnId, criterion: 'restore', cards: plan.cards });
    sort.dropUndo(u);
    return plan.ok ? { done: true, text: undoDone(u.label, plan.skipped) } : { done: false, text: undoFailed(plan.message === SORT_EMPTY_MESSAGE ? sortGone(u.label) : plan.message) };
  };
  const undoSort = async () => {
    const u = sort.undo;
    if (!u) return;
    setWork({ sorting: true });
    try {
      const { done, text } = await sort.restore.current!(u);
      setLive(text);
      if (!done) toast.error(text);
      if (u.step) moveUndo.forget(u.step);
      focusColumnMenu(u.columnId);
    } catch (e) {
      const message = undoFailed(e instanceof Error && !(e as { code?: unknown }).code ? e.message : toApiError(e).message);
      setLive(message);
      toast.error(message);
    } finally {
      setWork({ sorting: false });
    }
  };
  const closeArchivePanel = () => {
    show({ archive: false });
    focusBoardMenu();
  };
  /** Limite de la colonne d'arrivée d'une carte restaurée : signalée, jamais un refus. */
  const restoredLimitNote = (itemId: string, columnId: string | null): string | null => {
    const key = columnId ?? archive.cards.find((c) => c.itemId === itemId)?.columnId ?? intakeKey ?? columns[0]?.key;
    return limitNote(columns.find((c) => c.key === key), itemId);
  };
  return { archiveCard, undoArchive, archiveColumn, setIntake, closeBulk, confirmArchiveAll, confirmMoveAll, closeSort, confirmSort, closeCopy, confirmCopy, undoSort, closeArchivePanel, restoredLimitNote };
}
