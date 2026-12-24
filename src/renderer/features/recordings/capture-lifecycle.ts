import { useSyncExternalStore } from 'react';
import { CAPTURE_AUDIO_SOURCES, type CaptureAudioSource, type CaptureStatus } from '../../../core/contracts/api/recordings';

/** Suivi installé avant start : stop peut survenir sans clic (périphérique perdu, erreur média). */
export function captureLifecycle(recorder: MediaRecorder, onStopped: () => void, onError: (error: Error) => void) {
  let ended = false;
  let resolveStopped!: () => void;
  const stopped = new Promise<void>((resolve) => { resolveStopped = resolve; });
  const complete = () => {
    if (ended) return;
    ended = true;
    resolveStopped();
    onStopped();
  };
  recorder.addEventListener('stop', complete);
  const failed = (event: Event) => {
    const error = 'error' in event && event.error instanceof Error ? event.error : new Error('Le périphérique audio a interrompu la capture.');
    onError(error);
    // MediaRecorder livre ensuite ses dernières données puis stop, conformément à son contrat.
  };
  recorder.addEventListener('error', failed);
  return {
    stopped,
    get ended() { return ended; },
    stop: () => {
      if (recorder.state !== 'inactive') recorder.stop();
      return stopped;
    },
    dispose: () => {
      ended = true;
      resolveStopped();
      recorder.removeEventListener('stop', complete);
      recorder.removeEventListener('error', failed);
    },
  };
}

/*
 * Source du son d'une capture (mandat D-288, tranche rd-0e ; RD-0e, RD-2b en partie). Choix de la session : le son du
 * poste est **mêlé** au micro en une seule piste (un seul fichier, transcription inchangée) ; la source est dite dans le
 * résumé de la capture et dans le journal.
 */

export const CAPTURE_SOURCE_LABELS: Record<CaptureAudioSource, string> = { microphone: 'Micro seul', 'microphone+system': 'Micro et son du poste' };

/** Piste vue par l'ouverture des flux (sous-ensemble de `MediaStreamTrack`, pour les essais sans navigateur). */
export interface CaptureTrack {
  readonly kind: string;
  enabled: boolean;
  stop(): void;
  addEventListener(type: 'ended', fn: () => void): void;
  removeEventListener(type: 'ended', fn: () => void): void;
}
export interface CaptureStream {
  getTracks(): CaptureTrack[];
  getAudioTracks(): CaptureTrack[];
  getVideoTracks(): CaptureTrack[];
}
export interface CaptureMediaDeps<S extends CaptureStream> {
  /** Micro seul, sans image. */
  getUserMedia(): Promise<S>;
  /** Demande d'écran avec son : le processus principal n'accorde que le son du poste et la seule fenêtre de Project OS. */
  getDisplayMedia(): Promise<CaptureStream>;
  /** Mélange des pistes audio en une seule piste ; refusé si le mélange ne démarre pas (sinon, du silence sans le dire). */
  mix(tracks: CaptureTrack[]): Promise<{ stream: S; close(): void }> | { stream: S; close(): void };
}
export interface CaptureStreamEvents {
  /** Micro coupé pendant une capture mêlée (le flux mêlé, lui, ne s'arrête pas de lui-même) : traité comme une panne. */
  onMicrophoneEnded(): void;
  /** Son du poste coupé : le micro continue ; avertissement seul. */
  onSystemEnded(): void;
}
export interface OpenedCapture<S extends CaptureStream> {
  /** Flux donné à l'enregistreur : le micro tel quel, ou le mélange (sans aucune image). */
  stream: S;
  /** Pause et reprise : les pistes sources sont coupées ou rendues. */
  setEnabled(on: boolean): void;
  /** Rend tout : pistes du micro, du poste et du mélange ; idempotent. */
  release(): void;
}

const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));
const stopAll = (s: CaptureStream) => s.getTracks().forEach((t) => t.stop());
const ADVICE = 'Choisissez « Micro seul » pour enregistrer quand même.';
/** Où le son du poste se capte (rd-0e) : jamais essayé sur Mac, donc non annoncé (G-reunions-13). */
export const SYSTEM_AUDIO_SUPPORT = 'Sous Windows seulement : non pris en charge pour l’instant sur Mac.';

/**
 * Ouvre les flux de la source choisie. Micro seul : le flux du micro tel quel (comportement d'avant). Micro et son du
 * poste : demande d'écran avec son ; toute image reçue est arrêtée aussitôt, jamais enregistrée ; le son du poste est
 * mêlé au micro. Tout refus rend ce qui a été ouvert et dit sa cause.
 */
export async function openCaptureStream<S extends CaptureStream>(source: CaptureAudioSource, deps: CaptureMediaDeps<S>, events: CaptureStreamEvents): Promise<OpenedCapture<S>> {
  let mic: S;
  try {
    mic = await deps.getUserMedia();
  } catch (e) {
    throw new Error(`Micro indisponible ou refusé : ${reason(e)}`);
  }
  if (source === 'microphone') {
    let released = false;
    return {
      stream: mic,
      setEnabled: (on) => mic.getTracks().forEach((t) => (t.enabled = on)),
      release: () => {
        if (released) return;
        released = true;
        stopAll(mic);
      },
    };
  }
  let display: CaptureStream;
  try {
    display = await deps.getDisplayMedia();
  } catch (e) {
    stopAll(mic);
    throw new Error(`Son du poste indisponible ou refusé : ${reason(e)}. ${ADVICE}`);
  }
  for (const v of display.getVideoTracks()) v.stop();
  const system = display.getAudioTracks();
  if (system.length === 0) {
    stopAll(mic);
    stopAll(display);
    throw new Error(`Son du poste non capté : ce poste ne le permet pas. ${SYSTEM_AUDIO_SUPPORT} ${ADVICE}`);
  }
  const micTracks = mic.getAudioTracks();
  let mixer: { stream: S; close(): void };
  try {
    mixer = await deps.mix([...micTracks, ...system]);
  } catch (e) {
    stopAll(mic);
    stopAll(display);
    throw new Error(`Le son du poste n’a pas pu être mêlé au micro : ${reason(e)}. ${ADVICE}`);
  }
  let released = false;
  const micEnded = () => {
    if (!released) events.onMicrophoneEnded();
  };
  const systemEnded = () => {
    if (!released) events.onSystemEnded();
  };
  micTracks.forEach((t) => t.addEventListener('ended', micEnded));
  system.forEach((t) => t.addEventListener('ended', systemEnded));
  return {
    stream: mixer.stream,
    setEnabled: (on) => [...micTracks, ...system].forEach((t) => (t.enabled = on)),
    release: () => {
      if (released) return;
      released = true;
      micTracks.forEach((t) => t.removeEventListener('ended', micEnded));
      system.forEach((t) => t.removeEventListener('ended', systemEnded));
      stopAll(mic);
      stopAll(display);
      stopAll(mixer.stream);
      mixer.close();
    },
  };
}

/** Mélange par Web Audio (navigateur) : chaque piste devient une source reliée à une seule sortie. */
export async function webAudioMixer(tracks: CaptureTrack[]): Promise<{ stream: MediaStream; close(): void }> {
  const ctx = new AudioContext();
  const out = ctx.createMediaStreamDestination();
  const nodes = tracks.map((t) => {
    const node = ctx.createMediaStreamSource(new MediaStream([t as unknown as MediaStreamTrack]));
    node.connect(out);
    return node;
  });
  const close = () => {
    nodes.forEach((n) => n.disconnect());
    out.stream.getTracks().forEach((t) => t.stop());
    void ctx.close().catch(() => undefined);
  };
  await ctx.resume().catch(() => undefined);
  if (ctx.state !== 'running') {
    close();
    throw new Error('le mélange du son ne démarre pas');
  }
  return { stream: out.stream, close };
}

/**
 * Panne du périphérique signalée à l'espace après les derniers morceaux, **même si un envoi a échoué avant** (suite de
 * r1-panne, passage 2) ; un refus du signal lui-même est sans suite (la capture est déjà terminée côté espace).
 */
export function reportDevicePanne(chain: Promise<void>, pause: () => Promise<unknown>): Promise<void> {
  return chain
    .catch(() => undefined)
    .then(() => pause())
    .then(
      () => undefined,
      () => undefined,
    );
}

/** Capture encore ouverte côté espace (en cours ou en pause) : un arrêt du recueil y est une panne. */
export function stillCollecting(status: CaptureStatus | undefined): boolean {
  return status === 'active' || status === 'paused';
}

export interface CaptureSourceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
const SOURCE_KEY = 'project-os.recordings.capture-source.';

/** Source choisie avant la séance, par réunion, gardée sur ce poste (« Micro seul » par défaut). */
export function createCaptureSourceStore(storage: CaptureSourceStorage | null) {
  const mem = new Map<string, CaptureAudioSource>();
  const listeners = new Set<() => void>();
  const read = (meetingId: string): CaptureAudioSource => {
    const known = mem.get(meetingId);
    if (known) return known;
    let raw: string | null = null;
    try {
      raw = storage?.getItem(SOURCE_KEY + meetingId) ?? null;
    } catch {
      raw = null;
    }
    const value = (CAPTURE_AUDIO_SOURCES as readonly string[]).includes(raw ?? '') ? (raw as CaptureAudioSource) : 'microphone';
    mem.set(meetingId, value);
    return value;
  };
  return {
    get: read,
    set(meetingId: string, source: CaptureAudioSource): void {
      mem.set(meetingId, source);
      try {
        storage?.setItem(SOURCE_KEY + meetingId, source);
      } catch {
        // Stockage du poste indisponible : le choix vaut pour cette fenêtre.
      }
      listeners.forEach((fn) => fn());
    },
    subscribe(fn: () => void): () => void {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
export type CaptureSourceStore = ReturnType<typeof createCaptureSourceStore>;

const windowStorage = (): CaptureSourceStorage | null => {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
};
export const captureSourceStore: CaptureSourceStore = createCaptureSourceStore(windowStorage());

/** Source choisie pour une réunion (même valeur dans « Avant la séance » et dans le panneau d'enregistrement). */
export function useCaptureSource(meetingId: string, store: CaptureSourceStore = captureSourceStore): CaptureAudioSource {
  const get = () => store.get(meetingId);
  return useSyncExternalStore(store.subscribe, get, get);
}
