/**
 * Encart du module « recordings » dans le bloc « Avant la séance » de la préparation d'une réunion (mandat D-288, tranche r3-avant ;
 * RD-1b ; point d'extension `meetingPreparationPanels`, relance 1, R0) : **Tester le micro** (`MicrophoneTest` tel quel, D-304), état
 * du moteur de transcription (`EngineStatusView`, `engineView` : même vue que le panneau Transcription), notice et accord
 * d'enregistrement prêts ou non (`meetingRecordingRead`). La raison « test du micro indisponible » et les droits sont ceux du panneau
 * Transcription (`micTestUnavailableReason`, `transcriptionRights` : une seule règle).
 *
 * L'encart **se lit sans écrire** : lectures par `meetingRecordingRead`, `callIfAllowed` et `permissionFor` (aucun refus inscrit) ;
 * seul le geste « Tester le micro » ouvre le micro, sans rien écrire.
 *
 * Son à enregistrer (mandat D-288, tranche rd-0e ; RD-0e) : la source (« Micro seul » ou « Micro et son du poste ») se choisit
 * ici avant la séance ; le choix est gardé sur ce poste pour cette réunion (rien n'est écrit dans l'espace) et repris par
 * le panneau d'enregistrement.
 */
import type { CaptureSummary } from '../../../core/contracts/api/recordings';
import type { LocalEngineState } from '../../../core/contracts/api/providers';
import { useQuery } from '../../api/hooks';
import { callIfAllowed } from '../../components/permissions';
import { ReadyLine, ReadyList } from '../../components/ready-line';
import type { MeetingPanelContext } from '../types';
import { EngineStatusView, useOnModelInstalled } from './EngineStatus';
import { CaptureSourceChoice } from './MeetingRecordingPanel';
import { MicrophoneTest } from './MicrophoneTest';
import { meetingRecordingRead } from './reads';
import { engineView } from './transcription-model';
import { micTestUnavailableReason, transcriptionRights } from './TranscriptionPanel';

type RecordingState = Awaited<ReturnType<typeof meetingRecordingRead>>;

export interface PreparationChecksData {
  /** `undefined` : en lecture ; `null` : illisible pour ce compte. */
  recording: RecordingState | undefined;
  engine: LocalEngineState | null | undefined;
  canPrepareEngine: boolean;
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
      <div data-before-source>
        <CaptureSourceChoice meetingId={ctx.meetingId} disabled={ctx.project.project.status !== 'active' || !ctx.editable} />
      </div>
      <h4>Transcription</h4>
      <div data-before-engine>{data.engine === undefined ? <p className="small muted">Lecture de l’état du moteur…</p> : <EngineStatusView view={engineView(data.engine, data.canPrepareEngine)} />}</div>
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
  const engine = useQuery(() => callIfAllowed('providers.localEngine', {}), [], (n) => n.some((x) => x.entityKind.startsWith('provider')));
  const rights = useQuery(() => transcriptionRights(projectId), [projectId]);
  useOnModelInstalled(engine.reload);
  return (
    <MeetingPreparationChecksView
      ctx={ctx}
      data={{ recording: recording.data, engine: engine.data, canPrepareEngine: rights.data?.prepare ?? false, canTestMic: rights.data?.micTest ?? true }}
    />
  );
}
