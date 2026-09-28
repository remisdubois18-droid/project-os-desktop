/**
 * Module d'interface « sync » — responsable : Chantier K — Collaboration (UC-42 : « point de synchronisation de
 * l'équipe » ; le mot « synchronisation » seul désigne déjà les connecteurs).
 * Section d'espace : adresse du point, profil d'hébergement (R-22), jeton du poste, essai de connexion ; état « conçu ».
 */
import type { FeatureModule } from '../types';
import { SyncPage } from './SyncPage';

export const syncFeature: FeatureModule = {
  id: 'sync',
  sections: [{ key: 'sync', label: 'Point de synchronisation', order: 71, render: () => <SyncPage /> }],
  projectTabs: [],
};
