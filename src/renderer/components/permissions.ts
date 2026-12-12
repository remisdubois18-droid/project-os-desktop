/**
 * Droit d'appeler une méthode, lu juste avant un appel facultatif de l'interface. V1 sans comptes ni droits (audit du
 * 2026-12-11, D-312) : tout est permis à la personne du poste ; ces aides restent le point unique des écrans qui
 * demandaient l'aperçu des droits, sans aucune lecture.
 */
import type { ApiMethod, ApiParams, ApiResult } from '../../core/contracts/api';
import { call, type AccountPin } from '../api/client';

/** `yes` : permise ; `no` : refusée ; `partial` : selon l'élément visé. Toujours `yes` en V1. */
export type Permission = 'yes' | 'no' | 'partial';

/** Droit décidé et compte pour lequel il l'a été. */
export interface Decision {
  permission: Permission;
  account: AccountPin;
}

export async function decisionFor(_method: string, _projectId?: string | null): Promise<Decision> {
  return { permission: 'yes', account: undefined };
}

export async function permissionFor(_method: string, _projectId?: string | null): Promise<Permission> {
  return 'yes';
}

export async function isAllowed(_method: string, _projectId?: string | null): Promise<boolean> {
  return true;
}

/** Appel facultatif d'un écran (toujours fait en V1). */
export async function callIfAllowed<M extends ApiMethod>(method: M, params: ApiParams<M>, _projectId?: string | null): Promise<ApiResult<M> | null> {
  return (call as (m: M, p: ApiParams<M>) => Promise<ApiResult<M>>)(method, params);
}

export async function callOrIfAllowed<M extends ApiMethod>(_known: boolean, method: M, params: ApiParams<M>, projectId?: string | null): Promise<ApiResult<M> | null> {
  return callIfAllowed(method, params, projectId);
}

// Jamais affichée : un chargement n'est dépassé que si l'écran a relancé un chargement (nouvelle génération de
// `useQuery`, qui ignore le résultat de l'ancienne) ou a été démonté (plus rien n'est affiché).
export class SupersededLoadError extends Error {
  constructor() {
    super('Chargement remplacé par un plus récent.');
    this.name = 'SupersededLoadError';
  }
}

/** Générations de chargement : `start()` rend un témoin « toujours le plus récent ». */
export function loadGenerations(): { start(): () => boolean; cancel(): void } {
  let current = 0;
  return {
    start() {
      const g = ++current;
      return () => g === current;
    },
    cancel() {
      current++;
    },
  };
}

/** Droits d'un écran sur les projets : tout permis en V1. */
export interface ProjectRights {
  /** `copy` : ignoré en V1 (aucun droit propre à une copie). */
  forProject(projectId: string, copy?: boolean): Promise<(method: string) => boolean>;
  account: AccountPin;
  /** Juste avant chaque appel : lève `SupersededLoadError` si le chargement est dépassé ou l'écran quitté. */
  ensureCurrent(): void;
}

export async function readProjectRights(_methods: readonly string[], isLatest: () => boolean = () => true): Promise<ProjectRights> {
  const ensureCurrent = () => {
    if (!isLatest()) throw new SupersededLoadError();
  };
  return {
    forProject: async () => {
      ensureCurrent();
      return () => true;
    },
    account: undefined,
    ensureCurrent,
  };
}
