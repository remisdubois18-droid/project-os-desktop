/**
 * Panneau « Enregistrement » dans l'écran de la réunion (mission 3, points 1 et 2 ; pré-câblage P3-3, D3-6) : état de
 * l'accord d'enregistrement ; capture du micro armée par le module (le micro n'est accordé qu'entre le démarrage et
 * l'arrêt ou la pause) ; indicateur visible pendant la capture ; pause, reprise, arrêt, abandon ; morceaux d'une seconde
 * envoyés dans l'ordre et écrits en flux ; capture interrompue à reprendre ou supprimer ; enregistrements de la réunion
 * (transcription et extraction avec leurs accords, comme dans la section « Enregistrements »).
 *
 * Son du poste (mandat D-288, tranche rd-0e ; RD-0e) : la source est choisie avant le démarrage (« Micro seul » ou « Micro
 * et son du poste », même choix que dans « Avant la séance ») ; le son du poste est mêlé au micro en une piste. Panne
 * (suites de r1-panne) : signalée même pendant une pause ou après un envoi refusé.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { CAPTURE_AUDIO_SOURCES, type CaptureAudioSource, type CaptureMimeType, type CaptureSummary } from '../../../core/contracts/api/recordings';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, Spinner, formatDateTime } from '../../components/ui';
import type { MeetingPanelContext } from '../types';
import { RecordingCard } from './RecordingsPage';
import { CAPTURE_SOURCE_LABELS, captureLifecycle, captureSourceStore, openCaptureStream, reportDevicePanne, stillCollecting, useCaptureSource, webAudioMixer, type OpenedCapture } from './capture-lifecycle';
import { MIC_TEST_BLOCKS_CAPTURE, useMicrophoneTestActive } from './MicrophoneTest';
import { Sign } from '../../components/icons';
import { projectWritable } from '../../../core/domain/project-writable';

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
  media: OpenedCapture<MediaStream>;
  seq: number;
  chain: Promise<void>;
  lifecycle: ReturnType<typeof captureLifecycle>;
  /** Fin demandée par la personne : garder, ou abandonner. */
  finishing: 'keep' | 'drop' | null;
}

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
        « Micro et son du poste » : pour une visio tenue dans l’outil d’un autre, les voix entendues dans votre casque sont mêlées à votre micro. Windows (macOS à vérifier) ; un casque évite l’écho. Aucune image n’est enregistrée.
      </span>
    </fieldset>
  );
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
  const state = useQuery(() => call('recordings.meeting', { meetingId }), [meetingId], (n) => n.some((x) => x.entityKind.startsWith('recording')));
  const live = useRef<Live | null>(null);
  /** Dernière capture finie ici : jamais montrée « restée ouverte » d'après un état lu avant sa fin. */
  const ended = useRef<string | null>(null);
  const [running, setRunning] = useState<{ paused: boolean; stopped: boolean; bytes: number; startedMs: number; activeMs: number; maxBytes: number; maxSeconds: number; source: CaptureAudioSource; ending?: 'keep' | 'drop' } | null>(null);
  // Son du poste coupé pendant une capture mêlée : le micro continue (rd-0e).
  const [systemLost, setSystemLost] = useState(false);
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
    l.media.release();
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

  const release = (l: Live) => l.media.release();

  // Capture vivante terminée par l'espace (retrait ou refus d'accord, durée atteinte…) : micro libéré, panneau remis à
  // zéro, cause affichée (LM3-2), même si la capture était en pause.
  useEffect(() => {
    const l = live.current;
    const c = state.data?.captures.find((x) => x.id === l?.captureId);
    // « interrupted » pour la capture vivante : fin en cours côté espace (écrivain déjà retiré) ; l'état final suit.
    // Fin demandée ici (`finishing`) : `finish` en dit l'issue.
    if (!l || l.finishing || !c || c.status === 'active' || c.status === 'paused' || c.status === 'interrupted') return;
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
      // Dernier morceau refusé pendant la fin : le reste est gardé, `finish` rend le micro et dit l'issue.
      if (l.finishing) {
        if (l.finishing === 'keep') setError(toApiError(new Error('La toute fin de l’enregistrement n’a pas pu être écrite : quelques secondes peuvent manquer.')));
        return;
      }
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
      // Le recueil s'arrête (micro rendu) alors que la capture reste ouverte côté espace : panne dite à la salle, même
      // pendant une pause (suite de r1-panne, passage 2).
      if (stillCollecting(c?.status)) await call('recordings.pauseCapture', { captureId: l.captureId, cause: 'device' }).catch(() => undefined);
      setError(c && c.status !== 'active' && c.status !== 'paused' && c.note ? toApiError(new Error(`Capture arrêtée : ${c.note}.`)) : toApiError(e));
      state.reload();
    });
  };

  const start = () =>
    act(async () => {
      const type = recorderType();
      if (!type) throw new Error('Ce poste ne sait pas enregistrer l’audio (WebM ou Ogg Opus).');
      await integrated?.ensureConsent();
      const source = captureSourceStore.get(meetingId);
      const started = await call('recordings.startCapture', { meetingId, mimeType: type.mime, audioSource: source });
      setSystemLost(false);
      let media: OpenedCapture<MediaStream>;
      try {
        // Le son du poste n'est accordé qu'après le démarrage côté espace (capture armée avec le son du poste).
        media = await openCaptureStream<MediaStream>(
          source,
          {
            getUserMedia: () => navigator.mediaDevices.getUserMedia({ audio: true, video: false }),
            getDisplayMedia: () => navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }),
            mix: webAudioMixer,
          },
          {
            onMicrophoneEnded: () => {
              // Micro coupé pendant une capture mêlée : l'enregistreur est arrêté, ce qui suit le chemin de la panne.
              const l = live.current;
              if (l?.captureId === started.id && l.recorder.state !== 'inactive') l.recorder.stop();
            },
            onSystemEnded: () => {
              if (live.current?.captureId === started.id) setSystemLost(true);
            },
          },
        );
      } catch (e) {
        await call('recordings.abortCapture', { captureId: started.id });
        throw e;
      }
      const stream = media.stream;
      try {
        const recorder = new MediaRecorder(stream, { mimeType: type.recorder });
        const l: Live = { captureId: started.id, recorder, media, seq: 0, chain: Promise.resolve(), finishing: null,
          lifecycle: captureLifecycle(recorder, () => {
            release(l);
            if (live.current !== l) return;
            setRunning((x) => x ? { ...x, stopped: true, activeMs: x.activeMs + (x.paused ? 0 : Date.now() - x.startedMs) } : x);
            if (!l.finishing) {
              setError(toApiError(new Error('La capture audio s’est interrompue. Conservez la partie enregistrée ou abandonnez-la.')));
              // Arrêter le compteur côté espace après les derniers morceaux ; aucune nouvelle capture n'est lancée.
              // Arrêt du périphérique : l'intervalle non recueilli est marqué « panne » (RD-4f).
              // Même si un envoi a échoué avant, ou si la capture était en pause (suites de r1-panne, passages 1 et 2).
              void reportDevicePanne(l.chain, () => call('recordings.pauseCapture', { captureId: l.captureId, cause: 'device' })).finally(() => state.reload());
            }
          }, (e) => setError(toApiError(e))),
        };
        recorder.ondataavailable = (e) => { if (e.data.size > 0) send(l, e.data); };
        live.current = l;
        recorder.start(1000);
        const t = Date.now();
        setNow(t);
        setRunning({ paused: false, stopped: false, bytes: 0, startedMs: t, activeMs: 0, maxBytes: started.limits.maxBytes, maxSeconds: started.limits.maxSeconds, source });
      } catch (e) {
        live.current?.lifecycle.dispose();
        live.current = null;
        media.release();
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
      l.media.setEnabled(false);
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
      l.media.setEnabled(true);
      l.recorder.resume();
      const t = Date.now();
      setNow(t);
      setRunning((x) => (x ? { ...x, paused: false, startedMs: t } : x));
    });

  const finish = (keep: boolean) =>
    act(async () => {
      const l = live.current;
      if (!l || l.finishing) return;
      l.finishing = keep ? 'keep' : 'drop';
      // Affiché jusqu'à la réponse de l'espace : ranger un long enregistrement dure, et il n'est gardé qu'ensuite.
      setRunning((x) => (x ? { ...x, ending: keep ? 'keep' : 'drop' } : x));
      try {
        await l.lifecycle.stop();
        l.lifecycle.dispose();
        release(l);
        await l.chain.catch(() => undefined);
        if (keep) await call('recordings.stopCapture', { captureId: l.captureId });
        else await call('recordings.abortCapture', { captureId: l.captureId });
        ended.current = l.captureId;
      } finally {
        live.current = null;
        setRunning(null);
      }
    });

  if (!state.data) return state.error ? <ErrorBanner error={state.error} /> : <Spinner />;
  const s = state.data;
  const others = s.captures.filter((c) => c.id !== live.current?.captureId && c.id !== ended.current);
  const orphans = others.filter((c) => c.status === 'active' || c.status === 'paused');
  const interrupted = others.filter((c) => c.status === 'interrupted');
  const seconds = running ? Math.round((running.activeMs + (running.paused || running.stopped ? 0 : now - running.startedMs)) / 1000) : 0;
  const readOnly = !projectWritable(ctx.project.project, 'reunions');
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
      {running?.ending ? (
        <div className="recordings-live recordings-live-paused" role="status" aria-live="polite" data-capture="fin">
          <strong>{running.ending === 'keep' ? 'Micro coupé. Le son est en train d’être gardé…' : 'Micro coupé. L’enregistrement est en train d’être abandonné…'}</strong>
        </div>
      ) : running ? (
        <div className={running.paused ? 'recordings-live recordings-live-paused' : 'recordings-live'} role="status" aria-live="polite" data-capture={running.stopped ? 'interrompue' : running.paused ? 'pause' : 'en-cours'}>
          <strong>{running.stopped ? 'Capture interrompue (micro fermé)' : running.paused ? <><Sign kind="paused" /> Capture en pause (micro coupé)</> : <><Sign kind="recording" /> Enregistrement en cours</>}</strong>
          {running.source === 'microphone+system' && <span data-capture-with-system> (micro et son du poste)</span>} — {clock(seconds)} — {Math.ceil(running.bytes / 1024)} Ko écrits
          <span className="small muted">
            {' '}
            (au plus {Math.round(running.maxBytes / 1024 / 1024)} Mo et {running.maxSeconds / 3600} h par capture)
          </span>
          {systemLost && !running.stopped && (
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
            <RecordingCard key={r.id} rec={r} onChanged={() => state.reload()} />
          ))}
        </ul>
      )}
    </Root>
  );
}
