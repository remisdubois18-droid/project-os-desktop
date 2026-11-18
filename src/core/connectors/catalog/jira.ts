/** Entrée de catalogue : Jira Cloud, source REST en lecture seule (fiche CONN-JT, UC-39) ; descripteur `jira-cloud-issues`. */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const jiraEntries: readonly ConnectorCatalogDescriptor[] = [
  {
    id: 'jira',
    label: 'Jira Cloud',
    family: 'Gestion de projet',
    standard: 'API REST de Jira Cloud (v3, JSON), adresse électronique et jeton d’API',
    transport: 'network',
    capabilities: ['tickets → tâches, statuts (lecture seule : rien n’est renvoyé à Jira)', 'jeton d’API dans le coffre du poste', 'adresse du site saisie par le client', 'requête JQL facultative (bornée)'],
    status: 'simulated',
    evidence: 'tests/integration/conn-jt-jira.test.ts',
    descriptor: { id: 'jira-cloud-issues', version: 1 },
  },
];
