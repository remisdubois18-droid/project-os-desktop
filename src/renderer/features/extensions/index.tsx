/**
 * Module d'interface « extensions » — responsable : Chantier I — Extensions déclaratives (UC-38).
 * Section d'espace « Extensions » : installation en deux temps (inspection puis confirmation), gestion sans retrait
 * automatique, origine des contributions, création d'une extension à partager.
 */
import type { FeatureModule } from '../types';
import { ExtensionsPage } from './ExtensionsPage';

export const extensionsFeature: FeatureModule = {
  id: 'extensions',
  sections: [{ key: 'extensions', label: 'Extensions', order: 15, render: () => <ExtensionsPage /> }],
  projectTabs: [],
};
