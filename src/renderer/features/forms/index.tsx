/** Module d'interface « forms » (D-702 à D-704) : onglet de projet « Formulaires ». Ceux des demandes sont dans la page « Demandes ». */
import { lazyScreen } from '../../components/lazy-screen';
import type { FeatureModule } from '../types';
const FormsTab = lazyScreen(() => import('./FormsTab'), 'FormsTab');

export const formsFeature: FeatureModule = {
  id: 'forms',
  sections: [],
  projectTabs: [{ key: 'forms', label: 'Formulaires', order: 51, group: 'pilotage', isAvailable: () => true, render: (ctx) => <FormsTab ctx={ctx} /> }],
};
