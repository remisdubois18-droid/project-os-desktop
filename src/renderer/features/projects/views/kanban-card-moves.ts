/** Déplacer une carte du tableau Kanban, au glisser ou avec Alt + flèches : ranger, réordonner, ou changer le statut quand le projet suit les colonnes (D-293). */
import type { DragEvent, KeyboardEvent, RefObject } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import { dragCarriesColumn } from '../../../../core/domain/board-arrange';
import { dropIntent } from '../../../../core/domain/board-status';
import { RANK_OVERFLOW_MESSAGE } from '../../../../core/domain/rank';
import { call, toApiError } from '../../../api/client';
import { planFilteredDrop, planFilteredKeyMove } from './kanban-filter';
import { FOLD_SKIPPED } from './kanban-fold-messages';
import { announceEdge, announcePosition } from './kanban-messages';
import { indexInColumn, insertionIndex, type KeyDirection } from './kanban-order';
import type { BoardScope, DoneColumn } from './kanban-scope';
import { publishCardMoved } from './rules-events';
import type { BoardFocus } from './use-board-focus';
import type { LimitGuard } from './use-limit-guard';
import type { useStatusDrop } from './use-status-follow';

/** kanban-focus (CH-363) : annonce d'une touche Alt + flèche ignorée tant que le geste précédent n'est pas revenu dans la liste. */
const KEY_BUSY = 'Déplacement en cours : réessayez dans un instant.';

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
}

export function cardMoves(scope: BoardScope, tools: MoveTools) {
  const { projectId, view, board, allItems, items, columns, shownColumns, statusLayout, moveLocked, toast, setLive } = scope;
  const { guard, statusDrop, stateLabels, foldedNow, limitNote, limitAskFor, say } = tools;
  const { dragging, setDragging, setOver, setDrop, pointerY } = tools.drag;
  const { byKeyboard, claimFocus, keyLock, pendingFocus } = tools.focus;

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
      publishCardMoved(projectId, item.id); // T12a : réveille les règles de la personne (jamais celles d'un geste groupé, d'une copie ni d'un tri)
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
    if (keyLock.current && keyLock.current.items === allItems && Date.now() < keyLock.current.until) {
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
      keyLock.current = { items: allItems, until: Date.now() + 2000 };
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
  return { onDragOverColumn, onDrop, onCardKey };
}
