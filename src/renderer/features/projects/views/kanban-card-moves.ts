/** Déplacer une carte du tableau Kanban, au glisser ou avec Alt + flèches : ranger, réordonner, ou changer le statut quand le projet suit les colonnes (D-293). */
import type { DragEvent, KeyboardEvent, RefObject } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import { dragCarriesColumn } from '../../../../core/domain/board-arrange';
import { dropIntent } from '../../../../core/domain/board-status';
import { RANK_OVERFLOW_MESSAGE } from '../../../../core/domain/rank';
import { call, toApiError, withBatch } from '../../../api/client';
import { refusal } from '../../../api/refusal';
import { planFilteredDrop, planFilteredKeyMove } from './kanban-filter';
import { FOLD_SKIPPED } from './kanban-fold-messages';
import { announceEdge, announcePosition } from './kanban-messages';
import { statusRelayed } from './kanban-status-messages';
import { UNDO_MOVE } from './kanban-undo-messages';
import { indexInColumn, insertionIndex, type KeyDirection } from './kanban-order';
import type { BoardScope, DoneColumn } from './kanban-scope';
import { publishCardMoved } from './rules-events';
import type { BoardFocus } from './use-board-focus';
import type { LimitGuard } from './use-limit-guard';
import type { DoneMove, SideWrite } from './move-undo';
import type { MoveUndo } from './use-move-undo';
import type { useStatusDrop } from './use-status-follow';

export const ARROWS: Readonly<Record<string, KeyDirection | undefined>> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
/** kanban-focus (CH-363) : annonce d'une touche Alt + flèche ignorée tant que le geste précédent n'est pas revenu dans la liste. */
const KEY_BUSY = 'Déplacement en cours : réessayez dans un instant.';

export interface CardMove {
  item: Item;
  /** Colonne du tableau où va la carte ; `null` : elle garde la sienne. */
  column: DoneColumn | null;
  plan: { rank: string | null; position: number; total: number };
  /** Nom de l'endroit d'arrivée, pour l'annonce et le message. */
  label: string;
  /** Nom de l'endroit de départ, quand ce n'est pas celui de la colonne (tableau regroupé). */
  fromLabel?: string;
  /** Phrase ajoutée à l'annonce. */
  note?: string | null;
  also?: SideWrite | undefined;
  /** Valeurs que le changement de groupe écrit : elles peuvent sortir la carte de la condition de la vue. */
  fields?: Item['fields'];
}

export interface CardDrag {
  dragging: string | null;
  setDragging: (id: string | null) => void;
  setOver: (state: string | null) => void;
  setDrop: (next: (now: { state: string; index: number } | null) => { state: string; index: number } | null) => void;
  /** Dernière position du pointeur : le défilement continue même quand la main ne bouge plus. */
  pointerY: RefObject<number | null>;
}

export interface MoveTools {
  drag: CardDrag;
  focus: BoardFocus;
  guard: LimitGuard;
  statusDrop: ReturnType<typeof useStatusDrop>;
  stateLabels: Readonly<Record<string, string>>;
  foldedNow: ReadonlySet<string>;
  /** Phrase quand le geste fait atteindre la limite de la colonne d'arrivée ; `limitAskFor` : confirmation demandée avant. */
  limitNote: (to: DoneColumn | undefined, itemId: string) => string | null;
  limitAskFor: (to: DoneColumn | undefined, item: Item) => string | null;
  say: (announce: string | null, note: string | null) => void;
  /** Phrase quand la carte, telle qu'elle sera, sort de la condition de la vue (D-597). */
  leavesView: (now: Item, next: Item) => string | null;
  undo: MoveUndo;
}

export function cardMoves(scope: BoardScope, tools: MoveTools) {
  const { projectId, view, def, board, allItems, items, columns, shownColumns, statusLayout, moveLocked, toast, setLive } = scope;
  const { guard, statusDrop, stateLabels, foldedNow, limitNote, limitAskFor, say, leavesView, undo } = tools;
  const { dragging, setDragging, setOver, setDrop, pointerY } = tools.drag;
  const { byKeyboard, claimFocus, keyLock, pendingFocus } = tools.focus;

  /** Rangement brut d'une carte dans ce tableau (`null` : aucun). */
  const rawPlacement = (itemId: string): string | null => board.board?.placements.find((p) => p.itemId === itemId)?.columnId ?? null;

  /** Retient le geste validé ; rend de quoi porter « Annuler » sur son annonce. */
  const keep = ({ item, column, plan, also, fromLabel }: CardMove, landed: Item, state: string | null = null, next?: DoneMove['next']) => {
    const from = columns.find((c) => c.cards.some((x) => x.id === item.id));
    const run = undo.remember({
      viewKey: view.key,
      item,
      rawColumn: rawPlacement(item.id),
      fromColumn: from && !from.provisional ? { key: from.key, label: from.label } : null,
      fromLabel,
      toColumn: column && column.key !== from?.key ? column.key : null,
      rank: plan.rank,
      state,
      landed,
      changes: also?.changes ?? [],
      base: also?.base,
      next,
    });
    // Le statut d'un document ou d'une réunion ne s'annule pas (D-605) : le bouton n'est pas proposé.
    const traits = state === null ? [] : (def.objectTypes.find((t) => t.key === item.typeKey)?.traits ?? []);
    const undoable = !traits.includes('document') && !traits.includes('meeting');
    return { group: 'kanban-move', ...(undoable ? { actions: [{ label: UNDO_MOVE, run }] } : {}) };
  };

  /** Les valeurs du groupe d'arrivée ont réveillé un automatisme, qui a changé le statut : la carte n'est plus dans cette colonne. */
  const relayed = (item: Item, after: Item): string | null => (after.state === item.state ? null : statusRelayed(item.ref, stateLabels[after.state ?? ''] ?? ''));

  /** Change la place d'une carte dans sa colonne, et ses valeurs quand elle change de groupe. */
  const reorder = async (move: CardMove, announce: string): Promise<boolean> => {
    const { item, plan: { rank }, label, also } = move;
    let said: string | null = null;
    try {
      if (!also) {
        await call('items.reorder', { id: item.id, rank: rank! });
        keep(move, item); // même colonne : pas d'annonce à l'écran, Ctrl + Z seulement
      } else {
        const after = await withBatch(async (inBatch) => {
          const now = await also.write(inBatch, item);
          if (rank) await inBatch('items.reorder', { id: item.id, rank });
          return now;
        });
        also.written();
        toast.success(relayed(item, after) ?? `${item.ref} → ${label}`, keep(move, after));
        if (byKeyboard.current) claimFocus(item.id);
        said = relayed(item, after);
      }
      setLive(said ?? announce);
      return true;
    } catch (e) {
      const { title, lines } = refusal(toApiError(e));
      toast.error(title, lines);
      return false;
    }
  };

  /**
   * Range la carte dans une colonne, à la position `rank` si elle est donnée. Aucune étape n'est écrite (`board.placeCard` ne
   * passe jamais par les règles d'étape, D-66) : la carte garde son étape, le tableau de bord et les rappels ne bougent pas.
   * Rend `true` si la carte a bougé.
   */
  const place = async (move: CardMove, to: DoneColumn, announce: string): Promise<boolean> => {
    const { item, plan: { rank }, label, also } = move;
    if (moveLocked || to.provisional) return false;
    try {
      const limitAsk = limitAskFor(to, item);
      if (limitAsk && !(await guard.ask(limitAsk))) return false;
      const placement = { itemId: item.id, viewKey: view.key, columnId: to.key, ...(rank ? { rank } : {}) };
      let after = item;
      if (!also) await call('board.placeCard', placement);
      else
        after = await withBatch(async (inBatch) => {
          const now = await also.write(inBatch, item);
          await inBatch('board.placeCard', placement);
          return now;
        });
      also?.written();
      publishCardMoved(projectId, item.id); // T12a : réveille les règles de la personne (jamais celles d'un geste groupé, d'une copie ni d'un tri)
      statusDrop.dismiss(); // l3-6 : un panneau de refus d'une autre carte n'a plus lieu d'être
      toast.success(relayed(item, after) ?? `${item.ref} → ${label}`, keep(move, after));
      say(relayed(item, after) ?? announce, limitNote(to, item.id));
      if (byKeyboard.current) claimFocus(item.id);
      return true;
    } catch (e) {
      const { title, lines } = refusal(toApiError(e));
      toast.error(title, lines);
      return false;
    }
  };

  /** Fait un déplacement décidé : ranger, réordonner, ou changer le statut quand la colonne d'arrivée en porte un autre (D-293). */
  const commit = async (asked: CardMove): Promise<boolean> => {
    const { item, column, plan, label, also } = asked;
    const origin = columns.find((c) => c.cards.some((x) => x.id === item.id));
    const goes = column && origin?.key !== column.key && statusLayout ? dropIntent({ state: item.state, columnId: origin?.key ?? null }, column.key, statusLayout) : null;
    const left = leavesView(item, { ...item, fields: { ...item.fields, ...asked.fields }, ...(goes?.kind === 'transition' ? { state: goes.to } : {}) });
    const move = left ? { ...asked, note: [asked.note, left].filter(Boolean).join(' ') } : asked;
    const announce = [announcePosition(item.ref, plan.position, plan.total, label), move.note].filter(Boolean).join(' ');
    const from = origin;
    if (!column || from?.key === column.key) return plan.rank || also ? reorder(move, announce) : false;
    const intent = goes;
    if (intent?.kind !== 'transition') return place(move, column, announce);
    const note = [move.note, limitNote(column, item.id)].filter(Boolean).join(' ') || null;
    return statusDrop.start({ item, to: intent.to, stateLabels, column: { key: column.key, label }, fromColumnLabel: from?.label ?? '', rawColumn: rawPlacement(item.id), rank: plan.rank, position: plan.position, total: plan.total, limitAsk: limitAskFor(column, item), note, also, onWritten: (before, after, next) => toast.success(after.state === intent.to ? `${item.ref} → ${label}` : statusRelayed(item.ref, stateLabels[after.state ?? ''] ?? ''), keep({ ...move, item: before }, after, intent.to, next)) });
  };

  const failure = (e: unknown) => toast.error(e instanceof Error && e.message === RANK_OVERFLOW_MESSAGE ? RANK_OVERFLOW_MESSAGE : 'Cette carte ne peut pas être placée ici.');

  /** Place visée dans la colonne entière : seules les cartes affichées ont une boîte, la suite de la liste est après la dernière. */
  const indexAt = (section: HTMLElement, clientY: number, shown: readonly Item[]): number => {
    const boxes = Array.from(section.querySelectorAll<HTMLElement>('.kanban-card')).map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.dataset.itemId ?? '', top: r.top, bottom: r.bottom };
    });
    return indexInColumn(insertionIndex(clientY, boxes, dragging), boxes, shown, dragging);
  };

  const onDragOverColumn = (e: DragEvent<HTMLElement>, state: string) => {
    if (dragCarriesColumn(Array.from(e.dataTransfer.types))) return; // un glisser de colonne n'est jamais une carte
    e.preventDefault();
    setOver(state);
    const index = indexAt(e.currentTarget, e.clientY, shownColumns.find((c) => c.key === state)?.shown ?? []);
    setDrop((d) => (d && d.state === state && d.index === index ? d : { state, index }));
  };

  const onDrop = (e: DragEvent<HTMLElement>, state: string) => {
    if (dragCarriesColumn(Array.from(e.dataTransfer.types))) return; // la colonne est déposée par le tableau, pas par une colonne
    e.preventDefault();
    setOver(null);
    setDrop(() => null);
    pointerY.current = null;
    byKeyboard.current = false;
    if (moveLocked) return;
    const id = e.dataTransfer.getData('text/plain') || dragging;
    const item = items.find((i) => i.id === id);
    setDragging(null);
    if (!item) return;
    const column = shownColumns.find((c) => c.key === state)!;
    try {
      const plan = planFilteredDrop(column.cards, column.shown, item, indexAt(e.currentTarget, e.clientY, column.shown));
      if (plan.noop) return;
      void commit({ item, column, plan, label: column.label });
    } catch (err) {
      failure(err);
    }
  };

  /**
   * Un déplacement au clavier à la fois : rend ce qui le termine, ou `null` tant que le précédent n'est pas revenu dans la liste
   * (kanban-focus R2 : la touche reste ignorée, elle partirait de l'ancien ordre, mais une phrase le dit).
   */
  const startKeyMove = (): ((item: Item) => (done: boolean) => void) | null => {
    byKeyboard.current = true;
    if (keyLock.current && keyLock.current.items === allItems && Date.now() < keyLock.current.until) {
      setLive(KEY_BUSY);
      return null;
    }
    return (item) => {
      pendingFocus.current = { id: item.id, until: Date.now() + 2500 };
      keyLock.current = { items: allItems, until: Date.now() + 2000 };
      return (done) => {
        if (!done) keyLock.current = null;
      };
    };
  };

  /** Alt + flèches : haut / bas = une place dans la colonne ; gauche / droite = colonne voisine, en bas. */
  const onCardKey = (e: KeyboardEvent<HTMLElement>, item: Item) => {
    if (moveLocked || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const direction = ARROWS[e.key];
    if (!direction) return;
    e.preventDefault();
    const begin = startKeyMove();
    if (!begin) return;
    const here = columns.find((c) => c.cards.some((x) => x.id === item.id));
    const label = here?.label ?? '';
    try {
      const openColumns = shownColumns.filter((c) => !foldedNow.has(c.key));
      const plan = planFilteredKeyMove(openColumns, item.id, direction);
      if (!plan) return;
      if (plan.kind === 'edge') {
        setLive(announceEdge(plan.edge, item.ref, label));
        return;
      }
      const release = begin(item);
      if (plan.kind === 'reorder') void commit({ item, column: null, plan, label }).then(release);
      else {
        const target = columns.find((c) => c.key === plan.to)!;
        const skipped = Math.abs(columns.indexOf(target) - columns.indexOf(here!)) > 1;
        void commit({ item, column: target, plan, label: target.label, note: skipped ? FOLD_SKIPPED : null }).then(release);
      }
    } catch (err) {
      failure(err);
    }
  };
  /** Un geste à la souris : la carte ne reprend pas le focus. */
  const byPointer = () => {
    byKeyboard.current = false;
  };
  return { onDragOverColumn, onDrop, onCardKey, commit, indexAt, startKeyMove, byPointer, failure };
}
