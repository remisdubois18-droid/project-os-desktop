/** Entrée de catalogue : Jira, conçue (jamais activable). Rangement par outil (tranche CF0) ; son descripteur viendra de CF2. */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const jiraEntries: readonly ConnectorCatalogDescriptor[] = [
  { id: 'jira', label: 'Jira', family: 'Gestion de projet', standard: 'API Jira', transport: 'network', capabilities: ['tickets ↔ tâches, statuts', 'jeton'], status: 'designed', evidence: null },
];
