/**
 * Module d'interface « surveys » — responsable : chantier SONDAGES (D-258 ; UC-22 en partie).
 * Onglet de projet « Sondages », famille « Pilotage », toujours disponible : il ne dépend d'aucun type ni d'aucun trait de la
 * méthode du projet.
 */
import type { FeatureModule } from '../types';
import './surveys.css';
import { lazyScreen } from '../../components/lazy-screen';

// Écrans chargés à la demande (US-018, D-327).
const SurveysTab = lazyScreen(() => import('./SurveysTab'), 'SurveysTab');
const MeetingSurveysPanel = lazyScreen(() => import('./MeetingSurveysPanel'), 'MeetingSurveysPanel');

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
  // Chantier SONDAGES-REUNIONS : panneau « Sondages de la réunion », après les panneaux existants (10, 20, 30, 35).
  meetingPanels: [{ key: 'surveys-meeting', order: 40, render: (ctx) => <MeetingSurveysPanel ctx={ctx} /> }],
};
