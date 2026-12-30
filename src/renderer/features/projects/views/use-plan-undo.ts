/**
 * Annuler et rétablir les gestes du planning (D-940, UC-16) : la suite (`plan-undo-stack.ts`) tenue par l'écran ouvert, et ses raccourcis. Ctrl + Z annule,
 * Ctrl + Y ou Ctrl + Maj + Z rétablit ; hors d'un champ de saisie et hors d'une fenêtre, comme sur le Kanban (D-605).
 */
import { keyForWindow } from '../../../components/covering-window';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import { lastGestures } from '../../../components/undo/last-gestures';
import type { GanttUndo, Reverted } from '../gantt/gantt-write';
import { afterRevert, afterSave, EMPTY_HISTORY, pushStep, type PlanHistory, type PlanStep } from './plan-undo-stack';

export type UndoWay = 'undo' | 'redo';

export interface PlanUndo {
  /** Dernier geste à annuler, dernier geste à rétablir. */
  last: Record<UndoWay, PlanStep | null>;
  /** Le même, à l'instant : une touche qui a attendu la fin d'une écriture part avant que l'écran soit redessiné. */
  now: (way: UndoWay) => PlanStep | null;
  record: (undo: GanttUndo, text: string) => void;
  saved: (item: Pick<Item, 'id' | 'rev'>) => void;
  settle: (way: UndoWay, r: Reverted) => void;
}

/** `scope` : projet et vue ; un autre planning repart d'une suite vide. */
export function usePlanUndo(scope: string): PlanUndo {
  const held = useRef<{ scope: string; history: PlanHistory }>({ scope, history: EMPTY_HISTORY });
  if (held.current.scope !== scope) held.current = { scope, history: EMPTY_HISTORY };
  const [, draw] = useState(0);
  const change = useCallback((to: (h: PlanHistory) => PlanHistory) => {
    const next = to(held.current.history);
    if (next === held.current.history) return;
    held.current.history = next;
    draw((n) => n + 1);
  }, []);
  const { past, future } = held.current.history;
  const record = useCallback((undo: GanttUndo, text: string) => change((h) => pushStep(h, { undo, text })), [change]);
  const saved = useCallback((item: Pick<Item, 'id' | 'rev'>) => change((h) => afterSave(h, item)), [change]);
  const settle = useCallback((way: UndoWay, r: Reverted) => change((h) => afterRevert(h, way, r)), [change]);
  const now = useCallback((way: UndoWay) => (way === 'undo' ? held.current.history.past : held.current.history.future).at(-1) ?? null, []);
  return useMemo(() => ({ last: { undo: past.at(-1) ?? null, redo: future.at(-1) ?? null }, now, record, saved, settle }), [past, future, now, record, saved, settle]);
}

/** Geste demandé par une touche ; `null` : une autre touche, ou une saisie en cours. */
export function undoKey(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'repeat' | 'isComposing' | 'defaultPrevented'>): UndoWay | null {
  if (e.defaultPrevented || e.repeat || e.isComposing || e.altKey || !(e.ctrlKey || e.metaKey)) return null;
  const key = e.key.toLowerCase();
  if (key === 'z') return e.shiftKey ? 'redo' : 'undo';
  return key === 'y' && !e.shiftKey ? 'redo' : null;
}

export function useUndoKeys(active: boolean, go: (way: UndoWay) => void): void {
  const latest = useRef(go);
  latest.current = go;
  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e: KeyboardEvent) => {
      const way = undoKey(e);
      if (!way) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target?.closest('input:not([type="checkbox"], [type="radio"]), textarea, select, [contenteditable="true"]') || keyForWindow(target)) return;
      e.preventDefault();
      latest.current(way);
    };
    const release = lastGestures.takeOver();
    window.addEventListener('keydown', onKey);
    return () => {
      release();
      window.removeEventListener('keydown', onKey);
    };
  }, [active]);
}
