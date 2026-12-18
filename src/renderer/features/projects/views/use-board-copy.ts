/**
 * Copier un tableau et créer un tableau depuis un modèle (T9b, UC-04, UC-05, UC-37) : la suite d'appels de `board-copy-run.ts` (V1 sans
 * comptes ni droits, D-428 : plus de décision lue ni d'appel épinglé à un compte). Un seul moteur pour les deux sources
 * (un tableau vivant, un modèle). Aucune étape du projet ni nombre d'un projet existant ne change (D-66).
 */
import { useRef, useState } from 'react';
import type { ObjectTypeDef } from '../../../../core/contracts/method';
import { boardContentFromSource, planBoardCopy } from '../../../../core/domain/board-copy';
import type { BoardContent } from '../../../../core/domain/board-model';
import { call, runAtomically, withBatch, type Atomic } from '../../../api/client';
import { readBoardSource, runBoardCopy, type BoardCopyProgress, type BoardCopyResult } from './board-copy-run';

export interface BoardCopyRightsState {
  ready: boolean;
  /** Créer un projet : sans lui (copie partielle), ni copie ni création depuis un modèle. */
  create: boolean;
  /** Garder un modèle. */
  model: boolean;
}

/** V1 sans comptes ni droits (D-428) : tout est permis, sauf sur une copie partielle (`skip`). */
export function useBoardCopyRights(skip: boolean): BoardCopyRightsState {
  return skip ? { ready: true, create: false, model: false } : { ready: true, create: true, model: true };
}

export type CopySource =
  | { kind: 'board'; projectId: string; viewKey: string; typeKeys: readonly string[]; types: readonly ObjectTypeDef[]; withCards: boolean }
  | { kind: 'content'; content: BoardContent };

export interface CopyArgs {
  name: string;
  description: string;
  methodKey: string;
  methodVersion: string;
  viewKey: string;
  source: CopySource;
  shouldStop?: () => boolean;
  onProgress?: (p: BoardCopyProgress) => void;
}

/** Ce que la suite rend : un résultat, ou le refus (rien n'est écrit) d'une étape de préparation. */
export type CopyOutcome = { refusal: string; result: null } | { refusal: null; result: BoardCopyResult };

/** Lecture du tableau d'origine, plan, puis suite d'appels. Ne lève jamais. */
export async function performBoardCopy(args: CopyArgs): Promise<CopyOutcome> {
  try {
    const pinned = (method: string, params: unknown): Promise<unknown> => (call as unknown as (m: string, p: unknown) => Promise<unknown>)(method, params);
    let content: BoardContent;
    if (args.source.kind === 'board') {
      const s = args.source;
      const read = await readBoardSource(pinned, { projectId: s.projectId, viewKey: s.viewKey, typeKeys: s.typeKeys, types: s.types, withCards: s.withCards });
      const made = boardContentFromSource(read);
      if (!made.ok) return { refusal: made.message, result: null };
      content = made.content;
    } else content = args.source.content;
    const planned = planBoardCopy(content);
    if (!planned.ok) return { refusal: planned.message, result: null };
    const { result, rolledBack } = await runAtomically(withBatch as unknown as Atomic<typeof pinned>, pinned, (c) => runBoardCopy(
      c,
      { name: args.name, description: args.description, methodKey: args.methodKey, methodVersion: args.methodVersion, viewKey: args.viewKey },
      planned.plan,
      {
        ...(args.shouldStop ? { shouldStop: args.shouldStop } : {}),
        ...(args.onProgress ? { onProgress: args.onProgress } : {}),
      },
    ), (r) => r.complete);
    // Lot (D-314) : une copie incomplète est annulée en entier, rien n'est écrit.
    return { refusal: null, result: rolledBack ? { ...result, project: null, rolledBack: true } : result };
  } catch (e) {
    return { refusal: (e as { message?: string })?.message ?? 'La copie n’a pas pu commencer.', result: null };
  }
}

export type RunPhase = 'form' | 'running' | 'done';

export interface BoardCopyRun {
  phase: RunPhase;
  progress: BoardCopyProgress | null;
  result: BoardCopyResult | null;
  refusal: string | null;
  start(args: Omit<CopyArgs, 'shouldStop' | 'onProgress'>): Promise<void>;
  stop(): void;
}

/** État d'une copie en cours dans une fenêtre : démontée avec elle (tout est remis à zéro à la réouverture, leçon 6). */
export function useBoardCopyRun(): BoardCopyRun {
  const [phase, setPhase] = useState<RunPhase>('form');
  const [progress, setProgress] = useState<BoardCopyProgress | null>(null);
  const [result, setResult] = useState<BoardCopyResult | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const stopping = useRef(false);
  const busy = useRef(false);
  return {
    phase,
    progress,
    result,
    refusal,
    start: async (args) => {
      if (busy.current) return;
      busy.current = true;
      stopping.current = false;
      setRefusal(null);
      setPhase('running');
      const out = await performBoardCopy({ ...args, shouldStop: () => stopping.current, onProgress: setProgress });
      busy.current = false;
      if (out.refusal !== null) {
        setRefusal(out.refusal);
        setPhase('form');
        return;
      }
      setResult(out.result);
      setPhase('done');
    },
    stop: () => {
      stopping.current = true;
    },
  };
}
