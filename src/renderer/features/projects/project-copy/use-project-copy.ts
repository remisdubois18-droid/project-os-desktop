/**
 * État de la fenêtre « Dupliquer un projet… » (BAO-18, étape B) : la source choisie, lue par `call`, puis la suite de `project-copy-run.ts` dans un lot de l'écran (DATA-01, D-314) : la copie
 * s'enregistre en entier ou pas du tout. Démonté avec la fenêtre (tout repart à zéro).
 */
import { useRef, useState } from 'react';
import type { ProjectDetail, ProjectSummary } from '../../../../core/contracts/entities';
import { happenedTypes } from '../../../../core/domain/happened-fields';
import { copyableTypes, isLentToHere, sourceRefusal, type DateChoice } from '../../../../core/domain/project-copy';
import { call, withBatch, type Atomic } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { performProjectCopy, type CopyCall, type ProjectCopyProgress, type ProjectCopyResult } from './project-copy-run';

/**
 * Projets proposés : tous ceux de la liste sauf les supprimés (clos et archivés compris : ils servent de modèle). Une copie partielle, une copie rendue,
 * un projet prêté à ce poste ou un tableau libre restent dans la liste : la fenêtre dit pourquoi ils ne se dupliquent pas.
 */
export function copyCandidates(projects: readonly ProjectSummary[]): ProjectSummary[] {
  return projects.filter((p) => p.deletedAt === undefined);
}

export interface SourceView {
  ready: boolean;
  detail: ProjectDetail | null;
  /** Refus dit avant le clic (forme du projet, prêt à ce poste) ; le prêt est relu au clic. */
  refusal: string | null;
}

/** La source choisie ; `null` : rien de choisi. */
export function useCopySource(projectId: string | null): SourceView {
  const q = useQuery(async (): Promise<SourceView> => {
    if (projectId === null) return { ready: true, detail: null, refusal: null };
    const detail = await call('projects.get', { id: projectId });
    const def = detail.method.definition;
    const p = detail.project;
    const lentHere = isLentToHere(await call('projectfile.relays', {}), p.id);
    const refusal = sourceRefusal({ copy: p.copy, handedBack: p.handedBack, deletedAt: p.deletedAt, methodKey: p.methodKey, methodStatus: detail.method.status, methodVersion: p.methodVersion, phases: def.phases.length, types: def.objectTypes, lentHere });
    return { ready: true, detail, refusal };
  }, [projectId]);
  return q.data ?? { ready: false, detail: null, refusal: null };
}

export const typesOf = (detail: ProjectDetail | null) => (detail ? copyableTypes(detail.method.definition.objectTypes, happenedTypes(detail.method.definition)) : []);

export type RunPhase = 'form' | 'running' | 'done';

export interface ProjectCopyRun {
  phase: RunPhase;
  progress: ProjectCopyProgress | null;
  result: ProjectCopyResult | null;
  refusal: string | null;
  start(args: { sourceId: string; name: string; typeKeys: readonly string[]; dates: DateChoice }): Promise<void>;
  stop(): void;
}

export function useProjectCopyRun(): ProjectCopyRun {
  const [phase, setPhase] = useState<RunPhase>('form');
  const [progress, setProgress] = useState<ProjectCopyProgress | null>(null);
  const [result, setResult] = useState<ProjectCopyResult | null>(null);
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
      try {
        const pinned: CopyCall = (method, params) => (call as (m: string, p?: unknown) => Promise<unknown>)(method, params);
        const out = await performProjectCopy(pinned, { ...args, shouldStop: () => stopping.current, onProgress: setProgress }, withBatch as unknown as Atomic<CopyCall>);
        if (out.refusal !== null) {
          setRefusal(out.refusal);
          setPhase('form');
          return;
        }
        setResult(out.result);
        setPhase('done');
      } catch (e) {
        setRefusal((e as { message?: string })?.message ?? 'La duplication n’a pas pu commencer.');
        setPhase('form');
      } finally {
        busy.current = false;
      }
    },
    stop: () => {
      stopping.current = true;
    },
  };
}
