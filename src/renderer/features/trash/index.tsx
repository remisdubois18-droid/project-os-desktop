/**
 * Module d'interface « trash » — responsable : chantier A4 (corbeille, UC-37, UC-16).
 * Onglet de projet « Éléments supprimés » (famille « Projet », après « Historique »). Aucun contrat, aucun module backend :
 * `items.list` avec `includeDeleted` et `items.restore` suffisent. Le registre masque déjà les onglets de module pour
 * une copie partielle.
 */
import type { FeatureModule } from '../types';
import { TrashPanel } from './TrashPanel';

export const trashFeature: FeatureModule = {
  id: 'trash',
  sections: [],
  projectTabs: [
    {
      key: 'trash',
      label: 'Éléments supprimés',
      order: 80,
      group: 'projet',
      isAvailable: () => true,
      render: (ctx) => <TrashPanel ctx={ctx} />,
    },
  ],
};
