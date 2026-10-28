/**
 * Suivi en mémoire de la transcription du poste (C2, UC-31) : une seule à la fois pour tout le poste, liée au compte et
 * à l'enregistrement. Écrit par le chemin du moteur (module `providers`), lu et annulé par le module `recordings` :
 * les modules ne s'importent pas entre eux (`lint:boundaries`), d'où ce petit fichier partagé. Rien n'est enregistré
 * sur le disque ; un redémarrage de l'application efface le suivi (le moteur est alors arrêté lui aussi).
 */
import { PosError } from '../../core/contracts/errors';

export type TranscriptionPhase = 'preparing' | 'loading' | 'detecting' | 'transcribing' | 'cancelling';

export interface TranscriptionRunView {
  recordingId: string;
  phase: TranscriptionPhase;
  /** 0 à 100, jamais en arrière. */
  percent: number;
  elapsedSeconds: number;
  /** Durée du son en secondes, si elle est connue. */
  audioSeconds: number | null;
  cancelRequested: boolean;
}

export interface TranscriptionRun {
  /** Phase du moteur et avancement (`done` sur `of` échantillons de parole) ; les valeurs invalides sont ignorées. */
  update(phase: Exclude<TranscriptionPhase, 'cancelling' | 'preparing'>, done: number, of: number): void;
  /** Enregistre la fermeture qui arrête le moteur ; appelée une seule fois, aussitôt si l'annulation est déjà demandée. */
  onCancel(stop: () => void): void;
  cancelRequested(): boolean;
  /** Durée du son, connue une fois le fichier de travail mesuré. */
  setAudioSeconds(seconds: number): void;
  /** Vide le suivi (fin, échec ou annulation) ; sans effet répété. */
  finish(): void;
}

interface State {
  accountId: string;
  recordingId: string;
  audioSeconds: number | null;
  startedAt: number;
  phase: TranscriptionPhase;
  percent: number;
  cancelRequested: boolean;
  stop: (() => void) | null;
  stopped: boolean;
}

let active: State | null = null;

/** Parts de la barre : préparation 0, chargement 2, repérage 5, transcription de 5 à 100. */
const PHASE_FLOOR: Record<'loading' | 'detecting' | 'transcribing', number> = { loading: 2, detecting: 5, transcribing: 5 };

export function startTranscriptionRun(p: { accountId: string; recordingId: string; audioSeconds: number | null }): TranscriptionRun {
  if (active) throw new PosError('CONFLICT', 'Une transcription est déjà en cours sur ce poste : elle se termine avant la suivante.');
  const st: State = { ...p, startedAt: Date.now(), phase: 'preparing', percent: 0, cancelRequested: false, stop: null, stopped: false };
  active = st;
  const callStop = () => {
    if (st.stopped || !st.stop) return;
    st.stopped = true;
    st.stop();
  };
  return {
    update(phase, done, of) {
      if (active !== st || st.cancelRequested) return;
      st.phase = phase;
      let next = PHASE_FLOOR[phase];
      if (phase === 'transcribing' && Number.isFinite(done) && Number.isFinite(of) && of > 0) next = 5 + 95 * Math.min(1, Math.max(0, done / of));
      st.percent = Math.min(100, Math.max(st.percent, next));
    },
    onCancel(stop) {
      if (active !== st || st.stop) return;
      st.stop = stop;
      if (st.cancelRequested) callStop();
    },
    cancelRequested: () => st.cancelRequested,
    setAudioSeconds(seconds) {
      if (active === st && Number.isFinite(seconds) && seconds >= 0) st.audioSeconds = seconds;
    },
    finish() {
      if (active === st) active = null;
    },
  };
}

/** Suivi de ce compte pour cet enregistrement ; `null` si rien ne tourne ou si c'est celui d'un autre. */
export function readTranscriptionRun(accountId: string, recordingId: string): TranscriptionRunView | null {
  const st = active;
  if (!st || st.accountId !== accountId || st.recordingId !== recordingId) return null;
  return {
    recordingId: st.recordingId,
    phase: st.phase,
    percent: st.percent,
    elapsedSeconds: Math.max(0, Math.round((Date.now() - st.startedAt) / 1000)),
    audioSeconds: st.audioSeconds,
    cancelRequested: st.cancelRequested,
  };
}

/** Demande l'arrêt : `false` si rien ne tourne ; `FORBIDDEN` si la transcription en cours n'est pas celle de ce compte et de cet enregistrement. */
export function cancelTranscriptionRun(accountId: string, recordingId: string): boolean {
  const st = active;
  if (!st) return false;
  if (st.accountId !== accountId || st.recordingId !== recordingId) throw new PosError('FORBIDDEN', 'La transcription en cours n’est pas la vôtre : elle ne peut pas être annulée d’ici.');
  st.cancelRequested = true;
  st.phase = 'cancelling';
  if (st.stop && !st.stopped) {
    st.stopped = true;
    st.stop();
  }
  return true;
}

/** Enregistrement et compte de la transcription en cours (nettoyage à l'ouverture : ne rien effacer pendant qu'elle tourne). */
export function activeTranscriptionRun(): { accountId: string; recordingId: string } | null {
  return active ? { accountId: active.accountId, recordingId: active.recordingId } : null;
}
