/** Module d'interface « modèles de page, de rapport, de sondage et de tâche » (D-714, D-736 ; UC-16, UC-26) : leur éditeur, ouvert depuis « Modèles ». */
import { lazyScreen } from '../../components/lazy-screen';
import { OTHER_TEMPLATES_KEY } from '../../components/work-templates/use-work-templates';
import type { FeatureModule } from '../types';
// Écran chargé à la demande (US-018, D-327).
const WorkTemplatePage = lazyScreen(() => import('./WorkTemplatePage'), 'WorkTemplatePage');

export const workTemplatesFeature: FeatureModule = {
  id: 'work-templates',
  sections: [{ key: OTHER_TEMPLATES_KEY, label: 'Modèle de page, de rapport, de sondage ou de tâche, abaque', order: 20.65, render: () => <WorkTemplatePage /> }],
};
