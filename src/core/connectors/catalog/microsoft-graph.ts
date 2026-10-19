/** Entrée de catalogue : Microsoft 365 (Graph), conçue (jamais activable). Rangement par outil (tranche CF0). */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const microsoftGraphEntries: readonly ConnectorCatalogDescriptor[] = [
  { id: 'microsoft-graph', label: 'Microsoft 365 (Graph)', family: 'Agendas', standard: 'API Microsoft Graph', transport: 'network', capabilities: ['agendas, messages, fichiers OneDrive et SharePoint, Planner', 'OAuth 2.0'], status: 'designed', evidence: null },
];
