import { useCallback, useState } from 'react';

export type Change<T> = Partial<T> | ((now: T) => Partial<T>);

/** États liés d'un écran, réunis en un seul objet (RCI-10) : un geste en change plusieurs d'un coup ; un changement sans effet ne redessine rien. */
export function useGroupedState<T extends object>(initial: T): [T, (change: Change<T>) => void] {
  const [state, setState] = useState(initial);
  const change = useCallback((c: Change<T>) => setState((now) => applyChange(now, c)), []);
  return [state, change];
}

export function applyChange<T extends object>(now: T, change: Change<T>): T {
  const next = typeof change === 'function' ? change(now) : change;
  return (Object.keys(next) as (keyof T)[]).every((k) => Object.is(now[k], next[k])) ? now : { ...now, ...next };
}
