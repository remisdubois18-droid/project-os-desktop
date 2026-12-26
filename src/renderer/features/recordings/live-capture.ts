/**
 * Capture du micro en cours, tenue **hors des écrans** (G-reunions-1) : quitter la réunion ne coupe plus le micro. Une seule capture
 * à la fois, dans ce fichier ; le panneau de la réunion et le bandeau posé en tête de tout écran (`RecordingBanner`) la montrent et
 * la commandent tous les deux.
 *
 * Règle tenue ici : **pas de capture sans témoin à l'écran**. Le panneau et le bandeau s'inscrivent (`witness`) ; quand plus aucun
 * n'est affiché (Espace de travail fermé, écran tombé en erreur), les dernières secondes sont envoyées, la capture est mise en
 * pause (le passage manqué entre ainsi dans « Propos non recueillis ») et le micro est rendu. La fermeture de la fenêtre et le changement d'Espace
 * de travail demandent d'abord : `capture-exits.ts`.
 *
 * `createLiveCapture` ne connaît ni React ni le navigateur (`LiveCaptureDeps`) : essayé avec un faux enregistreur.
 */
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { CaptureAudioSource, CaptureMimeType, CaptureSummary } from '../../../core/contracts/api/recordings';
import { call, toApiError, type ApiError } from '../../api/client';
import { captureLifecycle, openCaptureStream, reportDevicePanne, stillCollecting, webAudioMixer, type CaptureStreamEvents, type OpenedCapture } from './capture-lifecycle';

const CHUNK_MAX = 1024 * 1024;
/** Attente au plus des dernières données de l'enregistreur avant une pause. */
const FLUSH_MS = 2000;
/** Cause d'une capture en train de finir côté espace : relue au plus ce nombre de fois, à cet intervalle. */
const ENDING_READS = 10;
const ENDING_WAIT_MS = 100;

export interface CaptureMeeting {
  meetingId: string;
  projectId: string;
  title: string;
}

export interface RunningCapture {
  captureId: string;
  meeting: CaptureMeeting;
  source: CaptureAudioSource;
  paused: boolean;
  /** Micro coupé sans geste (périphérique débranché) : la partie enregistrée reste à garder ou à abandonner. */
  stopped: boolean;
  /** Son du poste coupé pendant une capture mêlée : le micro continue (rd-0e). */
  systemLost: boolean;
  bytes: number;
  startedMs: number;
  activeMs: number;
  maxBytes: number;
  maxSeconds: number;
  /** Fin demandée, en attente de la réponse de l'espace. */
  ending?: 'keep' | 'drop';
}

export interface LiveCaptureView {
  running: RunningCapture | null;
  /** Arrêt ou refus survenu sans geste de la personne, avec sa réunion. */
  incident: { meeting: CaptureMeeting; error: ApiError } | null;
  /** Dernière capture finie ici : jamais montrée « restée ouverte » d'après un état lu avant sa fin. */
  endedId: string | null;
  /** Change quand l'état de l'espace est à relire après une fin ou une panne. */
  changes: number;
  /** Réunions dont le panneau d'enregistrement est affiché. */
  panels: readonly string[];
}

export interface LiveCaptureDeps {
  call: typeof call;
  recorderType(): { recorder: string; mime: CaptureMimeType } | null;
  open(source: CaptureAudioSource, events: CaptureStreamEvents): Promise<OpenedCapture<MediaStream>>;
  createRecorder(stream: MediaStream, mimeType: string): MediaRecorder;
  now(): number;
}

interface Live {
  captureId: string;
  meeting: CaptureMeeting;
  recorder: MediaRecorder;
  media: OpenedCapture<MediaStream>;
  seq: number;
  chain: Promise<void>;
  lifecycle: ReturnType<typeof captureLifecycle>;
  /** Fin demandée : garder ou abandonner (la personne), ou `leave` (plus aucun témoin à l'écran). */
  finishing: 'keep' | 'drop' | 'leave' | null;
  end: Promise<void> | null;
  /** Micro coupé par une pause que l'espace n'a pas pu noter : redemandée avant la reprise. */
  pauseUnsaid: boolean;
}

/** Durée déjà enregistrée, en secondes, pauses exclues. */
export const capturedSeconds = (r: RunningCapture, now: number): number => Math.round((r.activeMs + (r.paused || r.stopped ? 0 : Math.max(0, now - r.startedMs))) / 1000);

export const captureClock = (s: number): string => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export const otherCaptureText = (title: string): string => `Un enregistrement est déjà ouvert pour la réunion « ${title} ». Arrêtez-le avant d’en démarrer un autre.`;

export function createLiveCapture(deps: LiveCaptureDeps) {
  let view: LiveCaptureView = { running: null, incident: null, endedId: null, changes: 0, panels: [] };
  let live: Live | null = null;
  /** Capture coupée par un refus de l'espace, dont la cause exacte n'est peut-être pas encore connue. */
  let cut: { captureId: string; meeting: CaptureMeeting } | null = null;
  let opening = false;
  let witnesses = 0;
  const listeners = new Set<() => void>();

  const set = (next: Partial<LiveCaptureView>) => {
    view = { ...view, ...next };
    for (const l of [...listeners]) l();
  };
  const patch = (next: (r: RunningCapture) => Partial<RunningCapture>) => {
    if (view.running) set({ running: { ...view.running, ...next(view.running) } });
  };
  const changed = () => set({ changes: view.changes + 1 });
  const incident = (meeting: CaptureMeeting, e: unknown) => set({ incident: { meeting, error: toApiError(e) } });
  /** Temps actif arrêté maintenant. */
  const frozen = (r: RunningCapture) => ({ activeMs: r.activeMs + (r.paused || r.stopped ? 0 : deps.now() - r.startedMs) });

  /** Rend le micro et oublie la capture, sans attendre l'enregistreur. */
  const drop = (l: Live) => {
    l.lifecycle.dispose();
    l.recorder.ondataavailable = null;
    if (l.recorder.state !== 'inactive') l.recorder.stop();
    l.media.release();
    if (live !== l) return;
    live = null;
    set({ running: null });
  };

  /** Cause exacte d'une capture que l'espace a terminée, dès que son état final est lu. */
  const settleCut = (captures: readonly Pick<CaptureSummary, 'id' | 'status' | 'note'>[]): void => {
    const ended = captures.find((x) => x.id === cut?.captureId);
    if (!cut || !ended || ended.status === 'active' || ended.status === 'paused' || ended.status === 'interrupted') return;
    // Cause affichée ailleurs entre-temps, ou refermée par la personne : elle n'est pas rouverte.
    if (ended.note && view.incident?.meeting.meetingId === cut.meeting.meetingId) incident(cut.meeting, new Error(`Capture arrêtée : ${ended.note}.`));
    cut = null;
  };

  /**
   * Geste refusé parce que l'espace vient de terminer la capture (accord retiré pendant que la pause se notait) : la cause exacte
   * est dite, pas « Cette capture n'est pas en cours », qui la cacherait.
   */
  const exactCause = async (l: Live, refusal: unknown): Promise<unknown> => {
    let c: CaptureSummary | undefined;
    // « interrupted » : fin en cours côté espace, la cause s'écrit dans l'instant qui suit.
    for (let read = 0; read < ENDING_READS; read++) {
      if (read > 0) await new Promise((r) => setTimeout(r, ENDING_WAIT_MS));
      const captures = await deps.call('recordings.captures', { meetingId: l.meeting.meetingId }).catch(() => null);
      c = captures?.find((x) => x.id === l.captureId);
      if (c?.status !== 'interrupted') break;
    }
    return c?.note && !stillCollecting(c.status) && c.status !== 'interrupted' ? new Error(`Capture arrêtée : ${c.note}.`) : refusal;
  };
  const orEnded = <T>(l: Live, gesture: Promise<T>): Promise<T> =>
    gesture.catch(async (e: unknown) => {
      throw await exactCause(l, e);
    });

  const send = (l: Live, blob: Blob) => {
    l.chain = l.chain.then(async () => {
      const bytes = new Uint8Array(await blob.arrayBuffer());
      for (let i = 0; i < bytes.length; i += CHUNK_MAX) {
        const r = await deps.call('recordings.appendCapture', { captureId: l.captureId, seq: l.seq, chunk: bytes.slice(i, i + CHUNK_MAX) });
        l.seq++;
        if (live === l) patch(() => ({ bytes: r.bytes }));
      }
    });
    l.chain.catch(async (e: unknown) => {
      // Dernier morceau refusé pendant la fin : le reste est gardé, la fin rend le micro et dit l'issue.
      if (l.finishing) {
        if (l.finishing === 'keep') incident(l.meeting, new Error('La toute fin de l’enregistrement n’a pas pu être écrite : quelques secondes peuvent manquer.'));
        return;
      }
      if (live !== l) return;
      // Refus (accord retiré, durée atteinte, projet clôturé…) : le micro est rendu, la cause affichée (note de la capture si l'espace l'a
      // terminée, LM3-2).
      drop(l);
      const captures = await deps.call('recordings.captures', { meetingId: l.meeting.meetingId }).catch(() => null);
      const c = captures?.find((x) => x.id === l.captureId);
      // Le recueil s'arrête (micro rendu) alors que la capture reste ouverte côté espace : panne dite à la salle, même
      // pendant une pause (suite de r1-panne, passage 2).
      if (stillCollecting(c?.status)) await deps.call('recordings.pauseCapture', { captureId: l.captureId, cause: 'device' }).catch(() => undefined);
      // L'espace termine peut-être encore cette capture : la cause exacte arrive alors avec le prochain état (`sync`).
      cut = { captureId: l.captureId, meeting: l.meeting };
      incident(l.meeting, c && c.status !== 'active' && c.status !== 'paused' && c.note ? new Error(`Capture arrêtée : ${c.note}.`) : e);
      // Fin arrivée pendant ces lectures : l'état annoncé alors n'a servi à personne, il est relu.
      if (!stillCollecting(c?.status) && !c?.note) await deps.call('recordings.captures', { meetingId: l.meeting.meetingId }).then(settleCut, () => undefined);
      changed();
    });
  };

  const begin = (captureId: string, meeting: CaptureMeeting, media: OpenedCapture<MediaStream>, mimeType: string): Live => {
    const recorder = deps.createRecorder(media.stream, mimeType);
    const l: Live = {
      captureId,
      meeting,
      recorder,
      media,
      seq: 0,
      chain: Promise.resolve(),
      finishing: null,
      end: null,
      pauseUnsaid: false,
      lifecycle: captureLifecycle(
        recorder,
        () => {
          media.release();
          if (live !== l) return;
          patch((r) => ({ ...frozen(r), stopped: true }));
          if (l.finishing) return;
          incident(meeting, new Error('La capture audio s’est interrompue. Conservez la partie enregistrée ou abandonnez-la.'));
          // Arrêter le compteur côté espace après les derniers morceaux ; aucune nouvelle capture n'est lancée. Arrêt du périphérique :
          // l'intervalle non recueilli est marqué « panne » (RD-4f), même si un envoi a échoué avant ou si la capture était en
          // pause (suites de r1-panne, passages 1 et 2).
          void reportDevicePanne(l.chain, () => deps.call('recordings.pauseCapture', { captureId, cause: 'device' })).finally(changed);
        },
        (e) => incident(meeting, e),
      ),
    };
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) send(l, e.data);
    };
    return l;
  };

  /** Plus aucun témoin à l'écran : dernières secondes envoyées, capture en pause, micro rendu. */
  const leave = (l: Live): Promise<void> => {
    if (l.finishing) return l.end ?? Promise.resolve();
    l.finishing = 'leave';
    const alreadyPaused = view.running?.paused === true || view.running?.stopped === true;
    l.end = (async () => {
      await l.lifecycle.stop();
      drop(l);
      await l.chain.catch(() => undefined);
      // Refusé : l'Espace de travail est fermé, il a déjà interrompu la capture lui-même.
      if (!alreadyPaused) await deps.call('recordings.pauseCapture', { captureId: l.captureId }).catch(() => undefined);
      changed();
    })();
    return l.end;
  };
  const unwatched = () => {
    if (live && witnesses === 0) void leave(live);
  };

  return {
    view: () => view,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Un enregistrement est ouvert ici (en cours, en pause, ou micro coupé en attente d'un choix). */
    isOpen: () => live !== null,

    /** Témoin affiché ; rend son retrait. Le contrôle attend la fin du rendu : un bandeau remonté aussitôt ne coupe rien. */
    witness(): () => void {
      witnesses++;
      return () => {
        witnesses--;
        setTimeout(unwatched, 0);
      };
    },
    /** Panneau de la réunion affiché : témoin lui aussi, et « Revenir à la réunion » n'a alors plus d'objet. */
    panel(meetingId: string): () => void {
      const leaveWitness = this.witness();
      set({ panels: [...view.panels, meetingId] });
      return () => {
        const i = view.panels.indexOf(meetingId);
        set({ panels: view.panels.filter((_, j) => j !== i) });
        leaveWitness();
      };
    },
    /** Refus d'un geste fait hors du panneau, à dire là où l'enregistrement se voit. */
    report: (meeting: CaptureMeeting, e: unknown): void => incident(meeting, e),
    clearIncident(): void {
      if (view.incident) set({ incident: null });
    },

    /** Démarre une capture ; `ensureConsent` donne l'accord au premier geste, avant toute écriture. */
    async start(p: CaptureMeeting & { source: CaptureAudioSource; ensureConsent?: (() => Promise<void>) | undefined }): Promise<void> {
      const meeting: CaptureMeeting = { meetingId: p.meetingId, projectId: p.projectId, title: p.title };
      if (view.running) throw new Error(otherCaptureText(view.running.meeting.title));
      if (opening) return;
      const type = deps.recorderType();
      if (!type) throw new Error('Ce poste ne sait pas enregistrer l’audio (WebM ou Ogg Opus).');
      opening = true;
      set({ incident: null });
      try {
        await p.ensureConsent?.();
        const started = await deps.call('recordings.startCapture', { meetingId: p.meetingId, mimeType: type.mime, audioSource: p.source });
        let media: OpenedCapture<MediaStream> | null = null;
        try {
          // Le son du poste n'est accordé qu'après le démarrage côté espace (capture armée avec le son du poste).
          media = await deps.open(p.source, {
            onMicrophoneEnded: () => {
              // Micro coupé pendant une capture mêlée : l'enregistreur est arrêté, ce qui suit le chemin de la panne.
              if (live?.captureId === started.id && live.recorder.state !== 'inactive') live.recorder.stop();
            },
            onSystemEnded: () => {
              if (live?.captureId === started.id) patch(() => ({ systemLost: true }));
            },
          });
          live = begin(started.id, meeting, media, type.recorder);
          live.recorder.start(1000);
        } catch (e) {
          live?.lifecycle.dispose();
          live = null;
          media?.release();
          await deps.call('recordings.abortCapture', { captureId: started.id });
          throw e;
        }
        set({
          running: {
            captureId: started.id,
            meeting,
            source: p.source,
            paused: false,
            stopped: false,
            systemLost: false,
            bytes: 0,
            startedMs: deps.now(),
            activeMs: 0,
            maxBytes: started.limits.maxBytes,
            maxSeconds: started.limits.maxSeconds,
          },
        });
      } finally {
        opening = false;
      }
      // Écran parti pendant que le système demandait l'accès au micro.
      unwatched();
    },

    async pause(): Promise<void> {
      const l = live;
      if (!l || l.finishing || l.recorder.state !== 'recording') return;
      set({ incident: null });
      // Dernières données de l'enregistreur livrées et envoyées avant la pause (M3-M-6) : rien n'arrive après.
      const flushed = new Promise<void>((resolve) => {
        l.recorder.addEventListener('dataavailable', () => resolve(), { once: true });
        setTimeout(resolve, FLUSH_MS);
      });
      l.recorder.requestData();
      await flushed;
      if (l.recorder.state !== 'recording') return;
      l.recorder.pause();
      l.media.setEnabled(false);
      const at = deps.now();
      // Le micro est coupé : l'écran le dit même si l'espace refuse ensuite de noter la pause.
      if (live === l) patch((r) => ({ activeMs: r.activeMs + Math.max(0, at - r.startedMs), paused: true }));
      l.pauseUnsaid = true;
      await orEnded(l, l.chain);
      await orEnded(l, deps.call('recordings.pauseCapture', { captureId: l.captureId }));
      l.pauseUnsaid = false;
    },

    async resume(): Promise<void> {
      const l = live;
      if (!l || l.finishing || l.recorder.state !== 'paused') return;
      set({ incident: null });
      if (l.pauseUnsaid) {
        await orEnded(l, deps.call('recordings.pauseCapture', { captureId: l.captureId }));
        l.pauseUnsaid = false;
      }
      await orEnded(l, deps.call('recordings.resumeCapture', { captureId: l.captureId }));
      if (l.recorder.state !== 'paused') return;
      l.media.setEnabled(true);
      l.recorder.resume();
      if (live === l) patch(() => ({ paused: false, startedMs: deps.now() }));
    },

    /** Arrêt demandé : garder ou abandonner. Rend la fin déjà en cours, s'il y en a une. */
    finish(keep: boolean): Promise<void> {
      const l = live;
      if (!l) return Promise.resolve();
      if (l.finishing) return l.end ?? Promise.resolve();
      const ending = keep ? 'keep' : 'drop';
      l.finishing = ending;
      // Affiché jusqu'à la réponse de l'espace : ranger un long enregistrement dure, et il n'est gardé qu'ensuite.
      set({ incident: null });
      patch(() => ({ ending }));
      l.end = (async () => {
        try {
          await l.lifecycle.stop();
          l.lifecycle.dispose();
          l.media.release();
          await l.chain.catch(() => undefined);
          await deps.call(keep ? 'recordings.stopCapture' : 'recordings.abortCapture', { captureId: l.captureId }).catch(async (e: unknown) => {
            // Refusé (projet clôturé entre-temps…) : le micro est rendu, la capture n'est pas laissée « en cours ».
            await deps.call('recordings.pauseCapture', { captureId: l.captureId }).catch(() => undefined);
            throw await exactCause(l, e);
          });
          set({ endedId: l.captureId });
        } finally {
          live = null;
          set({ running: null });
          changed();
        }
      })();
      return l.end;
    },

    /**
     * État relu de l'espace : capture terminée par lui (retrait ou refus d'accord…), même en pause : micro rendu, panneau
     * remis à zéro, cause affichée (LM3-2). « interrupted » : fin en cours côté espace (écrivain déjà retiré), l'état final suit.
     */
    sync(captures: readonly Pick<CaptureSummary, 'id' | 'status' | 'note'>[]): void {
      settleCut(captures);
      const l = live;
      const c = captures.find((x) => x.id === l?.captureId);
      if (!l || l.finishing || !c || c.status === 'active' || c.status === 'paused' || c.status === 'interrupted') return;
      drop(l);
      incident(l.meeting, new Error(`Capture arrêtée : ${c.note ?? 'la capture n’est plus en cours'}.`));
    },

    /** Page rechargée : rien n'attend plus. Le micro est rendu et la pause demandée tout de suite. */
    abandonPage(): void {
      const l = live;
      if (!l || l.finishing) return;
      l.finishing = 'leave';
      drop(l);
      void deps.call('recordings.pauseCapture', { captureId: l.captureId }).catch(() => undefined);
    },
  };
}

export type LiveCapture = ReturnType<typeof createLiveCapture>;

/** Type d'enregistrement pris en charge par le navigateur (Chromium : WebM/Opus). */
function recorderType(): { recorder: string; mime: CaptureMimeType } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) return { recorder: 'audio/webm;codecs=opus', mime: 'audio/webm' };
  if (MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')) return { recorder: 'audio/ogg;codecs=opus', mime: 'audio/ogg' };
  return null;
}

/** La capture de la fenêtre (une par interface). */
export const liveCapture: LiveCapture = createLiveCapture({
  call,
  recorderType,
  open: (source, events) =>
    openCaptureStream<MediaStream>(
      source,
      {
        getUserMedia: () => navigator.mediaDevices.getUserMedia({ audio: true, video: false }),
        getDisplayMedia: () => navigator.mediaDevices.getDisplayMedia({ video: true, audio: true }),
        mix: webAudioMixer,
      },
      events,
    ),
  createRecorder: (stream, mimeType) => new MediaRecorder(stream, { mimeType }),
  now: () => Date.now(),
});

export function useLiveCapture(capture: LiveCapture = liveCapture): LiveCaptureView {
  return useSyncExternalStore(capture.subscribe, capture.view, capture.view);
}

/** Durée enregistrée, tenue à jour à l'écran tant que le micro enregistre. */
export function useCapturedSeconds(running: RunningCapture | null): number {
  const [now, setNow] = useState(() => Date.now());
  const ticking = running !== null && !running.paused && !running.stopped;
  useEffect(() => {
    if (!ticking) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [ticking]);
  return running ? capturedSeconds(running, now) : 0;
}
