/**
 * Glisser et clavier des colonnes du tableau (T6a, UC-16) : l'en-tête est la prise (`draggable`), jamais le nom en cours de renommage ni
 * un bouton. Le glisser d'une colonne porte son **propre type de données** (`application/x-pos-column`) : les gestionnaires de cartes
 * l'ignorent, et celui-ci ignore un glisser de carte (`text/plain`). Le trait d'insertion est porté par la colonne voisine (aucune mise en
 * page ajoutée). Aucun appel à l'API ici : l'écran reçoit « la colonne X va à l'index N parmi les autres » et écrit.
 */
import { useRef, useState, type DragEvent, type HTMLAttributes, type KeyboardEvent, type RefObject } from 'react';
import { COLUMN_DRAG_TYPE, columnDropIndex, dragCarriesColumn } from '../../../../core/domain/board-arrange';

type HeaderProps = HTMLAttributes<HTMLElement> & { draggable?: boolean };

export interface ColumnDrag {
  dragging: string | null;
  /** Trait d'insertion de la colonne `id` : avant elle, après elle, ou rien. */
  spotOf(id: string): 'before' | 'after' | undefined;
  /** À poser sur l'en-tête (ou la bande) : prise de glisser. `enabled` faux : rien (aucune prise, aucun curseur). */
  gripProps(id: string, enabled: boolean): HeaderProps;
  /** À poser sur le conteneur des colonnes. */
  boardProps: { onDragOver(e: DragEvent<HTMLElement>): void; onDrop(e: DragEvent<HTMLElement>): void; onDragLeave(e: DragEvent<HTMLElement>): void };
  reset(): void;
}

/** Alt + Maj + flèche gauche ou droite : -1, 1 ; 0 sinon. Ignorée dans un champ de saisie. */
export function columnArrowKey(e: Pick<KeyboardEvent, 'altKey' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'key' | 'target'>): -1 | 0 | 1 {
  if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return 0;
  const target = e.target as HTMLElement | null;
  if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return 0;
  return e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
}

export function useColumnDrag(a: { boardRef: RefObject<HTMLElement | null>; visibleIds: readonly string[]; onDropAt(id: string, index: number): void; viewKey: string }): ColumnDrag {
  const [dragging, setDragging] = useState<string | null>(null);
  const [index, setIndex] = useState<number | null>(null);
  const fromControl = useRef(false);
  const lastView = useRef(a.viewKey);
  // Un glisser commencé sur un autre tableau ne survit pas au changement de tableau (leçon 6).
  if (lastView.current !== a.viewKey) {
    lastView.current = a.viewKey;
    if (dragging !== null) setDragging(null);
    if (index !== null) setIndex(null);
  }
  const others = a.visibleIds.filter((id) => id !== dragging);

  const boxes = () =>
    Array.from(a.boardRef.current?.querySelectorAll<HTMLElement>('.kanban-col[data-column-id]') ?? []).map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.dataset.columnId ?? '', left: r.left, right: r.right };
    });
  const reset = () => {
    setDragging(null);
    setIndex(null);
    fromControl.current = false;
  };

  return {
    dragging,
    spotOf: (id) => {
      if (dragging === null || index === null || others.length === 0) return undefined;
      if (index < others.length) return others[index] === id ? 'before' : undefined;
      return others[others.length - 1] === id ? 'after' : undefined;
    },
    gripProps: (id, enabled) =>
      enabled
        ? {
            draggable: true,
            onMouseDown: (e) => {
              // Le nom (bouton « Renommer ») est une prise comme le reste de l'en-tête ; le menu et les champs de saisie n'en sont jamais.
              fromControl.current = !!(e.target as HTMLElement).closest('input, textarea, select, a, .menu-anchor, [data-testid="kanban-col-menu"]');
            },
            onDragStart: (e) => {
              if (fromControl.current || (e.target as HTMLElement) !== e.currentTarget) {
                // Le menu ou un champ n'est pas une prise : le glisser n'est pas lancé (le glisser d'une carte voisine non plus).
                if (fromControl.current) e.preventDefault();
                return;
              }
              e.dataTransfer.setData(COLUMN_DRAG_TYPE, id);
              e.dataTransfer.effectAllowed = 'move';
              setDragging(id);
            },
            onDragEnd: reset,
          }
        : {},
    boardProps: {
      onDragOver: (e) => {
        if (!dragCarriesColumn(Array.from(e.dataTransfer.types))) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        const next = columnDropIndex(e.clientX, boxes(), dragging);
        setIndex((i) => (i === next ? i : next));
      },
      onDragLeave: (e) => {
        if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
        setIndex(null);
      },
      onDrop: (e) => {
        if (!dragCarriesColumn(Array.from(e.dataTransfer.types))) return;
        e.preventDefault();
        const id = e.dataTransfer.getData(COLUMN_DRAG_TYPE) || dragging;
        const at = columnDropIndex(e.clientX, boxes(), id);
        reset();
        if (id && a.visibleIds.includes(id)) a.onDropAt(id, at);
      },
    },
    reset,
  };
}
