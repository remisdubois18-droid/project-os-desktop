/** Module d'interface « accueil du Studio » (D-625) : que créer, et ce qui a été modifié en dernier. */
import { lazyScreen } from '../../components/lazy-screen';
import type { FeatureModule } from '../types';
import './studio-home.css';

const StudioHomePage = lazyScreen(() => import('./StudioHomePage'), 'StudioHomePage');

export const studioHomeFeature: FeatureModule = {
  id: 'studio-home',
  sections: [{ key: 'studio-home', label: 'Accueil du Studio', order: 9, render: () => <StudioHomePage /> }],
};
