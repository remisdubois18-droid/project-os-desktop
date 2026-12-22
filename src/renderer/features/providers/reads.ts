/** Lectures communes de l'onglet « Assistants » et de l'écran d'une réunion. */
import { call } from '../../api/client';

export const assistantsReads = {
  configs: () => call('providers.list', undefined),
  proposals: (projectId: string) => call('proposals.list', { projectId, sourceKind: 'ai' }),
  /** Propositions de toute origine (réunion comprise), pour les seules alertes de doublon : jamais affichées en liste. */
  alertProposals: (projectId: string) => call('proposals.list', { projectId }),
  runs: (projectId: string) => call('providers.runs', { projectId }),
  meetings: (projectId: string, typeKeys: string[]) => (typeKeys.length ? call('items.list', { projectId, typeKeys }) : Promise.resolve([])),
};
