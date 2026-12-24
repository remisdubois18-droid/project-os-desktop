/** Entrée de catalogue : Redmine (auto-hébergé), source REST en lecture seule (fiche CONN-S2b) ; descripteur `redmine-issues`. */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const redmineEntries: readonly ConnectorCatalogDescriptor[] = [
  {
    id: 'redmine',
    label: 'Redmine (auto-hébergé)',
    family: 'Gestion de projet',
    standard: 'API REST de Redmine (JSON), clé d’API',
    transport: 'network',
    capabilities: ['demandes → tâches, statuts', 'renvoi des changements vers Redmine, seulement si vous l’activez, après votre accord', 'clé d’API dans le coffre du poste', 'adresse de l’instance saisie par le client', 'API REST à activer par l’administrateur de l’instance'],
    status: 'simulated',
    evidence: 'tests/integration/connectors-redmine.test.ts',
    descriptor: { id: 'redmine-issues', version: 1 },
  },
];
