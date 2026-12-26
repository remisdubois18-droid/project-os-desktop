/** Annuler et rétablir d'une composition (classeur ou présentation) : une frappe suivie dans la même case compte pour une étape. */
import { useCallback, useRef, useState } from 'react';

const KEPT = 100;

export interface Steps<T> {
  value: T;
  /** `field` : case en cours de frappe ; absent, le changement est une étape à lui seul. */
  change: (next: T, field?: string) => void;
  undo: (() => void) | null;
  redo: (() => void) | null;
}

export function useSteps<T>(start: T): Steps<T> {
  const [state, setState] = useState<{ past: readonly T[]; value: T; next: readonly T[] }>({ past: [], value: start, next: [] });
  const typing = useRef<string | null>(null);
  const change = useCallback((value: T, field?: string) => {
    const same = field !== undefined && typing.current === field;
    typing.current = field ?? null;
    setState((s) => ({ past: same && s.past.length > 0 ? s.past : [...s.past.slice(-KEPT + 1), s.value], value, next: [] }));
  }, []);
  const go = (back: boolean) => () => {
    typing.current = null;
    setState((s) => {
      const from = back ? s.past : s.next;
      if (from.length === 0) return s;
      return back ? { past: s.past.slice(0, -1), value: s.past.at(-1)!, next: [s.value, ...s.next] } : { past: [...s.past, s.value], value: s.next[0]!, next: s.next.slice(1) };
    });
  };
  return { value: state.value, change, undo: state.past.length ? go(true) : null, redo: state.next.length ? go(false) : null };
}
