/**
 * Copier un tableau et créer un tableau depuis un modèle (T9b, UC-04, UC-05, UC-37) : droits lus **sans trace** (`decisionFor`, jamais un appel pour
 * voir : un refus serait inscrit au Journal d'un compte limité), puis la suite d'appels de `board-copy-run.ts` **épinglée au compte de la décision**
 * (`callFor`, D-121 : un changement de compte pendant la copie refuse l'appel suivant sans rien écrire). Un seul moteur pour les deux sources
 * (un tableau vivant, un modèle). Aucune étape du projet ni nombre d'un projet existant ne change (D-66).
 */
import { useRef, useState } from 'react';
import type { ObjectTypeDef } from '../../../../core/contracts/method';
import { boardContentFromSource, planBoardCopy } from '../../../../core/domain/board-copy';
import type { BoardContent } from '../../../../core/domain/board-model';
import { callFor, runAtomically, withBatch, type AccountPin, type Atomic } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { decisionFor } from '../../../components/permissions';
import { readBoardSource, runBoardCopy, type BoardCopyProgress, type BoardCopyResult } from './board-copy-run';
import { BOARD_COPY_NO_CREATE } from './kanban-board-copy-messages';

/** Méthodes que la suite appelle sur le projet neuf : leurs droits sont lus sur lui, juste après sa création. */
const NEW_PROJECT_METHODS = ['board.createColumns', 'board.setLimit', 'label.create', 'board.saveTemplate', 'items.create', 'items.reorder', 'board.placeCard', 'label.attach', 'checklist.addList', 'checklist.add', 'board.setIntakeColumn'] as const;

export interface BoardCopyRightsState {
  ready: boolean;
  /** Créer un projet (`projects.create`) : sans lui, ni copie ni création depuis un modèle. */
  create: boolean;
  /** Garder un modèle : un compte choisi (équipe) et `boardmodel.save`. */
  model: boolean;
  /** Équipe sans compte choisi : les modèles sont inactifs avec leur raison, jamais un refus au Journal. */
  noAccount: boolean;
  /** Compte de la lecture des droits (D-116) : un changement de compte ferme les fenêtres (leçon 6). */
  account: AccountPin;
}

const NONE: BoardCopyRightsState = { ready: false, create: false, model: false, noAccount: false, account: undefined };

export function useBoardCopyRights(skip: boolean): BoardCopyRightsState {
  const q = useQuery(
    async (): Promise<BoardCopyRightsState> => {
      if (skip) return { ...NONE, ready: true };
      const [create, model] = await Promise.all([decisionFor('projects.create'), decisionFor('boardmodel.save')]);
      return { ready: true, create: create.permission === 'yes', model: model.permission === 'yes' && model.account !== null, noAccount: model.account === null, account: create.account };
    },
    [skip],
    (notices) => notices.some((n) => n.entityKind.startsWith('access')),
  );
  return q.data ?? NONE;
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

/** Lecture des droits, lecture du tableau d'origine, plan, puis suite d'appels épinglée. Ne lève jamais. */
export async function performBoardCopy(args: CopyArgs): Promise<CopyOutcome> {
  try {
    const create = await decisionFor('projects.create');
    if (create.permission !== 'yes') return { refusal: BOARD_COPY_NO_CREATE, result: null };
    const pinned = (method: string, params: unknown): Promise<unknown> => (callFor as (a: unknown, m: string, p: unknown) => Promise<unknown>)(create.account, method, params);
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
        afterCreate: async (project) => {
          const denied = new Set<string>();
          for (const method of NEW_PROJECT_METHODS) {
            const d = await decisionFor(method, project.id);
            if (d.permission !== 'yes' || d.account !== create.account) denied.add(method);
          }
          return denied;
        },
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
