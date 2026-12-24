/** Entrées de catalogue ajoutées par D-585 : outils lus par leur API, un descripteur chacun, en lecture seule. */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const outilsEntries: readonly ConnectorCatalogDescriptor[] = [
  {
    id: 'jira-data-center',
    label: 'Jira Data Center (sur site)',
    family: 'Gestion de projet',
    standard: 'API REST v2 de Jira (JSON), jeton d’accès personnel',
    transport: 'network',
    capabilities: [
      'tickets d’un projet → tâches, statuts, échéances',
      'lecture seule : rien n’est renvoyé à l’outil',
      'jeton dans le coffre du poste',
    ],
    status: 'simulated',
    evidence: 'tests/integration/connectors-outils-d585.test.ts',
    descriptor: { id: 'jira-data-center-issues', version: 1 },
  },
  {
    id: 'azure-devops-services',
    label: 'Azure DevOps en ligne',
    family: 'Gestion de projet',
    standard: 'API REST d’Azure DevOps (JSON), flux de rapport des éléments de travail, jeton d’accès personnel',
    transport: 'network',
    capabilities: [
      'éléments de travail → tâches, statuts',
      'lecture seule : rien n’est renvoyé à l’outil',
      'jeton dans le coffre du poste',
    ],
    status: 'simulated',
    evidence: 'tests/integration/connectors-outils-d585.test.ts',
    descriptor: { id: 'azure-devops-services-work-items', version: 1 },
  },
  {
    id: 'asana',
    label: 'Asana',
    family: 'Gestion de projet',
    standard: 'API REST d’Asana (JSON), jeton d’accès personnel',
    transport: 'network',
    capabilities: [
      'tâches d’un projet → tâches, statuts, échéances',
      'lecture seule : rien n’est renvoyé à l’outil',
      'jeton dans le coffre du poste',
    ],
    status: 'simulated',
    evidence: 'tests/integration/connectors-outils-d585.test.ts',
    descriptor: { id: 'asana-project-tasks', version: 1 },
  },
  {
    id: 'todoist',
    label: 'Todoist',
    family: 'Gestion de projet',
    standard: 'API REST v1 de Todoist (JSON), jeton d’API',
    transport: 'network',
    capabilities: [
      'tâches en cours d’un projet → tâches, échéances',
      'une tâche terminée dans Todoist n’est plus lue : l’analyse la signale',
      'lecture seule : rien n’est renvoyé à l’outil',
      'jeton dans le coffre du poste',
    ],
    status: 'simulated',
    evidence: 'tests/integration/connectors-outils-d585.test.ts',
    descriptor: { id: 'todoist-project-tasks', version: 1 },
  },
];
