import { useRef, useState, type RefObject } from 'react';

type Callbacks = Record<string, (...args: any[]) => void>;

/**
 * Gestes d'une longue liste (RCI-11) : un objet qui ne change jamais, pour que les lignes inchangées ne soient pas redessinées, et la référence
 * où l'écran range à chaque rendu la dernière version de chaque geste.
 */
export function useStableCallbacks<T extends Callbacks>(first: T): [stable: T, latest: RefObject<T>] {
  const latest = useRef(first);
  const [stable] = useState(() => Object.fromEntries(Object.keys(first).map((k) => [k, (...args: unknown[]) => latest.current[k]!(...args)])) as T);
  return [stable, latest];
}

/**
 * Comparaison de `memo` par le contenu : après une relecture, un élément inchangé arrive dans un objet neuf, et sa ligne ne doit pas être
 * redessinée. Une égalité trouvée est retenue (`twins`) : la méthode, commune à toutes les lignes, n'est parcourue qu'une fois par relecture.
 */
export function sameProps<P extends object>(a: P, b: P): boolean {
  return sameContent(a, b);
}

/** Objet, et le premier objet de même contenu rencontré : toutes les relectures d'une même donnée ont le même. */
const twins = new WeakMap<object, object>();
const twinOf = (o: object): object => twins.get(o) ?? o;

function sameContent(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) return false;
  if (twinOf(a) === twinOf(b)) return true;
  // Un ensemble, une table ou une date se compare par son identité : dans le doute, la ligne est redessinée.
  if (![Object.prototype, Array.prototype].includes(Object.getPrototypeOf(b) as object)) return false;
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>];
  const keys = Object.keys(y);
  if (keys.length !== Object.keys(x).length || !keys.every((k) => k in x && sameContent(x[k], y[k]))) return false;
  twins.set(b, twinOf(a));
  return true;
}
