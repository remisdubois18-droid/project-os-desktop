/**
 * Fenêtre où l'on écrit : ce que la personne a tapé, et que rien n'a enregistré, ne part pas sans question (Échap, clic à côté, croix,
 * « Fermer », application qui se ferme). La fenêtre commune (`Modal`, `ui.tsx`) demande, le registre des frappes (`typing-shelter.ts`)
 * répond tant qu'un Espace de travail est ouvert. Ce fichier les relie : aucun des deux ne dépend de l'autre.
 */
import { flushSync } from 'react-dom';

/** Titre de la question posée avant de perdre une saisie, la même partout. */
export const LEAVE_TITLE = 'Quitter sans enregistrer ?';

const FIELDS = 'input, textarea, select, [contenteditable="true"]';

/**
 * Quitte le champ où l'on écrit, comme le ferait un clic ailleurs : une valeur prise à la sortie du champ part, et l'écran est à jour au
 * retour. Rend ce champ ; `null` si le curseur n'est pas dans un champ de `within`.
 */
export function leaveField(within: Node = document): HTMLElement | null {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement) || !el.matches(FIELDS) || !within.contains(el)) return null;
  flushSync(() => el.blur());
  return el;
}

/** Registre des frappes, vu de la fenêtre commune. */
export interface TypingWatch {
  /** Un texte tapé dans ce cadre n'est ni enregistré ni envoyé. */
  typedIn(frame: HTMLElement): boolean;
  /** Ferme (`close`) si plus rien n'est à perdre une fois les écritures en cours finies, ou si la personne l'accepte. */
  leave(stillLost: () => boolean, close: () => void): Promise<void>;
}

let watch: TypingWatch | null = null;

export const typingWatch = {
  get: (): TypingWatch | null => watch,
  set: (next: TypingWatch | null): void => void (watch = next),
};

/** Fenêtres ouvertes ; chacune dit si elle porte une saisie que personne d'autre ne garde. */
const windows = new Set<() => boolean>();

export function watchWindow(lost: () => boolean): () => void {
  windows.add(lost);
  return () => void windows.delete(lost);
}

/** Une fenêtre ouverte porte-t-elle une saisie qui serait perdue ? */
export const windowTyping = (): boolean => [...windows].some((lost) => lost());

let answered = false;

/** La personne vient d'accepter de perdre sa saisie : la fermeture qui suit ne lui repose pas la même question (`askConfirm`). */
export function afterLeaveAnswer(close: () => void): void {
  answered = true;
  try {
    close();
  } finally {
    answered = false;
  }
}

export const leaveAnswered = (): boolean => answered;
