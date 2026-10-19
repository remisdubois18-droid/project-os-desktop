/** Entrée de catalogue : tableur d'échange par fichier local (CSV, classeur XLSX). Rangement par outil (tranche CF0). */
import type { ConnectorCatalogDescriptor } from '../catalog';

export const fileSpreadsheetEntries: readonly ConnectorCatalogDescriptor[] = [
  {
    id: 'file-spreadsheet',
    label: 'Tableur d’échange (fichier)',
    family: 'Gestion de projet',
    standard: 'CSV, classeur XLSX',
    transport: 'file',
    capabilities: ['import', 'export', 'synchronisation (maître par champ)', 'conflits tranchés', 'objets : ceux d’un type de la méthode'],
    status: 'simulated',
    evidence: 'tests/integration/connectors.test.ts',
  },
];
