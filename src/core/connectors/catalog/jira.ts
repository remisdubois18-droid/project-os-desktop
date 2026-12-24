/**
 * Entrées de catalogue : Jira Cloud, sources REST en lecture seule (fiches CONN-JT et CONN-JT2, UC-39) : `jira` porte le
 * descripteur `jira-cloud-issues` (tickets d'un projet, version 2 : projet exigé) ; `jira-jql` porte `jira-cloud-issues-jql`
 * (même lecture, requête JQL ajoutée au projet).
 */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const jiraEntries: readonly ConnectorCatalogDescriptor[] = [
  {
    id: 'jira',
    label: 'Jira Cloud',
    family: 'Gestion de projet',
    standard: 'API REST de Jira Cloud (v3, JSON), adresse électronique et jeton d’API',
    transport: 'network',
    capabilities: ['tickets → tâches, statuts', 'renvoi des changements vers Jira, seulement si vous l’activez, après votre accord', 'jeton d’API dans le coffre du poste', 'adresse du site saisie par le client', 'projet Jira exigé'],
    status: 'simulated',
    evidence: 'tests/integration/conn-jt-jira.test.ts',
    descriptor: { id: 'jira-cloud-issues', version: 2 },
  },
  {
    id: 'jira-jql',
    label: 'Jira Cloud : requête JQL',
    family: 'Gestion de projet',
    standard: 'API REST de Jira Cloud (v3, JSON), adresse électronique et jeton d’API',
    transport: 'network',
    capabilities: ['tickets d’un projet filtrés par une requête JQL ajoutée au projet → tâches, statuts', 'renvoi des changements vers Jira, seulement si vous l’activez, après votre accord', 'jeton d’API dans le coffre du poste', 'adresse du site saisie par le client', 'projet Jira exigé'],
    status: 'simulated',
    evidence: 'tests/integration/conn-jt-jira.test.ts',
    descriptor: { id: 'jira-cloud-issues-jql', version: 1 },
  },
];
