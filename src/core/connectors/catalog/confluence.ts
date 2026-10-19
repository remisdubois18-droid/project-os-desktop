/**
 * Entrée de catalogue : Confluence, Notion, conçue (jamais activable). Rangement par outil (tranche CF0) : le rang
 * combiné « Confluence, Notion » reste affiché tel quel et vit dans ce fichier ; `notion.ts` n'a encore aucune entrée.
 * La publication vers un wiki (CF4) séparera les deux outils.
 */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const confluenceEntries: readonly ConnectorCatalogDescriptor[] = [
  { id: 'confluence-notion', label: 'Confluence, Notion', family: 'Connaissance', standard: 'API Confluence, API Notion', transport: 'network', capabilities: ['pages ↔ documents, comptes rendus'], status: 'designed', evidence: null },
];
