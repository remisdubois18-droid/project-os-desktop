/**
 * Entrées de catalogue de GitLab (rangement par outil, tranche CF0). Le rang combiné « GitHub, GitLab » reste dans `github.ts`
 * tel quel ; GitLab auto-hébergé a sa propre entrée, source REST en lecture seule (fiche CONN-S3a) ; descripteur `gitlab-project-issues`.
 */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const gitlabEntries: readonly ConnectorCatalogDescriptor[] = [
  {
    id: 'gitlab',
    label: 'GitLab (auto-hébergé)',
    family: 'Gestion de projet',
    standard: 'API REST v4 de GitLab (JSON), jeton d’accès',
    transport: 'network',
    capabilities: ['tickets d’un projet → tâches, états', 'renvoi des changements vers GitLab, seulement si vous l’activez, après votre accord', 'jeton d’accès dans le coffre du poste', 'adresse de l’instance saisie par le client', 'projet désigné par son numéro ou son chemin'],
    status: 'simulated',
    evidence: 'tests/integration/connectors-gitlab.test.ts',
    descriptor: { id: 'gitlab-project-issues', version: 1 },
  },
];
