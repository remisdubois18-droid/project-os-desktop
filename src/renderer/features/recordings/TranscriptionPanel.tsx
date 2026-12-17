/**
 * Panneau « Transcription » de l'écran de la réunion (C2, UC-31) : un seul endroit pour prévenir les participants,
 * enregistrer ou importer un son, transcrire (avancement, annulation) et lire le résultat. Il prend la place de l'ancien
 * panneau « Enregistrement » (même clé `recordings`) dont il garde la capture du micro (variante intégrée).
 * Ouvrir l'écran est une lecture : aucune écriture, aucun refus de droit inscrit au Journal (`reads.ts`, `permissionFor`).
 */
import { useState } from 'react';
import { RECORDING_AUDIO_TYPES, RECORDING_MAX_BYTES, type CaptureSummary } from '../../../core/contracts/api/recordings';
import { gapSentences } from '../../../core/recordings/collection-gaps';
import { DEFAULT_NOTICE } from '../../../core/recordings/notice-default';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed, permissionFor } from '../../components/permissions';
import { Button, ErrorBanner, Spinner } from '../../components/ui';
import type { MeetingPanelContext } from '../types';
import { EngineStatusView, useOnModelInstalled } from './EngineStatus';
import { MeasurePanel } from './MeasurePanel';
import { MeetingRecordingPanel } from './MeetingRecordingPanel';
import { MIC_TEST_BLOCKS_CAPTURE, MicrophoneTest, useMicrophoneTestActive } from './MicrophoneTest';
import { NoticeStepView } from './NoticeStep';
import { NoticeForm, RecordingCard } from './RecordingsPage';
import { RetentionFirstChoice } from './RetentionFirstChoice';
import { TranscriptImportDialog } from './TranscriptImportDialog';
import { meetingRecordingRead } from './reads';
import type { Access } from './TranscribeStep';
import { engineView } from './transcription-model';

const EXTENSIONS = Object.keys(RECORDING_AUDIO_TYPES);

/**
 * Propos non recueillis des captures pas encore devenues des enregistrements (en cours, en pause, interrompues ; RD-4f) :
 * intervalles mesurés par Project OS ; une capture ancienne sans relevé ne fait rien dire.
 */
const LIVE: ReadonlySet<CaptureSummary['status']> = new Set(['active', 'paused', 'interrupted']);

export function CaptureGapsView({ captures }: { captures: readonly CaptureSummary[] }) {
  const lines = captures.filter((c) => !c.recordingId && LIVE.has(c.status)).flatMap((c) => gapSentences(c.gaps).map((g) => ({ key: `${c.id}-${g}`, g })));
  if (!lines.length) return null;
  return (
    <ul className="small recordings-gaps" data-capture-gaps>
      {lines.map((x) => (
        <li key={x.key}>{x.g}</li>
      ))}
    </ul>
  );
}

/**
 * Droits lus par le panneau (et par l'encart « Avant la séance », r3-avant) : une seule lecture, sans refus inscrit. `prepare` : le
 * compte peut préparer le moteur ; `micTest` : il peut tester le micro pour ce projet.
 */
export async function transcriptionRights(projectId: string) {
  return {
    prepare: (await permissionFor('providers.create')) === 'yes' && (await permissionFor('providers.enable')) === 'yes',
    notice: (await permissionFor('recordings.setNotice')) === 'yes',
    write: (await permissionFor('recordings.transcribe', projectId)) !== 'no',
    micTest: (await permissionFor('recordings.testMicrophone', projectId)) !== 'no',
  };
}

/**
 * Raison pour laquelle le test du micro est indisponible (r3-micro ; D-304), `null` s'il est disponible : **une seule règle**, lue par
 * ce panneau et par l'encart « Avant la séance » (r3-avant).
 */
export function micTestUnavailableReason(p: { projectClosed: boolean; editable: boolean; captures: readonly Pick<CaptureSummary, 'status'>[]; canTest: boolean }): string | null {
  return p.projectClosed
    ? 'Projet clôturé : le test du micro est indisponible.'
    : !p.editable
      ? 'Réunion annulée : le test du micro est indisponible.'
      : p.captures.some((c) => c.status === 'active' || c.status === 'paused')
        ? 'Une capture du micro est en cours : le test est indisponible pendant une capture.'
        : !p.canTest
          ? 'Votre compte ne peut pas utiliser le micro pour cette réunion.'
          : null;
}

export function TranscriptionPanel({ ctx }: { ctx: MeetingPanelContext }) {
  const { meetingId } = ctx;
  const projectId = ctx.project.project.id;
  const state = useQuery(() => meetingRecordingRead(meetingId, projectId), [meetingId], (n) => n.some((x) => x.entityKind.startsWith('recording')));
  // Lecture seule, sans refus inscrit : `callIfAllowed` s'abstient quand le droit n'est pas acquis (`null` : état illisible pour ce compte).
  const engineQ = useQuery(() => callIfAllowed('providers.localEngine', {}), [], (n) => n.some((x) => x.entityKind.startsWith('provider')));
  const rightsQ = useQuery(() => transcriptionRights(projectId), [projectId]);
  useOnModelInstalled(engineQ.reload);
  const [informed, setInformed] = useState(false);
  // Test du micro en cours dans la fenêtre (ce panneau ou « Avant la séance ») : état unique (relance 1, R1).
  const micTesting = useMicrophoneTestActive();
  const [importing, setImporting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
      state.reload();
    }
  };

  if (state.data === null)
    return (
      <section className="card" aria-label="Transcription de la réunion" data-unreadable="recordings">
        <p className="muted small">Votre compte ne peut pas lire l’enregistrement ni l’accord d’enregistrement de cette réunion.</p>
      </section>
    );
  if (!state.data) return state.error ? <ErrorBanner error={state.error} /> : <Spinner />;
  const s = state.data;
  const projectClosed = ctx.project.project.status !== 'active';
  const access: Access = projectClosed ? 'project_closed' : !ctx.editable ? 'meeting_cancelled' : 'ok';
  const rights = rightsQ.data ?? { prepare: false, notice: false, write: true, micTest: true };
  const consentInForce = !!s.recordingConsent;
  /** Case d'information cochée et notice enregistrée : le premier geste donne l'accord. */
  const ready = consentInForce || (!!s.notice && informed);
  // L'accord se donne au premier geste ; la case est remise à faux après la décision (MC83-M-3).
  const ensureConsent = async () => {
    if (consentInForce) return;
    await call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    setInformed(false);
  };
  const importAudio = () =>
    act(async () => {
      const path = await call('shell.chooseFile', { title: 'Choisir un fichier audio', filters: [{ name: 'Audio', extensions: EXTENSIONS.map((x) => x.slice(1)) }] });
      if (!path) return;
      await ensureConsent();
      await call('recordings.importAudio', { meetingId, sourcePath: path });
    });
  const captureSeconds = (recId: string) => s.captures.find((c) => c.recordingId === recId)?.seconds ?? null;
  const canImport = ready && ctx.editable && !projectClosed && !busy;
  // Test du micro (r3-micro ; D-304) : sans accord, rien n'est enregistré ; indisponible pendant une capture, et dit pourquoi.
  const micTestBlocked = micTestUnavailableReason({ projectClosed, editable: ctx.editable, captures: s.captures, canTest: rights.micTest });

  return (
    <section className="card transcription-panel" aria-label="Transcription de la réunion" data-recording-panel={meetingId}>
      <h3>Transcription</h3>
      <ErrorBanner error={error} />
      {access === 'project_closed' && (
        <p className="small muted" data-readonly="project-closed">
          Projet clôturé : lecture seule.
        </p>
      )}
      {access === 'meeting_cancelled' && (
        <p className="small muted" data-readonly="meeting-cancelled">
          Réunion annulée : lecture seule.
        </p>
      )}
      {engineQ.data !== undefined && <EngineStatusView view={engineView(engineQ.data, rights.prepare)} />}
      <NoticeStepView
        notice={s.notice}
        consentInForce={consentInForce}
        informed={informed}
        canSetNotice={rights.notice}
        onInformed={setInformed}
        form={<NoticeForm key="draft" notice={null} draft={DEFAULT_NOTICE} onSaved={() => state.reload()} />}
      />
      {/* D-421 (SEC-N15) : à la mise en route, une durée de conservation est proposée (12 mois), jamais imposée. */}
      {s.notice && rights.notice && <RetentionFirstChoice />}
      <div className="transcription-source" data-step="source">
        <h4>Source du son</h4>
        <MicrophoneTest meetingId={meetingId} disabledReason={micTestBlocked} />
        {micTesting && (
          <p className="small muted" data-mic-test-blocks-capture>
            {MIC_TEST_BLOCKS_CAPTURE}
          </p>
        )}
        <MeetingRecordingPanel ctx={ctx} integrated={{ ready: ready && !micTesting, ensureConsent, onChanged: () => state.reload() }} />
        <CaptureGapsView captures={s.captures} />
        <div className="recordings-actions">
          <Button disabled={!canImport} onClick={importAudio}>
            Importer un fichier audio…
          </Button>
          <span className="small muted">
            {Math.round(RECORDING_MAX_BYTES / 1024 / 1024)} Mo au plus ({EXTENSIONS.join(', ')}). Le fichier reste sur ce poste.
          </span>
        </div>
        <div className="recordings-actions">
          <Button disabled={!canImport} onClick={() => setImporting(true)}>
            Importer une transcription…
          </Button>
          <span className="small muted">Séance organisée par un tiers : transcription fournie par l’organisateur, avec sa provenance.</span>
        </div>
        {importing && <TranscriptImportDialog meetingId={meetingId} ready={ready} ensureConsent={ensureConsent} onClose={() => setImporting(false)} onImported={() => state.reload()} />}
      </div>
      <div className="transcription-list" data-step="recordings">
        <h4>Enregistrements de la réunion</h4>
        {s.recordings.length === 0 ? (
          <p className="small muted">Aucun enregistrement pour l’instant : enregistrez avec le micro ou importez un fichier.</p>
        ) : (
          <ul className="recordings-list">
            {s.recordings.map((r) => (
              <RecordingCard key={r.id} rec={r} onChanged={() => state.reload()} compact access={access} canWrite={rights.write} captureSeconds={captureSeconds(r.id)} />
            ))}
          </ul>
        )}
      </div>
      <MeasurePanel projectId={projectId} />
    </section>
  );
}
