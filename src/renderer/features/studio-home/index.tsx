/** Module d'interface « Modèles » (D-735) : créer et ranger tous les modèles de l'espace. */
import { lazyScreen } from '../../components/lazy-screen';
import type { FeatureModule } from '../types';
import './studio-home.css';

const StudioHomePage = lazyScreen(() => import('./StudioHomePage'), 'StudioHomePage');

export const studioHomeFeature: FeatureModule = {
  id: 'studio-home',
  sections: [{ key: 'studio-home', label: 'Modèles', order: 9, render: () => <StudioHomePage /> }],
};
