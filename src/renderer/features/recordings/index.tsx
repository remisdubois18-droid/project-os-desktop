/**
 * Module d'interface « recordings » — responsable : Chantier M — Fournisseurs (UC-30, UC-31).
 * Section d'espace « Enregistrements » : notice, conservation, accords, import d'un audio, transcription, extraction
 * d'actions. Aucun onglet de projet (la liste figée des onglets ne change pas). Panneau « Transcription » dans l'écran
 * de la réunion (notice, micro, import, transcription ; point d'extension `meetingPanels`, pré-câblage P3-3 ; C2).
 */
import type { FeatureModule } from '../types';
import { RecordingsPage } from './RecordingsPage';
import { TranscriptionPanel } from './TranscriptionPanel';
import './recordings.css';
import './transcription.css';

export const recordingsFeature: FeatureModule = {
  id: 'recordings',
  sections: [{ key: 'recordings', label: 'Enregistrements', order: 17, render: () => <RecordingsPage /> }],
  projectTabs: [],
  // Panneau « Transcription » : prend la place de l'ancien panneau « Enregistrement » (même clé, même ordre) ; la capture du
  // micro en est l'étape « Source » (variante intégrée de `MeetingRecordingPanel`).
  meetingPanels: [{ key: 'recordings', order: 10, render: (ctx) => <TranscriptionPanel ctx={ctx} /> }],
};
