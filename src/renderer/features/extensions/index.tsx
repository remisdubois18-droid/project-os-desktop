/**
 * Module d'interface « extensions » — responsable : Chantier I — Extensions déclaratives (UC-38).
 * Section d'espace « Extensions » : installation en deux temps (inspection puis confirmation), gestion sans retrait
 * automatique, origine des contributions, création d'une extension à partager.
 */
import type { FeatureModule } from '../types';
import { ExtensionPanels } from './ExtensionPanels';
import { ExtensionsPage } from './ExtensionsPage';

export const extensionsFeature: FeatureModule = {
  id: 'extensions',
  sections: [{ key: 'extensions', label: 'Extensions', order: 15, render: () => <ExtensionsPage /> }],
  projectTabs: [],
  // Panneaux `ui.panel` (mission 3, ADR-N8) dans les emplacements du pré-câblage P3-7.
  modulePanels: [{ key: 'extensions', order: 100, placements: ['project', 'workspace'], render: (ctx) => <ExtensionPanels ctx={ctx} /> }],
};
