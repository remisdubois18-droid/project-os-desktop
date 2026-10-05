/**
 * Droit d'appeler une méthode, lu **sans trace** juste avant un appel facultatif de l'interface (revue MC69-U-2) : en
 * espace d'équipe, un appel refusé est inscrit au Journal ; un écran ne doit donc pas appeler pour voir. Lecture par
 * `access.status` et `access.myPermissions`, toujours permises et sans écriture, refaite à chaque appel (le compte
 * courant peut changer entre deux affichages). Ce n'est pas une protection : le noyau contrôle chaque appel.
 */
import type { ApiMethod, ApiParams, ApiResult } from '../../core/contracts/api';
import { call } from '../api/client';

/** Vrai si le compte courant peut appeler `method` (pour le projet donné, sinon pour l'espace). */
export async function isAllowed(method: string, projectId?: string | null): Promise<boolean> {
  const status = await call('access.status');
  if (!status.team) return true;
  const mine = await call('access.myPermissions', projectId ? { projectId } : {});
  const decision = mine.capabilities.find((c) => c.method === method)?.decision;
  return decision === 'always' || decision === 'granted';
}

/** Appelle `method` seulement si le droit est acquis ; sinon rend `null` sans appel (donc sans refus inscrit). */
export async function callIfAllowed<M extends ApiMethod>(method: M, params: ApiParams<M>, projectId?: string | null): Promise<ApiResult<M> | null> {
  if (!(await isAllowed(method, projectId))) return null;
  return (call as (m: M, p: ApiParams<M>) => Promise<ApiResult<M>>)(method, params);
}
