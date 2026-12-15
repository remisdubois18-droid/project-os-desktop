/**
 * Module d'interface « reports » — titulaire : chantier BAO-7 (UC-15, D-259). Encart « Météo du projet » du tableau de bord
 * (tout projet) et onglet « Points d'avancement » du groupe Pilotage. Un onglet plutôt qu'un panneau : l'encart y mène par
 * `showTab`, sans état de fenêtre à tenir, et la liste datée a la place d'une page.
 */
import type { FeatureModule } from '../types';
import { ReportsCockpitCard } from './ReportsCockpitCard';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const ReportsTab = lazyScreen(() => import('./ReportsTab'), 'ReportsTab');
import './reports.css';
import { lazyScreen } from '../../components/lazy-screen';

export const reportsFeature: FeatureModule = {
  id: 'reports',
  sections: [],
  projectTabs: [
    {
      key: 'reports',
      label: 'Points d’avancement',
      order: 15,
      group: 'pilotage',
      isAvailable: () => true,
      render: (ctx) => <ReportsTab ctx={ctx} />,
    },
  ],
  cockpitCards: [
    {
      key: 'reports',
      order: 5,
      isAvailable: () => true,
      render: (ctx) => <ReportsCockpitCard ctx={ctx} />,
    },
  ],
};
