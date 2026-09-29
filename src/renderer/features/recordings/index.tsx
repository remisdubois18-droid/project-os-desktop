/**
 * Module d'interface « recordings » — responsable : Chantier M — Fournisseurs (UC-30, UC-31).
 * Section d'espace « Enregistrements » : notice, conservation, accords, import d'un audio, transcription, extraction
 * d'actions. Aucun onglet de projet (la liste figée des onglets ne change pas). Panneau « Enregistrement » dans l'écran
 * de la réunion (capture du micro, point d'extension `meetingPanels`, pré-câblage P3-3).
 */
import type { FeatureModule } from '../types';
import { MeetingRecordingPanel } from './MeetingRecordingPanel';
import { RecordingsPage } from './RecordingsPage';
import './recordings.css';

export const recordingsFeature: FeatureModule = {
  id: 'recordings',
  sections: [{ key: 'recordings', label: 'Enregistrements', order: 17, render: () => <RecordingsPage /> }],
  projectTabs: [],
  meetingPanels: [{ key: 'recordings', order: 10, render: (ctx) => <MeetingRecordingPanel ctx={ctx} /> }],
};
