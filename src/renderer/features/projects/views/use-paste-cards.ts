/**
 * Collage de plusieurs lignes (T5b, UC-16) : hook d'état de la fenêtre (aperçu → création → résultat). La suite de création elle-même
 * (`runPaste`, sans React, `call` injecté) vit dans `card-copy-run.ts` : un essai du projet node l'importe sans tirer `react`, dont les
 * types changent ceux du DOM. Une carte par ligne, dans l'ordre : `items.create` puis, hors première colonne, `board.placeCard` (comme
 * l'ajout rapide), les deux en une fois par carte (lot de l'écran, D-314). Aucune méthode neuve, aucune étape écrite (D-66). Bouton « Arrêter » : la carte en cours se termine, les suivantes ne
 * sont pas créées, les déjà créées restent. Un refus arrête la suite (un refus de confirmation de prêt se répéterait pour chaque ligne).
 */
import { useRef, useState } from 'react';
import { withBatch, type Atomic } from '../../../api/client';
import { runPaste, type PasteCall, type PasteOutcome, type PasteTarget } from './card-copy-run';

export { runPaste };
export type { PasteCall, PasteOutcome, PasteTarget };

export type PastePhase = { kind: 'preview'; lines: string[] } | { kind: 'running'; lines: string[]; done: number } | { kind: 'done'; lines: string[]; outcome: PasteOutcome };

/** État de la fenêtre : aperçu → création → résultat. `stop` est lu par la suite avant chaque ligne. */
export function usePasteCards(call: PasteCall, target: PasteTarget, onDone?: (outcome: PasteOutcome) => void, atomic: Atomic<PasteCall> = withBatch as unknown as Atomic<PasteCall>) {
  const [phase, setPhase] = useState<PastePhase | null>(null);
  const stop = useRef(false);
  const open = (lines: string[]) => {
    stop.current = false;
    setPhase({ kind: 'preview', lines });
  };
  const close = () => setPhase(null);
  const create = async (): Promise<PasteOutcome | null> => {
    if (!phase || phase.kind !== 'preview') return null;
    const lines = phase.lines;
    stop.current = false;
    setPhase({ kind: 'running', lines, done: 0 });
    const outcome = await runPaste(
      call,
      target,
      lines,
      () => stop.current,
      (done) => setPhase((p) => (p && p.kind === 'running' ? { ...p, done } : p)),
      atomic,
    );
    setPhase({ kind: 'done', lines, outcome });
    onDone?.(outcome);
    return outcome;
  };
  return { phase, open, close, create, stop: () => (stop.current = true) };
}
