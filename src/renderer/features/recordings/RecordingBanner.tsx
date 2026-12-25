/**
 * L'enregistrement en cours, en tête de tout écran (G-reunions-1, UC-30 : enregistrement visible) : ce qui est enregistré, depuis
 * combien de temps, le mettre en pause, l'arrêter, revenir à sa réunion. Le bandeau reste en vue quand la page défile
 * (`recording-banner.css`). Toujours monté : il est le témoin sans lequel rien ne s'enregistre (`live-capture.ts`).
 */
import { useEffect, useState } from 'react';
import { projectWritable } from '../../../core/domain/project-writable';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Sign } from '../../components/icons';
import { afterLeaveGuards } from '../../components/leave-guard';
import { Button } from '../../components/ui';
import { requestMeeting } from '../../shell/menu/meeting-request';
import { useNavigation, type NavigationApi } from '../../shell/navigation';
import { guardCaptureExits } from './capture-exits';
import { captureClock, liveCapture, useCapturedSeconds, useLiveCapture, type CaptureMeeting, type LiveCaptureView, type RunningCapture } from './live-capture';
import './recording-banner.css';

/** Ouvre la réunion enregistrée. `anchor` : même onglet déjà ouvert sur une autre réunion, l'onglet se rouvre sur la bonne. */
export function backToMeeting(nav: Pick<NavigationApi, 'route' | 'navigate'>, m: CaptureMeeting): void {
  const go = () => {
    requestMeeting(m.projectId, m.meetingId);
    nav.navigate({ kind: 'project', projectId: m.projectId, tab: 'tab:meetings', anchor: m.meetingId });
  };
  // Dans le même projet, le cadre ne demande rien avant de quitter une saisie : la question est posée ici.
  if (nav.route.kind === 'project' && nav.route.projectId === m.projectId) afterLeaveGuards(go);
  else go();
}

const stateWords = (r: RunningCapture): string =>
  r.ending === 'keep'
    ? 'Micro coupé. Le son est en train d’être gardé…'
    : r.ending === 'drop'
      ? 'Micro coupé. L’enregistrement est en train d’être abandonné…'
      : r.stopped
        ? 'Enregistrement interrompu (micro fermé)'
        : r.paused
          ? 'Enregistrement en pause (micro coupé)'
          : 'Enregistrement en cours';

export interface RecordingBannerActions {
  onPause(): void;
  onResume(): void;
  onStop(): void;
  onBack(m: CaptureMeeting): void;
  onDismiss(): void;
}

/** Vue pure. `writable` : le projet de la réunion se modifie encore (garder et reprendre écrivent ; la pause reste toujours permise). */
export function RecordingBannerView({
  view,
  seconds,
  busy,
  writable,
  error,
  actions,
}: {
  view: LiveCaptureView;
  seconds: number;
  busy: boolean;
  writable: boolean;
  error: ApiError | null;
  actions: RecordingBannerActions;
}) {
  const r = view.running;
  const here = (m: CaptureMeeting) => view.panels.includes(m.meetingId);
  if (!r) {
    // Fin sans geste de la personne : dite ici tant que l'écran de la réunion ne la montre pas lui-même.
    const i = view.incident;
    if (!i || here(i.meeting)) return null;
    return (
      <div className="recording-banner recording-banner-ended" role="alert" data-recording-banner="arret">
        <span>
          <strong>L’enregistrement de « {i.meeting.title} » s’est arrêté.</strong> {i.error.message}
        </span>
        <Button size="sm" onClick={() => actions.onBack(i.meeting)}>
          Revenir à la réunion
        </Button>
        <Button size="sm" variant="ghost" onClick={actions.onDismiss}>
          Fermer ce message
        </Button>
      </div>
    );
  }
  const quiet = r.paused || r.stopped || r.ending !== undefined;
  const locked = writable ? undefined : 'Ce projet ne se modifie plus : l’enregistrement ne peut être ni repris ni gardé.';
  const said = error ?? (view.incident && !here(r.meeting) ? view.incident.error : null);
  return (
    <div
      className={quiet ? 'recording-banner recording-banner-quiet' : 'recording-banner'}
      role="group"
      aria-label="Enregistrement de la réunion"
      data-recording-banner={r.ending ? 'fin' : r.stopped ? 'interrompue' : r.paused ? 'pause' : 'en-cours'}
    >
      <Sign kind={quiet ? 'paused' : 'recording'} />
      <strong role="status">{stateWords(r)}</strong>
      {!r.ending && (
        <span className="recording-banner-clock" role="timer" aria-label={`Durée enregistrée : ${captureClock(seconds)}`}>
          {captureClock(seconds)}
        </span>
      )}
      <span className="recording-banner-title" title={r.meeting.title}>
        {r.meeting.title}
      </span>
      {!r.ending && !r.stopped && (
        <Button size="sm" disabled={busy || (r.paused && !writable)} title={r.paused ? locked : undefined} onClick={r.paused ? actions.onResume : actions.onPause}>
          {r.paused ? 'Reprendre' : 'Pause'}
        </Button>
      )}
      {!r.ending && (
        <Button size="sm" variant="primary" disabled={busy || !writable} title={locked} onClick={actions.onStop}>
          Arrêter et conserver
        </Button>
      )}
      {!here(r.meeting) && (
        <Button size="sm" variant="ghost" onClick={() => actions.onBack(r.meeting)}>
          Revenir à la réunion
        </Button>
      )}
      {said && (
        <span className="recording-banner-error" role="alert">
          {said.message}
        </span>
      )}
    </div>
  );
}

export function RecordingBanner() {
  const view = useLiveCapture();
  const nav = useNavigation();
  const seconds = useCapturedSeconds(view.running);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  useEffect(() => liveCapture.witness(), []);
  useEffect(() => guardCaptureExits(), []);
  // Page rechargée : React ne démonte rien, le micro est rendu ici.
  useEffect(() => {
    const onHide = () => liveCapture.abandonPage();
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, []);

  const meeting = view.running?.meeting ?? null;
  const captures = useQuery(
    () => (meeting ? call('recordings.captures', { meetingId: meeting.meetingId }) : Promise.resolve(null)),
    [meeting?.meetingId],
    (n) => n.some((x) => x.entityKind.startsWith('recording')),
  );
  const project = useQuery(
    () => (meeting ? call('projects.get', { id: meeting.projectId }) : Promise.resolve(null)),
    [meeting?.projectId],
    (n) => n.some((x) => x.entityKind === 'project' && x.projectId === meeting?.projectId),
  );
  // Accord retiré ailleurs (rubrique « Enregistrements ») : l'espace a déjà terminé la capture, le micro est rendu.
  useEffect(() => {
    if (captures.data) liveCapture.sync(captures.data);
  }, [captures.data]);
  useEffect(() => setError(null), [view.running?.captureId]);

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      if (liveCapture.isOpen()) setError(toApiError(e));
      else if (meeting) liveCapture.report(meeting, e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <RecordingBannerView
      view={view}
      seconds={seconds}
      busy={busy}
      writable={!project.data || projectWritable(project.data.project, 'reunions')}
      error={error}
      actions={{
        onPause: () => void act(() => liveCapture.pause()),
        onResume: () => void act(() => liveCapture.resume()),
        onStop: () => void act(() => liveCapture.finish(true)),
        onBack: (m) => backToMeeting(nav, m),
        onDismiss: () => liveCapture.clearIncident(),
      }}
    />
  );
}
