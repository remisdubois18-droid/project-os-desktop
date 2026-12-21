/**
 * Pile « Annuler / Rétablir » de l'éditeur de méthode (STU-09) : chaque modification du brouillon garde l'état d'avant, pour
 * tout retrait comme pour toute saisie (champ, statut, type, règle, vue, étape…). Fonctions pures : l'écran garde la pile dans
 * une référence et lit `canUndo` / `canRedo` pour ses boutons.
 *
 * Une frappe au clavier ne fait pas une entrée par lettre : les modifications faites à la suite dans le même champ de saisie
 * (`source`), à moins de `TYPING_PAUSE_MS` l'une de l'autre, forment une seule entrée. Un clic (retrait, ajout, case, liste)
 * fait toujours la sienne.
 */

/** Nombre d'états gardés : au-delà, le plus ancien est oublié. */
export const HISTORY_LIMIT = 100;
/** Pause après laquelle une frappe dans le même champ ouvre une nouvelle entrée. */
export const TYPING_PAUSE_MS = 1500;

export interface History<T> {
  past: T[];
  future: T[];
  /** Champ de saisie de la dernière modification (comparé par identité), ou `null` si elle venait d'un clic. */
  lastSource: unknown;
  lastAt: number;
}

export function emptyHistory<T>(): History<T> {
  return { past: [], future: [], lastSource: null, lastAt: 0 };
}

/**
 * Note qu'on passe de `before` à un nouvel état. `source` : le champ de saisie d'où vient la modification (`null` pour un
 * clic). Toute modification efface ce qui pouvait être refait.
 */
export function recordChange<T>(h: History<T>, before: T, source: unknown, now: number): History<T> {
  const sameTyping = source !== null && source !== undefined && h.lastSource === source && now - h.lastAt < TYPING_PAUSE_MS && h.past.length > 0;
  const past = sameTyping ? h.past : [...h.past, before].slice(-HISTORY_LIMIT);
  return { past, future: [], lastSource: source ?? null, lastAt: now };
}

/** Annule la dernière modification : rend l'état à afficher et la pile mise à jour ; `null` s'il n'y a rien à annuler. */
export function undoChange<T>(h: History<T>, current: T): { state: T; history: History<T> } | null {
  const state = h.past[h.past.length - 1];
  if (state === undefined) return null;
  return { state, history: { past: h.past.slice(0, -1), future: [...h.future, current], lastSource: null, lastAt: 0 } };
}

/** Rétablit la dernière modification annulée ; `null` s'il n'y a rien à rétablir. */
export function redoChange<T>(h: History<T>, current: T): { state: T; history: History<T> } | null {
  const state = h.future[h.future.length - 1];
  if (state === undefined) return null;
  return { state, history: { past: [...h.past, current].slice(-HISTORY_LIMIT), future: h.future.slice(0, -1), lastSource: null, lastAt: 0 } };
}

export const canUndo = (h: History<unknown>): boolean => h.past.length > 0;
export const canRedo = (h: History<unknown>): boolean => h.future.length > 0;
