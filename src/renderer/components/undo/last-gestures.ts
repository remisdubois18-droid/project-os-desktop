/**
 * Ctrl + Z hors du Kanban et du Gantt (D-1296, UC-16) : la suite des gestes que l'écran peut encore défaire, sans React. Y entrent les
 * notifications qui portent « Annuler » et les dates déplacées dans un calendrier. Le dernier geste se défait d'abord.
 *
 * Un geste reste dans la suite tant que son « Annuler » est affiché ; celui qui a un écran (`UndoOwner`) y reste ensuite, jusqu'à ce que la
 * personne quitte cet écran. Un geste sans écran emporte les précédents quand son annonce part : la touche ne saute pas par-dessus lui sans le dire.
 */
import { keyForWindow } from '../covering-window';
import { useEffect, useRef } from 'react';
import type { ErrorCode } from '../../../core/contracts/errors';

/** Gestes gardés, au plus : comme sur le Kanban. */
export const MAX_GESTURES = 10;

/** Écran qui garde ses gestes après leur annonce ; `open` faux : la personne l'a quitté. */
export interface UndoOwner {
  open: boolean;
}

/** `'again'` : rien n'est défait mais le geste peut encore l'être (écriture en cours, service qui ne répond pas). */
export type UndoOutcome = 'again' | void;

/** Refus que rien ne lèvera (délai passé, autre personne, élément disparu) : le geste est oublié, pour laisser le tour aux précédents. */
const FINAL: readonly ErrorCode[] = ['FORBIDDEN', 'CONFLICT', 'NOT_FOUND'];
/** Ce que devient un geste que le service refuse d'annuler. Lot interrompu (`batch`) : rien n'est écrit, il peut se refaire. */
export const afterRefusal = (err: { code: ErrorCode; details?: unknown }): UndoOutcome => (FINAL.includes(err.code) && !(err.details as { batch?: string } | undefined)?.batch ? undefined : 'again');

export interface Gesture {
  /** `byKey` : demandé au clavier, peut-être longtemps après ; l'écran nomme alors ce qu'il défait. */
  undo: (byKey: true) => Promise<UndoOutcome> | UndoOutcome;
  owner?: UndoOwner | undefined;
  /** Éléments que le geste rendrait : tous effacés pour de bon, il part (`forgetErased`). */
  about?: readonly string[] | undefined;
}

interface Entry extends Gesture {
  id: number;
  /** Son « Annuler » est encore à l'écran. */
  shown: boolean;
}

export interface GestureHistory {
  /** Retient un geste et rend son numéro. `shown` : une annonce porte son « Annuler », puis part (`hidden`) ; sinon il tient à son écran. */
  remember(gesture: Gesture, shown?: boolean): number;
  /** Défait autrement (son bouton), ou remplacé par un geste qui le contient : il quitte la suite, les précédents restent. */
  forget(id: number): void;
  /** Son « Annuler » n'est plus à l'écran. */
  hidden(id: number): void;
  /** La personne quitte l'écran : ses gestes ne restent que le temps de leur annonce. */
  leave(owner: UndoOwner): void;
  forgetErased(erased: ReadonlySet<string>): void;
  clear(): void;
  /** Défait le dernier geste ; faux s'il n'y en a pas. Deux touches rapides se suivent. */
  last(): boolean;
  /**
   * Un écran qui n'écrit pas tout de suite (une suite de flèches) : la touche lui demande d'abord d'écrire. `write` rend `null` si rien n'attend ;
   * sinon l'écriture, vraie si elle a retenu un geste. Sans geste, rien n'est défait : ce serait celui d'avant. Rend de quoi se retirer.
   */
  writesLate(write: () => Promise<boolean> | null): () => void;
  /** Un écran qui tient sa propre suite (Kanban, Gantt) garde la touche pour lui ; rend de quoi la lâcher. */
  takeOver(): () => void;
}

export function gestureHistory(): GestureHistory {
  let entries: Entry[] = [];
  let counter = 0;
  let others = 0;
  let turn: Promise<unknown> | null = null;
  const late = new Set<() => Promise<boolean> | null>();
  /** Retire les gestes perdus et tous ceux d'avant le dernier perdu. */
  const lose = (lost: (e: Entry) => boolean) => {
    entries = entries.slice(entries.findLastIndex(lost) + 1);
  };
  const undoLast = async () => {
    const entry = entries.pop();
    if (!entry) return;
    const outcome = await entry.undo(true);
    entry.shown = false;
    if (outcome !== 'again' || !entry.owner?.open) return;
    entries = [...entries, entry].sort((a, b) => a.id - b.id);
  };
  return {
    remember(gesture, shown = true) {
      counter += 1;
      entries = [...entries, { ...gesture, id: counter, shown }].slice(-MAX_GESTURES);
      return counter;
    },
    forget(id) {
      entries = entries.filter((e) => e.id !== id);
    },
    hidden(id) {
      const entry = entries.find((e) => e.id === id);
      if (!entry) return;
      entry.shown = false;
      if (!entry.owner?.open) lose((e) => e === entry);
    },
    leave(owner) {
      owner.open = false;
      lose((e) => e.owner === owner && !e.shown);
    },
    forgetErased(erased) {
      lose((e) => e.about !== undefined && e.about.length > 0 && e.about.every((id) => erased.has(id)));
    },
    clear() {
      entries = [];
    },
    last() {
      if (others > 0) return false;
      const writing = [...late].flatMap((write) => write() ?? []);
      if (entries.length === 0 && writing.length === 0) return false;
      const mine = (turn ?? Promise.resolve())
        .then(() => Promise.all(writing))
        .then((kept) => (kept.every(Boolean) ? undoLast() : undefined))
        .catch(() => undefined);
      turn = mine;
      return true;
    },
    writesLate(write) {
      late.add(write);
      return () => void late.delete(write);
    },
    takeOver() {
      others += 1;
      let held = true;
      return () => {
        if (held) others -= 1;
        held = false;
      };
    },
  };
}

/** La suite de la fenêtre : un seul écran est ouvert à la fois. */
export const lastGestures = gestureHistory();

const screens = new Set<UndoOwner>();
/** L'écran ouvert qui garde ses gestes : pour une annonce qui vient d'un de ses morceaux (ligne d'ajout, proposition). */
export const screenOwner = (): UndoOwner | undefined => [...screens].at(-1);

/** À donner aux gestes de l'écran (`owner`) pour qu'ils se défassent encore après leur annonce, tant que l'écran reste ouvert. */
export function useUndoOwner(): UndoOwner {
  const owner = useRef<UndoOwner>({ open: true }).current;
  useEffect(() => {
    owner.open = true;
    screens.add(owner);
    return () => {
      screens.delete(owner);
      lastGestures.leave(owner);
    };
  }, [owner]);
  return owner;
}

/** Champs où Ctrl + Z défait la frappe. */
const TYPING = 'input:not([type="checkbox"], [type="radio"], [type="button"], [type="range"]), textarea, [contenteditable="true"]';

/** Ctrl + Z défait le dernier geste de l'écran ; dans un champ, il reste celui du champ ; une fenêtre ouverte garde le clavier pour elle. */
export function useLastGestureKey(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.altKey || e.shiftKey || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return;
      if ((e.target instanceof Element && e.target.closest(TYPING)) || keyForWindow(e.target)) return;
      if (lastGestures.last()) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
