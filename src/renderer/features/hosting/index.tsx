/**
 * Module d'interface « hosting » — responsable : Chantier O — Hébergement du point (vague 7, UC-42, lot C6).
 * Section d'espace « Point de synchronisation sur ce poste » : créer, démarrer, arrêter, sauvegarder et restaurer le
 * point ; jeton d'amorçage affiché une seule fois. L'assistant du chantier P renvoie vers cette section (clé `hosting`).
 */
import type { FeatureModule } from '../types';
import { HostingPage } from './HostingPage';

export const hostingFeature: FeatureModule = {
  id: 'hosting',
  sections: [{ key: 'hosting', label: 'Point sur ce poste', order: 72, render: () => <HostingPage /> }],
  projectTabs: [],
};
