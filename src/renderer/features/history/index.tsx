/**
 * Module d'interface « history » — responsable : Chantier A — Journal d'historique (UC-37).
 * Section d'espace « Journal » (lecture seule). Données : méthodes `backup.audit*`.
 */
import type { FeatureModule } from '../types';
import { JournalPage } from './JournalPage';

export const historyFeature: FeatureModule = {
  id: 'history',
  sections: [{ key: 'journal', label: 'Journal', order: 80, render: () => <JournalPage /> }],
  projectTabs: [],
};
