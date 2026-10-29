/**
 * Module d'interface « sharing » — responsable : chantier F2-DEPOT-DOSSIER (axe F « Partage de projet », UC-42 partiel, UC-03 partiel, UC-37).
 * Une rubrique « Partage de projets », juste après « Dossier des documents » ; rangée sous « Plus » en mode « Personne seule » (aucun mot nouveau
 * ailleurs : ni dans l'écran d'un projet, ni dans l'accueil, ni dans le menu principal).
 */
import type { FeatureModule } from '../types';
import { SharingPage } from './SharingPage';
import { SHARING_TITLE } from './sharing-messages';
import './sharing.css';

export const sharingFeature: FeatureModule = {
  id: 'sharing',
  sections: [{ key: 'sharing', label: SHARING_TITLE, order: 23, render: () => <SharingPage /> }],
};
