/** Entrée de catalogue : Azure DevOps Server (sur site), source REST en lecture seule (fiche CONN-S3c-2) ; descripteur `azure-devops-server-work-items`. */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const azureDevopsServerEntries: readonly ConnectorCatalogDescriptor[] = [
  {
    id: 'azure-devops-server',
    label: 'Azure DevOps Server (sur site)',
    family: 'Gestion de projet',
    standard: 'API REST d’Azure DevOps Server (JSON), flux de rapport des éléments de travail, jeton d’accès personnel',
    transport: 'network',
    capabilities: ['éléments de travail → tâches, statuts', 'renvoi des changements vers Azure DevOps, seulement si vous l’activez, après votre accord', 'jeton d’accès personnel dans le coffre du poste (identifiant quelconque)', 'adresse de la collection saisie par le client, projet nommé', 'version d’API réglable ; serveur réel jamais essayé'],
    status: 'simulated',
    evidence: 'tests/integration/connectors-azure-devops-server.test.ts',
    descriptor: { id: 'azure-devops-server-work-items', version: 1 },
  },
];
