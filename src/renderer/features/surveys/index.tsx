/**
 * Module d'interface « surveys » — responsable : chantier SONDAGES (D-258 ; UC-22 en partie).
 * Onglet de projet « Sondages », famille « Pilotage », toujours disponible : il ne dépend d'aucun type ni d'aucun trait de la
 * méthode du projet.
 */
import type { FeatureModule } from '../types';
import { SurveysTab } from './SurveysTab';
import './surveys.css';

export const surveysFeature: FeatureModule = {
  id: 'surveys',
  sections: [],
  projectTabs: [
    {
      key: 'surveys',
      label: 'Sondages',
      order: 50,
      group: 'pilotage',
      isAvailable: () => true,
      render: (ctx) => <SurveysTab ctx={ctx} />,
    },
  ],
};
