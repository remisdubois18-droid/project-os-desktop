/**
 * Panneau « Enregistrement » dans l'écran de la réunion (mission 3, points 1 et 2 ; pré-câblage P3-3, D3-6) : état de
 * l'accord d'enregistrement ; capture du micro armée par le module (le micro n'est accordé qu'entre le démarrage et
 * l'arrêt ou la pause) ; indicateur visible pendant la capture ; pause, reprise, arrêt, abandon ; morceaux d'une seconde
 * envoyés dans l'ordre et écrits en flux ; capture interrompue à reprendre ou supprimer ; enregistrements de la réunion
 * (transcription et extraction avec leurs accords, comme dans la section « Enregistrements »).
 *
 * La capture elle-même vit hors de cet écran (`live-capture.ts`, G-reunions-1) : le quitter ne coupe pas le micro, le bandeau
 * `RecordingBanner` la suit sur tout autre écran ; ce panneau la montre et la commande quand il est affiché.
 *
 * Son du poste (mandat D-288, tranche rd-0e ; RD-0e) : la source est choisie avant le démarrage (« Micro seul » ou « Micro
 * et son du poste », même choix que dans « Avant la séance ») ; le son du poste est mêlé au micro en une piste. Panne
 * (suites de r1-panne) : signalée même pendant une pause ou après un envoi refusé.
 */
import { useEffect, useId, useState } from 'react';
import { CAPTURE_AUDIO_SOURCES, type CaptureSummary } from '../../../core/contracts/api/recordings';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, Spinner, formatDateTime } from '../../components/ui';
import type { MeetingPanelContext } from '../types';
import { captureSecondsOf, RecordingCard } from './RecordingsPage';
import { CAPTURE_SOURCE_LABELS, captureSourceStore, SYSTEM_AUDIO_SUPPORT, useCaptureSource } from './capture-lifecycle';
import { captureClock, liveCapture, otherCaptureText, useCapturedSeconds, useLiveCapture } from './live-capture';
import { MIC_TEST_BLOCKS_CAPTURE, useMicrophoneTestActive } from './MicrophoneTest';
import { Sign } from '../../components/icons';
import { projectWritable, teamReadNote } from '../../../core/domain/project-writable';

/**
 * Choix de la source du son avant le démarrage (rd-0e) : gardé par réunion sur ce poste ; le même composant est montré
 * dans « Avant la séance » et dans le panneau, avant « Démarrer l'enregistrement ».
 */
export function CaptureSourceChoice({ meetingId, disabled }: { meetingId: string; disabled: boolean }) {
  const source = useCaptureSource(meetingId);
  // Un nom de groupe par emplacement : le même choix est montré deux fois (« Avant la séance » et le panneau).
  const group = useId();
  return (
    <fieldset className="capture-source" data-capture-source={meetingId} disabled={disabled}>
      <legend className="small">Son à enregistrer</legend>
      {CAPTURE_AUDIO_SOURCES.map((s) => (
        <label key={s} className="small">
          <input type="radio" name={`capture-source-${group}`} value={s} checked={source === s} disabled={disabled} onChange={() => captureSourceStore.set(meetingId, s)} /> {CAPTURE_SOURCE_LABELS[s]}
        </label>
      ))}
      <span className="small muted">
        {' '}
        « Micro et son du poste » : pour une visio tenue dans l’outil d’un autre, les voix entendues dans votre casque sont mêlées à votre micro. {SYSTEM_AUDIO_SUPPORT} Un casque évite l’écho. Aucune image n’est enregistrée.
      </span>
    </fieldset>
  );
}

/**
 * Variante « intégrée » (C2) : le panneau « Transcription » porte l'élément `data-recording-panel`, la notice, la case
 * d'information et la liste des enregistrements ; ce composant n'est plus que l'étape « micro ». L'accord
 * d'enregistrement se donne au premier geste (`ensureConsent`), la case étant remise à faux après la décision.
 */
export interface IntegratedMicro {
  /** Notice enregistrée et case d'information cochée (ou accord déjà en vigueur) : le premier geste peut donner l'accord. */
  ready: boolean;
  ensureConsent(): Promise<void>;
  onChanged(): void;
}

export function MeetingRecordingPanel({ ctx, integrated }: { ctx: MeetingPanelContext; integrated?: IntegratedMicro }) {
  const { meetingId } = ctx;
  const view = useLiveCapture();
  // `view.changes` : fin ou panne survenue hors d'un geste de ce panneau, l'état est relu.
  const state = useQuery(() => call('recordings.meeting', { meetingId }), [meetingId, view.changes], (n) => n.some((x) => x.entityKind.startsWith('recording')));
  // Capture de cette réunion seulement : celle d'une autre réunion se commande depuis le bandeau.
  const running = view.running?.meeting.meetingId === meetingId ? view.running : null;
  const other = running ? null : view.running;
  const seconds = useCapturedSeconds(running);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  // « Démarrer l'enregistrement » indisponible pendant un test du micro, où qu'il soit lancé (r3-micro, relance 1, R1).
  const micTesting = useMicrophoneTestActive();

  // Témoin de la capture tant qu'il est affiché ; quitter l'écran ne coupe rien, le bandeau prend la suite.
  useEffect(() => liveCapture.panel(meetingId), [meetingId]);
  // Capture terminée par l'espace (retrait ou refus d'accord, durée atteinte…) : micro rendu, cause affichée (LM3-2).
  useEffect(() => {
    if (state.data) liveCapture.sync(state.data.captures);
  }, [state.data]);

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    liveCapture.clearIncident();
    try {
      await fn();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
      state.reload();
      integrated?.onChanged();
    }
  };

  const start = () => act(() => liveCapture.start({ meetingId, projectId: ctx.project.project.id, title: state.data!.meeting.title, source: captureSourceStore.get(meetingId), ensureConsent: integrated?.ensureConsent }));
  const pause = () => act(() => liveCapture.pause());
  const resume = () => act(() => liveCapture.resume());
  const finish = (keep: boolean) => act(() => liveCapture.finish(keep));

  if (!state.data) return state.error ? <ErrorBanner error={state.error} /> : <Spinner />;
  const s = state.data;
  const others = s.captures.filter((c) => c.id !== running?.captureId && c.id !== view.endedId);
  const orphans = others.filter((c) => c.status === 'active' || c.status === 'paused');
  const interrupted = others.filter((c) => c.status === 'interrupted');
  const readOnly = !projectWritable(ctx.project.project, 'reunions');
  const readOnlyTeam = ctx.project.project.status === 'active' ? teamReadNote(ctx.project.project, 'reunions') : null;
  const canStart = (!!s.recordingConsent || !!integrated?.ready) && ctx.editable && !readOnly && !view.running && !busy;

  const Root = integrated ? 'div' : 'section';
  return (
    <Root
      className={integrated ? 'recordings-meeting-panel recordings-integrated' : 'card recordings-meeting-panel'}
      aria-label="Enregistrement de la réunion"
      {...(integrated ? {} : { 'data-recording-panel': meetingId })}
    >
      {!integrated && <h3>Enregistrement</h3>}
      <ErrorBanner error={error ?? (view.incident?.meeting.meetingId === meetingId ? view.incident.error : null)} />
      {readOnly && (
        <p className="small muted" data-readonly="project-closed">
          {readOnlyTeam ?? 'Projet clôturé : lecture seule.'}
        </p>
      )}
      <p className="small">
        {s.recordingConsent ? (
          <Badge tone="success">Enregistrement accordé le {formatDateTime(s.recordingConsent.at)} par {s.recordingConsent.by}</Badge>
        ) : (
          <>
            <Badge tone="neutral">Aucun accord d’enregistrement en vigueur</Badge>{' '}
            {integrated
              ? 'L’accord se donne à votre premier geste, une fois la notice enregistrée et la case d’information cochée.'
              : 'L’accord se donne après la notice aux participants, dans Portefeuille, Réunions, affichage « Enregistrements ».'}
          </>
        )}
      </p>
      {running?.ending ? (
        <div className="recordings-live recordings-live-paused" role="status" aria-live="polite" data-capture="fin">
          <strong>{running.ending === 'keep' ? 'Micro coupé. Le son est en train d’être gardé…' : 'Micro coupé. L’enregistrement est en train d’être abandonné…'}</strong>
        </div>
      ) : running ? (
        <div className={running.paused ? 'recordings-live recordings-live-paused' : 'recordings-live'} role="status" aria-live="polite" data-capture={running.stopped ? 'interrompue' : running.paused ? 'pause' : 'en-cours'}>
          <strong>{running.stopped ? 'Capture interrompue (micro fermé)' : running.paused ? <><Sign kind="paused" /> Capture en pause (micro coupé)</> : <><Sign kind="recording" /> Enregistrement en cours</>}</strong>
          {running.source === 'microphone+system' && <span data-capture-with-system> (micro et son du poste)</span>} — {captureClock(seconds)} — {Math.ceil(running.bytes / 1024)} Ko écrits
          <span className="small muted">
            {' '}
            (au plus {Math.round(running.maxBytes / 1024 / 1024)} Mo et {running.maxSeconds / 3600} h par capture)
          </span>
          {running.systemLost && !running.stopped && (
            <p className="small" data-system-audio-lost>
              Le son du poste n’est plus capté : seul le micro est enregistré.
            </p>
          )}
          <div className="recordings-actions">
            {!running.stopped && (running.paused ? (
              <Button size="sm" disabled={busy} onClick={resume}>
                Reprendre
              </Button>
            ) : (
              <Button size="sm" disabled={busy} onClick={pause}>
                Pause
              </Button>
            ))}
            <Button size="sm" variant="primary" disabled={busy} onClick={() => finish(true)}>
              Arrêter et conserver
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => finish(false)}>
              Abandonner
            </Button>
          </div>
        </div>
      ) : (
        <>
        <CaptureSourceChoice meetingId={meetingId} disabled={busy || !ctx.editable || readOnly} />
        {other && (
          <p className="small" data-other-capture={other.meeting.meetingId}>
            {otherCaptureText(other.meeting.title)}
          </p>
        )}
        <div className="recordings-actions">
          <Button variant="primary" disabled={!canStart || micTesting} title={micTesting ? MIC_TEST_BLOCKS_CAPTURE : undefined} onClick={start}>
            Démarrer l’enregistrement
          </Button>
          <span className="small muted">Le micro n’est ouvert qu’entre le démarrage et l’arrêt ; rien n’est envoyé hors du poste.</span>
        </div>
        </>
      )}
      {orphans.map((c: CaptureSummary) => (
        <div key={c.id} className="banner banner-warning" data-capture-orphan={c.id}>
          Capture démarrée le {formatDateTime(c.startedAt)} restée ouverte ({Math.ceil(c.bytes / 1024)} Ko).
          <div className="recordings-actions">
            <Button size="sm" disabled={busy || readOnly} onClick={() => act(async () => void (await call('recordings.stopCapture', { captureId: c.id })))}>
              Terminer et conserver
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(async () => void (await call('recordings.abortCapture', { captureId: c.id })))}>
              Abandonner
            </Button>
          </div>
        </div>
      ))}
      {interrupted.map((c) => (
        <div key={c.id} className="banner banner-warning" data-capture-interrupted={c.id}>
          Capture interrompue le {formatDateTime(c.startedAt)} : {Math.ceil(c.bytes / 1024)} Ko déjà écrits sur le disque.
          {!c.keepable && <> Rien ne peut être conservé (accord de départ plus en vigueur ou aucun son écrit) : supprimez-la.</>}
          <div className="recordings-actions">
            {c.keepable && (
              <Button size="sm" disabled={busy || readOnly} onClick={() => act(async () => void (await call('recordings.recoverCapture', { captureId: c.id, keep: true })))}>
                Conserver la partie enregistrée
              </Button>
            )}
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(async () => void (await call('recordings.recoverCapture', { captureId: c.id, keep: false })))}>
              Supprimer
            </Button>
          </div>
        </div>
      ))}
      {!integrated && s.recordings.length > 0 && (
        <ul className="recordings-list">
          {s.recordings.map((r) => (
            <RecordingCard key={r.id} rec={r} onChanged={() => state.reload()} captureSeconds={captureSecondsOf(s.captures, r.id)} />
          ))}
        </ul>
      )}
    </Root>
  );
}
