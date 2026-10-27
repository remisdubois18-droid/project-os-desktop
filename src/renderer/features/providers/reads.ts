/**
 * Lectures des écrans des fournisseurs, faites seulement avec le droit (MC82-M-2, MC82-M-4) : en espace d'équipe, un
 * appel refusé est inscrit au Journal ; rien n'est donc demandé sans droit. `null` : le compte ne peut pas lire.
 */
import { callIfAllowed } from '../../components/permissions';

export const assistantsReads = {
  configs: () => callIfAllowed('providers.list', undefined),
  proposals: (projectId: string) => callIfAllowed('proposals.list', { projectId, sourceKind: 'ai' }, projectId),
  /** Propositions de toute origine (réunion comprise), pour les seules alertes de doublon : jamais affichées en liste. */
  alertProposals: (projectId: string) => callIfAllowed('proposals.list', { projectId }, projectId),
  runs: (projectId: string) => callIfAllowed('providers.runs', { projectId }, projectId),
  meetings: (projectId: string, typeKeys: string[]) => (typeKeys.length ? callIfAllowed('items.list', { projectId, typeKeys }, projectId) : Promise.resolve([])),
};
