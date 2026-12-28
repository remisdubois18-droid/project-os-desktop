/** Module d'interface « quick-add » (D-747, D-748) : ajouter une tâche depuis n'importe quel logiciel, et le réglage de ce raccourci. */
import { lazyScreen } from '../../../components/lazy-screen';
import type { FeatureModule } from '../../types';
import { QUICK_ADD_SECTION_KEY, QuickAddHost } from './QuickAddHost';
import './quick-window.css';

const QuickAddPage = lazyScreen(() => import('./QuickAddPage'), 'QuickAddPage');

export const quickAddFeature: FeatureModule = {
  id: 'quick-add',
  sections: [{ key: QUICK_ADD_SECTION_KEY, label: 'Raccourci d’ajout', order: 27, render: () => <QuickAddPage /> }],
  moduleBanners: [{ key: 'quick-add', order: 2, render: () => <QuickAddHost /> }],
};
