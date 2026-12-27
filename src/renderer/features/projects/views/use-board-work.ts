/** Écritures en cours sur les colonnes et l'archive du tableau, leur refus, et l'archivage qui peut s'annuler (RCI-10). Remis à zéro avec le tableau. */
import { useCallback, useEffect, useRef } from 'react';
import { useGroupedState } from '../../../components/use-grouped-state';

export interface ArchiveUndo {
  ids: string[];
  id: string;
  ref: string;
  title: string;
  many?: { count: number; column: string };
}

export interface BoardWork {
  undo: ArchiveUndo | null;
  /** Carte ou colonne en cours d'archivage ou de restauration. */
  archiving: string | null;
  bulk: boolean;
  arranging: boolean;
  sorting: boolean;
  sortError: string | null;
  copying: boolean;
  copyError: string | null;
}

const IDLE: BoardWork = { undo: null, archiving: null, bulk: false, arranging: false, sorting: false, sortError: null, copying: false, copyError: null };

export type SetWork = (change: Partial<BoardWork>) => void;

export function useBoardWork(viewKey: string): { work: BoardWork; setWork: SetWork } {
  const [work, change] = useGroupedState(IDLE);
  const shown = useRef(viewKey);
  useEffect(() => {
    shown.current = viewKey;
    change(IDLE);
  }, [change, viewKey]);
  // Un geste fini après le passage à un autre tableau n'y écrit rien : son message « Carte archivée » n'est pas de ce tableau.
  const setWork = useCallback<SetWork>((next) => (shown.current === viewKey ? change(next) : undefined), [change, viewKey]);
  return { work, setWork };
}
