/**
 * Module d'interface « sharing » — responsable : chantier F2-DEPOT-DOSSIER (axe F « Partage de projet », UC-42 partiel, UC-03 partiel, UC-37).
 * Une rubrique « Partage de projets », juste après « Dossier des documents » ; rangée sous « Plus » en mode « Personne seule » (aucun mot nouveau
 * ailleurs : ni dans l'écran d'un projet, ni dans l'accueil, ni dans le menu principal).
 */
import type { FeatureModule } from '../types';
import { RelayBanner } from './RelayBanner';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const SharingPage = lazyScreen(() => import('./SharingPage'), 'SharingPage');
import { SHARING_TITLE } from './sharing-messages';
import './sharing.css';
import { lazyScreen } from '../../components/lazy-screen';

export const sharingFeature: FeatureModule = {
  id: 'sharing',
  sections: [{ key: 'sharing', label: SHARING_TITLE, order: 23, render: () => <SharingPage /> }],
  // Bandeau « Chez Marie jusqu'au … » de la fiche d'un projet (F3) : par `modulePanels`, `ProjectPage.tsx` n'est pas touché.
  modulePanels: [{ key: 'relay', order: 20, placements: ['project'], render: (ctx) => (ctx.projectId ? <RelayBanner projectId={ctx.projectId} /> : null) }],
};
