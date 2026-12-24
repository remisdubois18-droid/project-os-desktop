/**
 * Suite des gestes du tableau que l'on peut défaire (D-605, UC-16), sans React : une carte déplacée, plusieurs cartes, un tri. Le dernier
 * geste se défait d'abord ; un refus que la personne peut lever (carte archivée…) laisse le geste en place, pour un nouvel essai.
 */
import type { ErrorCode } from '../../../../core/contracts/errors';
import { toApiError } from '../../../api/client';
import { refusal, refusalText } from '../../../api/refusal';
import { UNDO_GONE, UNDO_LOCKED } from './kanban-undo-messages';

const KEPT = 10;

/** Refus que rien ne lèvera (délai passé, autre personne, élément disparu) : le geste est oublié, pour laisser le tour aux précédents. */
const FINAL: readonly ErrorCode[] = ['FORBIDDEN', 'CONFLICT', 'NOT_FOUND'];

/** Ce qu'il faut dire d'une annulation ; `done` faux : tout a changé depuis, rien n'est écrit. */
export interface UndoResult {
  done: boolean;
  text: string;
  itemId?: string;
}

/** Un geste que l'on peut défaire. `undo` lève le refus du service. */
export interface UndoStep {
  viewKey: string;
  undo: () => Promise<UndoResult>;
}

export interface UndoVoice {
  active: boolean;
  say: (text: string) => void;
  info: (text: string) => void;
  error: (title: string, lines?: string[]) => void;
  onBack: (itemId: string) => void;
}

export interface UndoStack {
  /** Retient un geste validé et rend le geste « Annuler » de son annonce. */
  push: (step: UndoStep) => () => Promise<void>;
  /** Le geste vient d'être défait autrement (bouton de sa barre). */
  forget: (step: UndoStep) => void;
  /** Le geste peut-il encore être défait ? */
  has: (step: UndoStep) => boolean;
  /** Défait le dernier geste encore en mémoire. */
  last: () => Promise<void>;
  clear: () => void;
}

export function undoStack(voice: () => UndoVoice): UndoStack {
  let steps: UndoStep[] = [];
  let busy = false;
  const forget = (step: UndoStep) => {
    steps = steps.filter((s) => s !== step);
  };
  const run = async (step: UndoStep | undefined): Promise<void> => {
    if (busy || !voice().active) return;
    // L'annonce reste quelques secondes après un changement de tableau : son bouton répond toujours.
    if (!step || !steps.includes(step)) {
      voice().info(UNDO_GONE);
      voice().say(UNDO_GONE);
      return;
    }
    busy = true;
    try {
      const { done, text, itemId } = await step.undo();
      forget(step);
      if (done) voice().info(text);
      else voice().error(text);
      voice().say(text);
      if (done && itemId) voice().onBack(itemId);
    } catch (e) {
      const err = toApiError(e);
      // Lot interrompu (`batch`) : rien n'est écrit et le geste peut se refaire, ce n'est pas la carte qui a changé.
      if (FINAL.includes(err.code) && !(err.details as { batch?: string } | undefined)?.batch) forget(step);
      const { title, lines } = refusal(err);
      voice().error(title, lines);
      voice().say(refusalText(err));
    } finally {
      busy = false;
    }
  };
  return {
    push: (step) => {
      steps = [...steps.filter((s) => s.viewKey === step.viewKey), step].slice(-KEPT);
      return async () => {
        if (voice().active) return run(step);
        voice().info(UNDO_LOCKED);
        voice().say(UNDO_LOCKED);
      };
    },
    forget,
    has: (step) => steps.includes(step),
    last: () => run(steps.at(-1)),
    clear: () => {
      steps = [];
    },
  };
}
