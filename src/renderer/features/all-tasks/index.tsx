/** Module d'interface « toutes les tâches » (D-614) : une rubrique du Portefeuille qui réunit les tâches de tous les projets actifs. */
import { lazyScreen } from '../../components/lazy-screen';
import type { FeatureModule } from '../types';
import './all-tasks.css';

const AllTasksPage = lazyScreen(() => import('./AllTasksPage'), 'AllTasksPage');

export const allTasksFeature: FeatureModule = {
  id: 'all-tasks',
  sections: [{ key: 'all-tasks', label: 'Toutes les tâches', order: 6, render: () => <AllTasksPage /> }],
};
