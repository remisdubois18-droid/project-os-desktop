/** Lectures communes de l'onglet « Assistant IA », de la rubrique du même nom et de l'écran d'une réunion. */
import { call } from '../../api/client';
import { sentRuns } from './SentRuns';

export const assistantsReads = {
  configs: () => call('providers.list', undefined),
  proposals: (projectId: string) => call('proposals.list', { projectId, sourceKind: 'ai' }),
  /** Propositions de toute origine (réunion comprise), pour les seules alertes de doublon : jamais affichées en liste. */
  alertProposals: (projectId: string) => call('proposals.list', { projectId }),
  /** Tout ce qui est parti pour ce projet : « Réunion — actions » et les demandes (questions, points, résumés). */
  runs: async (projectId: string) => sentRuns(...(await Promise.all([call('providers.runs', { projectId }), call('providers.askRuns', { projectId })]))),
  /** Questions posées sur « Tous mes projets », qui n'ont pas de projet. */
  portfolioRuns: async () => sentRuns([], await call('providers.askRuns', { assistant: 'portfolio' })),
  meetings: (projectId: string, typeKeys: string[]) => (typeKeys.length ? call('items.list', { projectId, typeKeys }) : Promise.resolve([])),
};
