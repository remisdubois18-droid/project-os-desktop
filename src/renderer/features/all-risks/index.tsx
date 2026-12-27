/** Module d'interface « risques et problèmes de tous les projets » (D-638) : une rubrique du Portefeuille. */
import { lazyScreen } from '../../components/lazy-screen';
import type { FeatureModule } from '../types';

const AllRisksPage = lazyScreen(() => import('./AllRisksPage'), 'AllRisksPage');

export const allRisksFeature: FeatureModule = {
  id: 'all-risks',
  sections: [{ key: 'all-risks', label: 'Risques et problèmes', order: 5.6, render: () => <AllRisksPage /> }],
};
