/**
 * Module d'interface « recordings » — responsable : Chantier M — Fournisseurs (UC-30, UC-31).
 * Section d'espace « Enregistrements » : notice, conservation, accords, import d'un audio, transcription, extraction
 * d'actions. Aucun onglet de projet (la liste figée des onglets ne change pas). Panneau « Transcription » dans l'écran
 * de la réunion (notice, micro, import, transcription ; point d'extension `meetingPanels`, pré-câblage P3-3 ; C2).
 */
import { call } from '../../api/client';
import type { FeatureModule } from '../types';
import { decodeAudioToWav } from './decodeAudio';
import { CutRecordingHere, CutRecordingsBanner } from './CutRecordings';
import { RecordingBanner } from './RecordingBanner';
import { RetentionNoticeBanner } from './RetentionNoticeBanner';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const MeetingPreparationChecks = lazyScreen(() => import('./MeetingPreparationChecks'), 'MeetingPreparationChecks');
const RecordingsPage = lazyScreen(() => import('./RecordingsPage'), 'RecordingsPage');
const TranscriptionPanel = lazyScreen(() => import('./TranscriptionPanel'), 'TranscriptionPanel');
import { failureOf, transcribeOnPoste, type CallFn } from './transcription-model';
import './recordings.css';
import './transcription.css';
import './recordings-frise.css';
import { lazyScreen } from '../../components/lazy-screen';

export const recordingsFeature: FeatureModule = {
  id: 'recordings',
  sections: [{ key: 'recordings', label: 'Enregistrements', order: 17, render: () => <RecordingsPage /> }],
  projectTabs: [],
  // Témoin de l'enregistrement sur tout écran (G-reunions-1) : jamais chargé à la demande, rien ne s'enregistre sans lui.
  moduleBanners: [
    { key: 'recording-live', order: 1, render: () => <RecordingBanner /> },
    { key: 'recording-cut', order: 3, render: () => <CutRecordingsBanner /> },
    // Annonce avant l'effacement automatique (D-1441), à côté de celle des projets clos.
    { key: 'recording-retention', order: 13, render: () => <RetentionNoticeBanner /> },
  ],
  // Panneau « Transcription » : prend la place de l'ancien panneau « Enregistrement » (même clé, même ordre) ; la capture du
  // micro en est l'étape « Source » (variante intégrée de `MeetingRecordingPanel`).
  meetingPanels: [
    { key: 'recording-cut', order: 1, top: true, render: (ctx) => <CutRecordingHere meetingId={ctx.meetingId} /> },
    { key: 'recordings', order: 10, render: (ctx) => <TranscriptionPanel ctx={ctx} /> },
  ],
  // Mandat D-288, r3-avant (RD-1b ; relance 1, R0) : encart du bloc « Avant la séance » (test du micro, moteur, notice et accord).
  meetingPreparationPanels: [{ key: 'recordings-preparation', order: 10, render: (ctx) => <MeetingPreparationChecks ctx={ctx} /> }],
  // Mandat D-288, r2-source (RD-3a, D-300) : la même chaîne que « Transcrire », pour le bloc de clôture de la réunion
  // (lu par `meetingTranscriber()` du registre ; un module d'interface n'en importe pas un autre).
  meetingTranscriber: {
    transcribeOnPoste: async (p) =>
      transcribeOnPoste(
        { call: call as unknown as CallFn, decode: decodeAudioToWav, isCancelled: p.isCancelled, setStage: p.onStage, onDuration: () => undefined },
        { recordingId: p.recordingId, language: p.language, engine: await call('providers.localEngine') },
      ),
    failureOf,
  },
};
