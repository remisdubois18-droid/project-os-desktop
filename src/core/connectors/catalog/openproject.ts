/** Entrée de catalogue : OpenProject (auto-hébergé), source REST en lecture seule (fiche CONN-S3b) ; descripteur `openproject-work-packages`. */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const openprojectEntries: readonly ConnectorCatalogDescriptor[] = [
  {
    id: 'openproject',
    label: 'OpenProject (auto-hébergé)',
    family: 'Gestion de projet',
    standard: 'API REST v3 d’OpenProject (JSON HAL), clé d’API',
    transport: 'network',
    capabilities: ['lots de travaux → tâches, statuts', 'renvoi des changements vers OpenProject, seulement si vous l’activez, après votre accord', 'clé d’API dans le coffre du poste (identifiant « apikey »)', 'adresse de l’instance saisie par le client', 'authentification Basic de l’API à autoriser par l’administrateur de l’instance'],
    status: 'simulated',
    evidence: 'tests/integration/connectors-openproject.test.ts',
    descriptor: { id: 'openproject-work-packages', version: 1 },
  },
];
