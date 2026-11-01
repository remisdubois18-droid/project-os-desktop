/**
 * Collage de plusieurs lignes (T5b, UC-16) : suite de création **sans React** (`call` injecté, rejouable par un essai d'intégration
 * contre le vrai module) et hook d'état de la fenêtre. Une carte par ligne, dans l'ordre : `items.create` puis, hors première
 * colonne, `board.placeCard` (comme l'ajout rapide). Aucune méthode neuve, aucune étape écrite (D-66). Bouton « Arrêter » : la
 * carte en cours se termine, les suivantes ne sont pas créées, les déjà créées restent. Un refus arrête la suite (un refus de
 * confirmation de prêt se répéterait pour chaque ligne).
 */
import { useRef, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';

export type PasteCall = (method: string, params: unknown) => Promise<unknown>;

export interface PasteTarget {
  projectId: string;
  typeKey: string;
  viewKey: string;
  /** Colonne où ranger chaque carte ; `first` : c'est la colonne qui reçoit les cartes nouvelles (rien à ranger). Absent : colonne provisoire ou repli. */
  place?: { columnId: string; first: boolean } | undefined;
}

export interface PasteOutcome {
  created: Item[];
  /** Cartes créées **et** rangées dans la colonne visée. */
  placed: number;
  stopped: boolean;
  /** Premier refus : la ligne (à partir de 1) et le motif, ou `null`. `stage` dit si c'est la création ou le rangement. */
  failure: { line: number; stage: 'create' | 'place'; reason: string } | null;
}

const reasonOf = (e: unknown): string => {
  const err = e as { reasons?: unknown; message?: unknown };
  if (Array.isArray(err?.reasons) && typeof err.reasons[0] === 'string') return err.reasons[0];
  return typeof err?.message === 'string' ? err.message : 'échec inattendu';
};

/** Crée les cartes une à une. Ne lève jamais. `shouldStop` est relu avant chaque ligne ; `onProgress` après chaque carte créée. */
export async function runPaste(
  call: PasteCall,
  target: PasteTarget,
  lines: readonly string[],
  shouldStop: () => boolean,
  onProgress?: (done: number) => void,
): Promise<PasteOutcome> {
  const out: PasteOutcome = {
    created: [],
    placed: 0,
    stopped: false,
    failure: null,
  };
  for (let i = 0; i < lines.length; i++) {
    if (shouldStop()) {
      out.stopped = true;
      return out;
    }
    let item: Item;
    try {
      item = (await call('items.create', {
        projectId: target.projectId,
        typeKey: target.typeKey,
        title: lines[i],
      })) as Item;
    } catch (e) {
      out.failure = { line: i + 1, stage: 'create', reason: reasonOf(e) };
      return out;
    }
    out.created.push(item);
    onProgress?.(out.created.length);
    if (target.place && !target.place.first) {
      try {
        await call('board.placeCard', {
          itemId: item.id,
          viewKey: target.viewKey,
          columnId: target.place.columnId,
        });
        out.placed += 1;
      } catch (e) {
        out.failure = { line: i + 1, stage: 'place', reason: reasonOf(e) };
        return out;
      }
    } else out.placed += 1;
  }
  return out;
}

export type PastePhase = { kind: 'preview'; lines: string[] } | { kind: 'running'; lines: string[]; done: number } | { kind: 'done'; lines: string[]; outcome: PasteOutcome };

/** État de la fenêtre : aperçu → création → résultat. `stop` est lu par la suite avant chaque ligne. */
export function usePasteCards(call: PasteCall, target: PasteTarget, onDone?: (outcome: PasteOutcome) => void) {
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
    );
    setPhase({ kind: 'done', lines, outcome });
    onDone?.(outcome);
    return outcome;
  };
  return { phase, open, close, create, stop: () => (stop.current = true) };
}
