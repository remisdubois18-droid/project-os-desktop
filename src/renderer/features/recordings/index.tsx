/**
 * Module d'interface « recordings » — responsable : Chantier M — Fournisseurs (UC-30, UC-31).
 * Section d'espace « Enregistrements » : notice, conservation, accords, import d'un audio, transcription, extraction
 * d'actions. Aucun onglet de projet (la liste figée des onglets ne change pas) ; le panneau de l'écran de réunion
 * (capture) attend un point d'extension de la coordination.
 */
import type { FeatureModule } from '../types';
import { RecordingsPage } from './RecordingsPage';
import './recordings.css';

export const recordingsFeature: FeatureModule = {
  id: 'recordings',
  sections: [{ key: 'recordings', label: 'Enregistrements', order: 17, render: () => <RecordingsPage /> }],
  projectTabs: [],
};
