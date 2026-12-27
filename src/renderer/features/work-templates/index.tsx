/** Module d'interface « autres modèles » (D-714 ; UC-16, UC-26) : rubrique du Studio. Chaque modèle se garde et s'emploie dans son propre écran. */
import { lazyScreen } from '../../components/lazy-screen';
import { OTHER_TEMPLATES_KEY } from '../../components/work-templates/use-work-templates';
import type { FeatureModule } from '../types';
// Écran chargé à la demande (US-018, D-327).
const WorkTemplatesPage = lazyScreen(() => import('./WorkTemplatesPage'), 'WorkTemplatesPage');

export const workTemplatesFeature: FeatureModule = {
  id: 'work-templates',
  sections: [{ key: OTHER_TEMPLATES_KEY, label: 'Autres modèles', order: 20.65, render: () => <WorkTemplatesPage /> }],
};
