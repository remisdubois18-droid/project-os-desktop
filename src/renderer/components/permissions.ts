/**
 * Droit d'appeler une méthode, lu **sans trace** juste avant un appel facultatif de l'interface (revue MC69-U-2) : en
 * espace d'équipe, un appel refusé est inscrit au Journal ; un écran ne doit donc pas appeler pour voir. Lecture par
 * `access.status` et `access.myPermissions`, toujours permises et sans écriture, refaite à chaque appel (le compte
 * courant peut changer entre deux affichages). Ce n'est pas une protection : le noyau contrôle chaque appel.
 *
 * Limite (MC71-UB-3) : l'aperçu des droits ne connaît que l'espace ou un projet. Une permission à règle, ou limitée à
 * un type ou à un objet, donne `partial` (« selon l'élément ») : l'écran ne l'affirme ni permise ni refusée ;
 * `callIfAllowed` s'abstient alors (prudence : aucun refus inscrit), au risque de ne pas montrer une information que
 * le noyau aurait servie.
 */
import type { ApiMethod, ApiParams, ApiResult } from '../../core/contracts/api';
import { call } from '../api/client';

/** `yes` : permise ; `no` : refusée ; `partial` : selon l'élément visé (permission à règle, type, objet). */
export type Permission = 'yes' | 'no' | 'partial';

/** Droit du compte courant pour `method` (pour le projet donné, sinon pour l'espace). */
export async function permissionFor(method: string, projectId?: string | null): Promise<Permission> {
  const status = await call('access.status');
  if (!status.team) return 'yes';
  const mine = await call('access.myPermissions', projectId ? { projectId } : {});
  const decision = mine.capabilities.find((c) => c.method === method)?.decision;
  if (decision === 'always' || decision === 'granted') return 'yes';
  if (decision === 'partial') return 'partial';
  return 'no';
}

/** Vrai si le compte courant peut appeler `method` sans condition sur l'élément visé. */
export async function isAllowed(method: string, projectId?: string | null): Promise<boolean> {
  return (await permissionFor(method, projectId)) === 'yes';
}

/** Appelle `method` seulement si le droit est acquis ; sinon rend `null` sans appel (donc sans refus inscrit). */
export async function callIfAllowed<M extends ApiMethod>(method: M, params: ApiParams<M>, projectId?: string | null): Promise<ApiResult<M> | null> {
  if (!(await isAllowed(method, projectId))) return null;
  return (call as (m: M, p: ApiParams<M>) => Promise<ApiResult<M>>)(method, params);
}
