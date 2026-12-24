/**
 * Focus du tableau Kanban (kanban-focus, CH-363 ; T6a ; D3) : une carte déplacée, un en-tête, une fenêtre refermée ou une carte disparue
 * rendent le focus à un contrôle visible, sans jamais le reprendre à un choix fait entre-temps.
 */
import { useEffect, useRef, type RefObject } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import { focusWhenReady } from '../../../components/focus-when-ready';
import { doneCardGone } from './kanban-done-messages';

/** Identifiant de la carte qui contient cet élément (`null` hors carte). */
export function cardIdOf(el: EventTarget | Element | null): string | null {
  return el instanceof HTMLElement ? (el.closest<HTMLElement>('.kanban-card')?.dataset.itemId ?? null) : null;
}

export interface BoardFocus {
  /** Carte à qui rendre le focus dès que sa place change ; `claimFocus` ne le demande que si aucune autre carte n'a été choisie. */
  pendingFocus: RefObject<{ id: string; until: number } | null>;
  claimFocus: (id: string, from?: string) => void;
  /** Une touche est ignorée tant que l'écriture de la précédente n'est pas revenue dans la liste (elle partirait de l'ancien ordre). */
  keyLock: RefObject<{ items: Item[]; until: number } | null>;
  /** Dernier geste au clavier : la carte reprend le focus même après une fenêtre (commentaire, justification). */
  byKeyboard: RefObject<boolean>;
  /** Carte dont la case « Terminé » a le focus. */
  doneFocus: RefObject<{ id: string; ref: string } | null>;
  /** « Commencer avec les étapes de la méthode » vient de créer les colonnes : la première reçoit le focus. */
  startFocus: RefObject<boolean>;
  /** Rend le focus à un contrôle dès qu'il existe (au prochain rendu, 2 s au plus). */
  focusUi: (selector: string) => void;
  focusCardSoon: (id: string) => void;
  /** Case où se trouve la carte du dernier geste : une carte à plusieurs étiquettes est dessinée plusieurs fois (D-550). */
  cardCell: RefObject<{ id: string; cell: string } | null>;
  /** Le menu de la colonne ou du tableau d'où une fenêtre est partie. */
  focusColumnMenu: (columnId: string) => void;
  focusBoardMenu: () => void;
  focusFilter: () => void;
  reset: () => void;
}

export function useBoardFocus({
  boardRef,
  wrapRef,
  firstColumnId,
  showCard,
  setLive,
}: {
  boardRef: RefObject<HTMLElement | null>;
  wrapRef: RefObject<HTMLElement | null>;
  firstColumnId: string | undefined;
  /** Fait apparaître une carte rangée au-delà des cartes affichées (RCI-11) ; `false` si elle n'est pas dans ce cas. */
  showCard: RefObject<(id: string) => boolean>;
  setLive: (text: string) => void;
}): BoardFocus {
  const pendingFocus = useRef<{ id: string; until: number } | null>(null);
  const keyLock = useRef<{ items: Item[]; until: number } | null>(null);
  const byKeyboard = useRef(false);
  const doneFocus = useRef<{ id: string; ref: string } | null>(null);
  const startFocus = useRef(false);
  const uiFocus = useRef<{ selector: string; until: number } | null>(null);
  const cardCell = useRef<{ id: string; cell: string } | null>(null);
  const openButton = (id: string): HTMLElement | null => {
    const all = [...(boardRef.current?.querySelectorAll<HTMLElement>(`.kanban-card[data-item-id="${id}"] .kanban-card-open`) ?? [])];
    const cell = cardCell.current?.id === id ? cardCell.current.cell : null;
    // La case d'arrivée ; sinon l'exemplaire qui a déjà le focus, tant que la liste n'est pas revenue ; sinon le premier.
    const button = all.find((b) => b.closest<HTMLElement>('[data-cell]')?.dataset.cell === cell) ?? all.find((b) => b === document.activeElement) ?? all[0] ?? null;
    if (!button) showCard.current(id);
    return button;
  };
  const focusIn = (selector: string) => wrapRef.current?.querySelector<HTMLElement>(selector)?.focus();

  const claimFocus = (id: string, from: string = id) => {
    const chosen = cardIdOf(document.activeElement);
    if (chosen !== null && chosen !== id && chosen !== from) {
      if (pendingFocus.current?.id === id) pendingFocus.current = null;
      return;
    }
    pendingFocus.current = { id, until: Date.now() + 2500 };
  };

  useEffect(() => {
    const remember = (e: FocusEvent) => {
      const id = cardIdOf(e.target);
      const cell = e.target instanceof HTMLElement ? e.target.closest<HTMLElement>('[data-cell]')?.dataset.cell : undefined;
      if (id !== null && cell !== undefined && pendingFocus.current?.id !== id) cardCell.current = { id, cell };
    };
    document.addEventListener('focusin', remember);
    return () => document.removeEventListener('focusin', remember);
  }, []);

  // Le nœud de la carte change de place quand l'ordre change : le focus est rendu explicitement à la carte déplacée.
  useEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    const active = document.activeElement;
    if (Date.now() > pending.until || (active && active !== document.body && !active.closest('.kanban-card'))) {
      pendingFocus.current = null;
      return;
    }
    const button = openButton(pending.id);
    if (button && document.activeElement !== button) button.focus();
  });

  useEffect(() => {
    const want = uiFocus.current;
    if (!want) return;
    const el = wrapRef.current?.querySelector<HTMLElement>(want.selector);
    if (el) {
      uiFocus.current = null;
      el.focus();
    } else if (Date.now() > want.until) uiFocus.current = null;
  });

  useEffect(() => {
    if (!startFocus.current || firstColumnId === undefined) return;
    startFocus.current = false;
    document.getElementById(`kanban-quick-${firstColumnId}-open`)?.focus();
  });

  // La case d'une carte retirée du tableau pendant qu'elle avait le focus : le focus va au bouton « Filtrer », une phrase le dit.
  useEffect(() => {
    const f = doneFocus.current;
    if (!f || !boardRef.current) return;
    if (boardRef.current.querySelector(`.kanban-card[data-item-id="${f.id}"]`)) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    doneFocus.current = null;
    // Passée après les cartes affichées, elle n'a pas quitté le tableau : elle reparaît et reprend le focus.
    if (showCard.current(f.id)) return claimFocus(f.id);
    focusIn('.kanban-filter-open');
    setLive(doneCardGone(f.ref));
  });

  /** Reprises de 50 ms, 2 s au plus ; le focus n'est pas volé à un autre contrôle choisi entre-temps. */
  const focusCardSoon = (id: string) =>
    void focusWhenReady(() => openButton(id), {
      tries: 40,
      firstMs: 0,
      settle: (button) => {
        const active = document.activeElement;
        const free = !active || active === document.body || !active.isConnected || active.closest('[data-testid="kanban-archive-bar"]') !== null || active.closest('.kanban-card') !== null;
        if (!free) return true;
        button.focus();
        return document.activeElement === button;
      },
    });

  return {
    pendingFocus,
    claimFocus,
    keyLock,
    byKeyboard,
    doneFocus,
    startFocus,
    focusUi: (selector) => {
      uiFocus.current = { selector, until: Date.now() + 2000 };
    },
    focusCardSoon,
    cardCell,
    focusColumnMenu: (columnId) => void window.setTimeout(() => focusIn(`.kanban-col[data-column-id="${columnId}"] [data-testid="kanban-col-menu"]`), 0),
    focusBoardMenu: () => void window.setTimeout(() => focusIn('[data-testid="kanban-board-menu"]'), 0),
    focusFilter: () => focusIn('.kanban-filter-open'),
    reset: () => {
      doneFocus.current = null;
      startFocus.current = false;
      uiFocus.current = null;
    },
  };
}
