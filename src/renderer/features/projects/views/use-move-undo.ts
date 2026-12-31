/**
 * Annuler un déplacement (D-605, UC-16) : la dernière carte déplacée revient à sa place, avec son statut et ses valeurs d'avant. Un
 * déplacement de plusieurs cartes et un tri prennent leur tour dans la même suite (`undo-stack.ts`) : Ctrl + Z défait toujours le dernier
 * geste. Bouton « Annuler » de l'annonce, ou Ctrl + Z sur le tableau (dix gestes au plus, oubliés en changeant de tableau). Seulement si
 * la carte est encore telle que le geste l'a laissée : un changement fait depuis n'est jamais écrasé.
 */
import { keyForWindow } from '../../../components/covering-window';
import { useEffect, useRef } from 'react';
import { withBatch } from '../../../api/client';
import { lastGestures } from '../../../components/undo/last-gestures';
import { undoWithGesture } from '../status-repeat/status-repeat-screen';
import { undoMove, type DoneMove } from './move-undo';
import { movedBack, UNDO_CHANGED_SINCE } from './kanban-undo-messages';
import { undoStack, type UndoStack, type UndoVoice } from './undo-stack';

export interface MoveUndo extends Pick<UndoStack, 'push' | 'forget' | 'has' | 'last'> {
  /** Retient un déplacement validé et rend le geste « Annuler » de son annonce. */
  remember: (move: DoneMove) => () => void;
}

export function useMoveUndo(a: UndoVoice & { projectId: string; viewKey: string }): MoveUndo {
  const latest = useRef(a);
  latest.current = a;
  const kept = useRef<UndoStack | null>(null);
  const stack = (kept.current ??= undoStack(() => latest.current));
  useEffect(() => stack.clear(), [stack, a.projectId, a.viewKey]);

  // Après un glisser à la souris, le focus n'est pas sur le tableau : la touche s'écoute sur la page, hors saisie et hors fenêtre.
  useEffect(() => {
    if (!a.active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.altKey || e.shiftKey || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target?.closest('input:not([type="checkbox"]), textarea, select, [contenteditable="true"]') || keyForWindow(target)) return;
      e.preventDefault();
      void stack.last();
    };
    const release = lastGestures.takeOver();
    window.addEventListener('keydown', onKey);
    return () => {
      release();
      window.removeEventListener('keydown', onKey);
    };
  }, [a.active, stack]);

  return {
    remember: (move) =>
      stack.push({
        viewKey: move.viewKey,
        undo: async () => {
          const { ref, id } = move.item;
          // Avant d'ouvrir le lot : une création encore en cours attendrait sa fin.
          const next = (await move.next) ?? null;
          // L'action suivante d'une tâche qui se répète part avec le geste (D-564), dans le même lot.
          const said = await withBatch(async (inBatch) => ((await undoMove(move, (fn) => fn(inBatch))) ? undoWithGesture(inBatch, move.item.projectId, [next]) : null));
          return said ? { done: true, text: [movedBack(ref, move.fromLabel ?? move.fromColumn?.label ?? null), ...said].join(' '), itemId: id } : { done: false, text: UNDO_CHANGED_SINCE(ref) };
        },
      }),
    push: stack.push,
    forget: stack.forget,
    has: stack.has,
    last: stack.last,
  };
}
