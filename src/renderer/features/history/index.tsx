/**
 * Module d'interface « history » — responsable : Chantier A — Journal d'historique (UC-37).
 * Section d'espace « Journal » (lecture seule). Données : méthodes `backup.audit*`.
 */
import type { FeatureModule } from '../types';
import { lazyScreen } from '../../components/lazy-screen';

// Écrans chargés à la demande (US-018, D-327).
const JournalPage = lazyScreen(() => import('./JournalPage'), 'JournalPage');

export const historyFeature: FeatureModule = {
  id: 'history',
  sections: [{ key: 'journal', label: 'Journal', order: 80, render: () => <JournalPage /> }],
  projectTabs: [],
};
