/** Entrée de catalogue : Google Agenda et Drive, conçue (jamais activable). Rangement par outil (tranche CF0). */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const googleEntries: readonly ConnectorCatalogDescriptor[] = [
  { id: 'google', label: 'Google Agenda et Drive', family: 'Agendas', standard: 'API Google', transport: 'network', capabilities: ['agendas, fichiers', 'OAuth 2.0'], status: 'designed', evidence: null },
];
