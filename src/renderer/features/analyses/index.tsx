/**
 * Module d'interface « analyses » — responsable : chantier BAO-22 (D-259 ; rattaché à UC-17, UC-18, UC-19, aucun UC clos).
 * Onglet de projet « Analyses » (groupe « Pilotage », ordre 38), dans chaque projet quelle que soit sa méthode (question 2 au
 * propriétaire, proposition appliquée en attendant).
 */
import type { FeatureModule } from '../types';
import { AnalysesTab } from './AnalysesTab';
import './analyses.css';

export const analysesFeature: FeatureModule = {
  id: 'analyses',
  sections: [],
  projectTabs: [
    {
      key: 'analyses',
      label: 'Analyses',
      order: 38,
      group: 'pilotage',
      isAvailable: () => true,
      render: (ctx) => <AnalysesTab ctx={ctx} />,
    },
  ],
};
