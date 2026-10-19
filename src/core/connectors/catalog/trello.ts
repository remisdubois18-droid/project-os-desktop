/** Entrée de catalogue : Trello, conçue (jamais activable). Rangement par outil (tranche CF0). */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const trelloEntries: readonly ConnectorCatalogDescriptor[] = [
  { id: 'trello', label: 'Trello', family: 'Gestion de projet', standard: 'API Trello', transport: 'network', capabilities: ['cartes ↔ tâches'], status: 'designed', evidence: null },
];
