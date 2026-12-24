/**
 * Annuler le déplacement d'une carte (D-605, UC-16) : la dernière carte déplacée revient à sa place, avec son statut et ses valeurs d'avant.
 * Bouton « Annuler » de l'annonce, ou Ctrl + Z sur le tableau (dix gestes au plus, oubliés en changeant de tableau). Tout ou rien, et
 * seulement si la carte est encore telle que le geste l'a laissée : un changement fait depuis n'est jamais écrasé.
 */
import { useEffect, useRef } from 'react';
import { toApiError, withBatch } from '../../../api/client';
import { undoWithGesture } from '../status-repeat/status-repeat-screen';
import { undoMove, type DoneMove } from './move-undo';
import { movedBack, UNDO_CHANGED_SINCE, UNDO_GONE } from './kanban-undo-messages';

const KEPT = 10;

export interface MoveUndo {
  /** Retient un déplacement validé et rend le geste « Annuler » de son annonce. */
  remember: (move: DoneMove) => () => void;
  /** Annule le dernier déplacement encore en mémoire. */
  last: () => void;
}

export function useMoveUndo(a: { projectId: string; viewKey: string; active: boolean; say: (text: string) => void; info: (text: string) => void; error: (title: string, lines?: string[]) => void; onBack: (itemId: string) => void }): MoveUndo {
  const done = useRef<DoneMove[]>([]);
  const busy = useRef(false);
  const latest = useRef(a);
  latest.current = a;
  useEffect(() => {
    done.current = [];
  }, [a.projectId, a.viewKey]);

  const undo = async (move: DoneMove | undefined): Promise<void> => {
    if (!move || busy.current || !latest.current.active) return;
    // L'annonce reste quelques secondes après un changement de tableau : son bouton répond toujours.
    if (!done.current.includes(move)) {
      latest.current.info(UNDO_GONE);
      return;
    }
    busy.current = true;
    done.current = done.current.filter((m) => m !== move);
    const ref = move.item.ref;
    try {
      // Avant d'ouvrir le lot : une création encore en cours attendrait sa fin.
      const next = (await move.next) ?? null;
      const back = await withBatch(async (inBatch) => ((await undoMove(move, (fn) => fn(inBatch))) ? { said: await undoWithGesture(inBatch, move.item.projectId, [next]) } : null));
      if (back) {
        const text = [movedBack(ref, move.fromColumn?.label ?? null), ...back.said].join(' ');
        latest.current.info(text);
        latest.current.say(text);
        latest.current.onBack(move.item.id);
      } else {
        latest.current.error(UNDO_CHANGED_SINCE(ref));
        latest.current.say(UNDO_CHANGED_SINCE(ref));
      }
    } catch (e) {
      const err = toApiError(e);
      latest.current.error(err.message, err.reasons);
      latest.current.say(err.message);
    } finally {
      busy.current = false;
    }
  };

  const last = () => {
    const move = done.current[done.current.length - 1];
    if (move) void undo(move);
    else latest.current.say(UNDO_GONE);
  };
  const lastRef = useRef(last);
  lastRef.current = last;

  // Après un glisser à la souris, le focus n'est pas sur le tableau : la touche s'écoute sur la page, hors saisie et hors fenêtre.
  useEffect(() => {
    if (!a.active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.altKey || e.shiftKey || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target?.closest('input:not([type="checkbox"]), textarea, select, [contenteditable="true"]') || document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      lastRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [a.active]);

  return {
    remember: (move) => {
      done.current = [...done.current.filter((m) => m.viewKey === move.viewKey), move].slice(-KEPT);
      return () => void undo(move);
    },
    last,
  };
}
