/**
 * Panneau « Enregistrement » dans l'écran de la réunion (mission 3, points 1 et 2 ; pré-câblage P3-3, D3-6) : état de
 * l'accord d'enregistrement ; capture du micro armée par le module (le micro n'est accordé qu'entre le démarrage et
 * l'arrêt ou la pause) ; indicateur visible pendant la capture ; pause, reprise, arrêt, abandon ; morceaux d'une seconde
 * envoyés dans l'ordre et écrits en flux ; capture interrompue à reprendre ou supprimer ; enregistrements de la réunion
 * (transcription et extraction avec leurs accords, comme dans la section « Enregistrements »).
 */
import { useEffect, useRef, useState } from 'react';
import type { CaptureMimeType, CaptureSummary } from '../../../core/contracts/api/recordings';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, Spinner, formatDateTime } from '../../components/ui';
import type { MeetingPanelContext } from '../types';
import { meetingRecordingRead } from './reads';
import { RecordingCard } from './RecordingsPage';
import { captureLifecycle } from './capture-lifecycle';
import { MIC_TEST_BLOCKS_CAPTURE, useMicrophoneTestActive } from './MicrophoneTest';

const CHUNK_MAX = 1024 * 1024;

/** Type d'enregistrement pris en charge par le navigateur (Chromium : WebM/Opus). */
function recorderType(): { recorder: string; mime: CaptureMimeType } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) return { recorder: 'audio/webm;codecs=opus', mime: 'audio/webm' };
  if (MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')) return { recorder: 'audio/ogg;codecs=opus', mime: 'audio/ogg' };
  return null;
}

interface Live {
  captureId: string;
  recorder: MediaRecorder;
  stream: MediaStream;
  seq: number;
  chain: Promise<void>;
  lifecycle: ReturnType<typeof captureLifecycle>;
  finishing: boolean;
}

const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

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
  const state = useQuery(() => meetingRecordingRead(meetingId, ctx.project.project.id), [meetingId], (n) => n.some((x) => x.entityKind.startsWith('recording')));
  const live = useRef<Live | null>(null);
  const [running, setRunning] = useState<{ paused: boolean; stopped: boolean; bytes: number; startedMs: number; activeMs: number; maxBytes: number; maxSeconds: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  // « Démarrer l'enregistrement » indisponible pendant un test du micro, où qu'il soit lancé (r3-micro, relance 1, R1).
  const micTesting = useMicrophoneTestActive();

  useEffect(() => {
    if (!running || running.paused || running.stopped) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [running]);
  // Écran quitté pendant une capture : le micro est libéré ; la capture reste « en cours » côté espace (à terminer).
  useEffect(() => () => {
    const l = live.current;
    if (!l) return;
    l.lifecycle.dispose();
    l.recorder.ondataavailable = null;
    if (l.recorder.state !== 'inactive') l.recorder.stop();
    l.stream.getTracks().forEach((t) => t.stop());
    live.current = null;
  }, []);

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
      integrated?.onChanged();
    }
  };

  const release = (l: Live) => l.stream.getTracks().forEach((t) => t.stop());

  // Capture vivante terminée par l'espace (retrait ou refus d'accord, durée atteinte…) : micro libéré, panneau remis à
  // zéro, cause affichée (LM3-2), même si la capture était en pause.
  useEffect(() => {
    const l = live.current;
    const c = state.data?.captures.find((x) => x.id === l?.captureId);
    // « interrupted » pour la capture vivante : fin en cours côté espace (écrivain déjà retiré) ; l'état final suit.
    if (!l || !c || c.status === 'active' || c.status === 'paused' || c.status === 'interrupted') return;
    l.lifecycle.dispose();
    l.recorder.ondataavailable = null;
    if (l.recorder.state !== 'inactive') l.recorder.stop();
    release(l);
    live.current = null;
    setRunning(null);
    setError(toApiError(new Error(`Capture arrêtée : ${c.note ?? 'la capture n’est plus en cours'}.`)));
  }, [state.data]);

  const send = (l: Live, blob: Blob) => {
    l.chain = l.chain.then(async () => {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      for (let i = 0; i < bytes.length; i += CHUNK_MAX) {
        const r = await call('recordings.appendCapture', { captureId: l.captureId, seq: l.seq, chunk: bytes.slice(i, i + CHUNK_MAX) });
        l.seq++;
        setRunning((x) => (x ? { ...x, bytes: r.bytes } : x));
      }
    });
    l.chain.catch(async (e: unknown) => {
      // Refus (accord retiré, durée atteinte…) : le micro est libéré, la cause affichée (note de la capture si l'espace
      // l'a terminée, LM3-2).
      l.lifecycle.dispose();
      l.recorder.ondataavailable = null;
      if (l.recorder.state !== 'inactive') l.recorder.stop();
      release(l);
      live.current = null;
      setRunning(null);
      const st = await call('recordings.meeting', { meetingId }).catch(() => null);
      const c = st?.captures.find((x) => x.id === l.captureId);
      setError(c && c.status !== 'active' && c.status !== 'paused' && c.note ? toApiError(new Error(`Capture arrêtée : ${c.note}.`)) : toApiError(e));
      state.reload();
    });
  };

  const start = () =>
    act(async () => {
      const type = recorderType();
      if (!type) throw new Error('Ce poste ne sait pas enregistrer l’audio (WebM ou Ogg Opus).');
      await integrated?.ensureConsent();
      const started = await call('recordings.startCapture', { meetingId, mimeType: type.mime });
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      } catch (e) {
        await call('recordings.abortCapture', { captureId: started.id });
        throw new Error(`Micro indisponible ou refusé : ${e instanceof Error ? e.message : String(e)}`);
      }
      try {
        const recorder = new MediaRecorder(stream, { mimeType: type.recorder });
        const l: Live = { captureId: started.id, recorder, stream, seq: 0, chain: Promise.resolve(), finishing: false,
          lifecycle: captureLifecycle(recorder, () => {
            release(l);
            if (live.current !== l) return;
            setRunning((x) => x ? { ...x, stopped: true, activeMs: x.activeMs + (x.paused ? 0 : Date.now() - x.startedMs) } : x);
            if (!l.finishing) {
              setError(toApiError(new Error('La capture audio s’est interrompue. Conservez la partie enregistrée ou abandonnez-la.')));
              // Arrêter le compteur côté espace après les derniers morceaux ; aucune nouvelle capture n'est lancée.
              // Arrêt du périphérique : l'intervalle non recueilli est marqué « panne » (RD-4f).
              void l.chain.then(() => call('recordings.pauseCapture', { captureId: l.captureId, cause: 'device' })).catch(() => undefined).finally(() => state.reload());
            }
          }, (e) => setError(toApiError(e))),
        };
        recorder.ondataavailable = (e) => { if (e.data.size > 0) send(l, e.data); };
        live.current = l;
        recorder.start(1000);
        const t = Date.now();
        setNow(t);
        setRunning({ paused: false, stopped: false, bytes: 0, startedMs: t, activeMs: 0, maxBytes: started.limits.maxBytes, maxSeconds: started.limits.maxSeconds });
      } catch (e) {
        live.current?.lifecycle.dispose();
        live.current = null;
        stream.getTracks().forEach((t) => t.stop());
        await call('recordings.abortCapture', { captureId: started.id });
        throw e;
      }
    });

  const pause = () =>
    act(async () => {
      const l = live.current;
      if (!l || l.recorder.state !== 'recording') return;
      // Dernières données de l'enregistreur livrées et envoyées avant la pause (M3-M-6) : rien n'arrive après.
      const flushed = new Promise<void>((resolve) => {
        l.recorder.addEventListener('dataavailable', () => resolve(), { once: true });
        setTimeout(resolve, 2000);
      });
      l.recorder.requestData();
      await flushed;
      if (l.recorder.state !== 'recording') return;
      l.recorder.pause();
      l.stream.getTracks().forEach((t) => (t.enabled = false));
      await l.chain;
      await call('recordings.pauseCapture', { captureId: l.captureId });
      setRunning((x) => (x ? { ...x, paused: true, activeMs: x.activeMs + (Date.now() - x.startedMs) } : x));
    });

  const resume = () =>
    act(async () => {
      const l = live.current;
      if (!l || l.recorder.state !== 'paused') return;
      await call('recordings.resumeCapture', { captureId: l.captureId });
      if (l.recorder.state !== 'paused') return;
      l.stream.getTracks().forEach((t) => (t.enabled = true));
      l.recorder.resume();
      const t = Date.now();
      setNow(t);
      setRunning((x) => (x ? { ...x, paused: false, startedMs: t } : x));
    });

  const finish = (keep: boolean) =>
    act(async () => {
      const l = live.current;
      if (!l || l.finishing) return;
      l.finishing = true;
      await l.lifecycle.stop();
      l.lifecycle.dispose();
      release(l);
      live.current = null;
      setRunning(null);
      await l.chain.catch(() => undefined);
      if (keep) await call('recordings.stopCapture', { captureId: l.captureId });
      else await call('recordings.abortCapture', { captureId: l.captureId });
    });

  if (state.data === null)
    return (
      <section className="card" aria-label="Enregistrement de la réunion" data-unreadable="recordings">
        <p className="muted small">Votre compte ne peut pas lire l’enregistrement ni l’accord d’enregistrement de cette réunion.</p>
      </section>
    );
  if (!state.data) return state.error ? <ErrorBanner error={state.error} /> : <Spinner />;
  const s = state.data;
  const orphans = s.captures.filter((c) => (c.status === 'active' || c.status === 'paused') && c.id !== live.current?.captureId);
  const interrupted = s.captures.filter((c) => c.status === 'interrupted');
  const seconds = running ? Math.round((running.activeMs + (running.paused || running.stopped ? 0 : now - running.startedMs)) / 1000) : 0;
  const readOnly = ctx.project.project.status !== 'active';
  const canStart = (!!s.recordingConsent || !!integrated?.ready) && ctx.editable && !readOnly && !running && !busy;

  const Root = integrated ? 'div' : 'section';
  return (
    <Root
      className={integrated ? 'recordings-meeting-panel recordings-integrated' : 'card recordings-meeting-panel'}
      aria-label="Enregistrement de la réunion"
      {...(integrated ? {} : { 'data-recording-panel': meetingId })}
    >
      {!integrated && <h3>Enregistrement</h3>}
      <ErrorBanner error={error} />
      {readOnly && (
        <p className="small muted" data-readonly="project-closed">
          Projet clôturé : lecture seule.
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
              : 'L’accord se donne après la notice aux participants, dans la section « Enregistrements ».'}
          </>
        )}
      </p>
      {running ? (
        <div className={running.paused ? 'recordings-live recordings-live-paused' : 'recordings-live'} role="status" aria-live="polite" data-capture={running.stopped ? 'interrompue' : running.paused ? 'pause' : 'en-cours'}>
          <strong>{running.stopped ? 'Capture interrompue (micro fermé)' : running.paused ? '❚❚ Capture en pause (micro coupé)' : '● Enregistrement en cours'}</strong> — {clock(seconds)} — {Math.ceil(running.bytes / 1024)} Ko écrits
          <span className="small muted">
            {' '}
            (au plus {Math.round(running.maxBytes / 1024 / 1024)} Mo et {running.maxSeconds / 3600} h par capture)
          </span>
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
        <div className="recordings-actions">
          <Button variant="primary" disabled={!canStart || micTesting} title={micTesting ? MIC_TEST_BLOCKS_CAPTURE : undefined} onClick={start}>
            Démarrer l’enregistrement
          </Button>
          <span className="small muted">Le micro n’est ouvert qu’entre le démarrage et l’arrêt ; rien n’est envoyé hors du poste.</span>
        </div>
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
            <RecordingCard key={r.id} rec={r} onChanged={() => state.reload()} />
          ))}
        </ul>
      )}
    </Root>
  );
}
