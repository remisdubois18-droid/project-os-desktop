/**
 * Entrées de catalogue de GitHub (rangement par outil, tranche CF0). Le rang combiné « GitHub, GitLab » reste ici tel quel,
 * avec son identifiant et son état « conçu » (jamais activable ; précédent CONN-S3a) ; GitLab a sa propre entrée dans
 * `gitlab.ts` (CONN-S3a). GitHub (github.com et GitHub Enterprise Server) a sa propre entrée, source REST en lecture seule
 * (CF-FINALISATION T3) ; descripteur `github-repo-issues`.
 */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const githubEntries: readonly ConnectorCatalogDescriptor[] = [
  { id: 'github-gitlab', label: 'GitHub, GitLab', family: 'Développement', standard: 'API GitHub, API GitLab', transport: 'network', capabilities: ['tickets, demandes de fusion, versions', 'jeton'], status: 'designed', evidence: null },
  {
    id: 'github',
    label: 'GitHub (github.com, Enterprise Server)',
    family: 'Développement',
    alsoFamilies: ['Gestion de projet'],
    standard: 'API REST de GitHub (JSON), jeton d’accès',
    transport: 'network',
    capabilities: ['tickets d’un dépôt → tâches, états', 'renvoi des changements vers GitHub, seulement si vous l’activez, après votre accord', 'demandes de fusion écartées', 'jeton d’accès dans le coffre du poste', 'github.com ou GitHub Enterprise Server (racine de l’API saisie par le client)'],
    status: 'simulated',
    evidence: 'tests/integration/connectors-github.test.ts',
    descriptor: { id: 'github-repo-issues', version: 1 },
  },
];
