/**
 * Lectures des écrans des fournisseurs, faites seulement avec le droit (MC82-M-2, MC82-M-4) : en espace d'équipe, un
 * appel refusé est inscrit au Journal ; rien n'est donc demandé sans droit. `null` : le compte ne peut pas lire.
 */
import { call } from '../../api/client';

export const assistantsReads = {
  configs: () => call('providers.list', undefined),
  proposals: (projectId: string) => call('proposals.list', { projectId, sourceKind: 'ai' }),
  /** Propositions de toute origine (réunion comprise), pour les seules alertes de doublon : jamais affichées en liste. */
  alertProposals: (projectId: string) => call('proposals.list', { projectId }),
  runs: (projectId: string) => call('providers.runs', { projectId }),
  meetings: (projectId: string, typeKeys: string[]) => (typeKeys.length ? call('items.list', { projectId, typeKeys }) : Promise.resolve([])),
};
