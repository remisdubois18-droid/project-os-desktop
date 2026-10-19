/**
 * Entrée de catalogue : GitHub, GitLab, conçue (jamais activable). Rangement par outil (tranche CF0) : le rang combiné
 * « GitHub, GitLab » reste affiché tel quel et vit dans ce fichier ; `gitlab.ts` n'a encore aucune entrée. Le premier
 * descripteur de forge (CF1b) séparera les deux outils, chacun dans son fichier.
 */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const githubEntries: readonly ConnectorCatalogDescriptor[] = [
  { id: 'github-gitlab', label: 'GitHub, GitLab', family: 'Développement', standard: 'API GitHub, API GitLab', transport: 'network', capabilities: ['tickets, demandes de fusion, versions', 'jeton'], status: 'designed', evidence: null },
];
