/**
 * Encart du module « recordings » dans le bloc « Avant de démarrer » de l'onglet « Pendant la réunion » (D4 de l'audit du 18/12/2026,
 * GES-01, D-474 ; anciennement bloc « Avant la séance » de la préparation) (mandat D-288, tranche r3-avant ;
 * RD-1b ; point d'extension `meetingPreparationPanels`, relance 1, R0) : **Tester le micro** (`MicrophoneTest` tel quel, D-304), état
 * du moteur de transcription (`EngineStatusView`, `engineView` : même vue que le panneau Transcription), notice et accord
 * d'enregistrement prêts ou non (`meetingRecordingRead`). La raison « test du micro indisponible » et les droits sont ceux du panneau
 * Transcription (`micTestUnavailableReason`, `transcriptionRights` : une seule règle).
 *
 * L'encart **se lit sans écrire** : lectures par `meetingRecordingRead` et `call` ;
 * seul le geste « Tester le micro » ouvre le micro, sans rien écrire.
 *
 * D4 (GES-01) : l'état du moteur de transcription et le choix du son à enregistrer (« Micro seul » ou « Micro et son du poste »,
 * rd-0e) ne sont plus répétés ici : ils sont montrés une seule fois, dans le panneau Transcription, à côté de « Démarrer
 * l'enregistrement ».
 */
import type { CaptureSummary } from '../../../core/contracts/api/recordings';
import { useQuery } from '../../api/hooks';
import { ReadyLine, ReadyList } from '../../components/ready-line';
import type { MeetingPanelContext } from '../types';
import { MicrophoneTest } from './MicrophoneTest';
import { meetingRecordingRead } from './reads';
import { micTestUnavailableReason, transcriptionRights } from './TranscriptionPanel';

type RecordingState = Awaited<ReturnType<typeof meetingRecordingRead>>;

export interface PreparationChecksData {
  /** `undefined` : en lecture ; `null` : illisible pour ce compte. */
  recording: RecordingState | undefined;
  canTestMic: boolean;
}

/** Vue de l'encart (pure, essais) : toutes les lectures sont données. */
export function MeetingPreparationChecksView({ ctx, data }: { ctx: MeetingPanelContext; data: PreparationChecksData }) {
  const rec = data.recording;
  const captures: readonly Pick<CaptureSummary, 'status'>[] = rec?.captures ?? [];
  const reason = micTestUnavailableReason({ projectClosed: ctx.project.project.status !== 'active', editable: ctx.editable, captures, canTest: data.canTestMic });
  const noticeReady = rec === undefined || rec === null ? null : !!rec.notice;
  const consentReady = rec === undefined || rec === null ? null : !!rec.recordingConsent;
  return (
    <div className="recordings-preparation" data-recordings-preparation={ctx.meetingId}>
      <h4>Micro</h4>
      <div data-before-mic>
        <MicrophoneTest meetingId={ctx.meetingId} disabledReason={reason} />
      </div>
      <h4>Notice et accord</h4>
      <ReadyList>
        <ReadyLine
          testId="notice"
          ok={noticeReady}
          label="Notice d’information"
          detail={noticeReady === null ? 'votre compte ne peut pas lire l’état des enregistrements.' : noticeReady ? 'enregistrée : elle sera montrée aux participants.' : 'à enregistrer dans le panneau Transcription avant un enregistrement.'}
        />
        <ReadyLine
          testId="consent"
          ok={consentReady}
          label="Accord d’enregistrement"
          detail={consentReady === null ? 'état inconnu.' : consentReady ? 'en vigueur pour cette réunion.' : 'il sera demandé au premier enregistrement, après l’information des participants.'}
        />
      </ReadyList>
    </div>
  );
}

/** Encart déclaré par `recordings/index.tsx` (`meetingPreparationPanels`) : lectures seules, puis la vue. */
export function MeetingPreparationChecks({ ctx }: { ctx: MeetingPanelContext }) {
  const projectId = ctx.project.project.id;
  const recording = useQuery(() => meetingRecordingRead(ctx.meetingId, projectId), [ctx.meetingId], (n) => n.some((x) => x.entityKind.startsWith('recording')));
  const rights = useQuery(() => transcriptionRights(projectId), [projectId]);
  return <MeetingPreparationChecksView ctx={ctx} data={{ recording: recording.data, canTestMic: rights.data?.micTest ?? true }} />;
}
