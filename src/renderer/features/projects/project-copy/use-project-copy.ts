/**
 * État de la fenêtre « Dupliquer un projet… » (BAO-18, étape B) : la source choisie, lue **sans trace** (`callIfAllowed` : jamais un appel « pour voir »,
 * un refus serait inscrit au Journal d'un compte limité), puis la suite de `project-copy-run.ts` **épinglée au compte** du statut lu au clic (`callFor`,
 * D-116 : un changement de compte pendant la duplication refuse l'appel suivant sans rien écrire). Démonté avec la fenêtre (tout repart à zéro).
 */
import { useRef, useState } from 'react';
import type { ProjectDetail, ProjectSummary } from '../../../../core/contracts/entities';
import { copyableTypes, isLentToHere, sourceRefusal, SOURCE_UNREAD, type DateChoice } from '../../../../core/domain/project-copy';
import { accountOfStatus, call, callFor } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { callIfAllowed } from '../../../components/permissions';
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
  /** Refus dit avant le clic (forme du projet, prêt à ce poste) ; droits et prêt sont relus au clic. */
  refusal: string | null;
}

/** La source choisie, lue sans trace ; `null` : rien de choisi. */
export function useCopySource(projectId: string | null): SourceView {
  const q = useQuery(async (): Promise<SourceView> => {
    if (projectId === null) return { ready: true, detail: null, refusal: null };
    const detail = await callIfAllowed('projects.get', { id: projectId }, projectId);
    if (!detail) return { ready: true, detail: null, refusal: SOURCE_UNREAD };
    const def = detail.method.definition;
    const p = detail.project;
    // Prêt à ce poste : relais lus seulement hors équipe (un espace d'équipe n'a pas de prêt), et seulement si le droit est acquis (sans trace).
    const team = (await call('access.status')).team === true;
    const relays = team ? null : await callIfAllowed('projectfile.relays', {});
    const lentHere = relays !== null && isLentToHere(relays, p.id);
    const refusal = sourceRefusal({ copy: p.copy, handedBack: p.handedBack, deletedAt: p.deletedAt, methodKey: p.methodKey, methodStatus: detail.method.status, methodVersion: p.methodVersion, phases: def.phases.length, types: def.objectTypes, lentHere });
    return { ready: true, detail, refusal };
  }, [projectId]);
  return q.data ?? { ready: false, detail: null, refusal: null };
}

export const typesOf = (detail: ProjectDetail | null) => (detail ? copyableTypes(detail.method.definition.objectTypes) : []);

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
        const account = accountOfStatus(await call('access.status'));
        const pinned: CopyCall = (method, params) => (callFor as (a: unknown, m: string, p?: unknown) => Promise<unknown>)(account, method, params);
        const out = await performProjectCopy(pinned, { ...args, shouldStop: () => stopping.current, onProgress: setProgress });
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
