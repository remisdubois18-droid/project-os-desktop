/**
 * Avancement affiché d'une transcription du poste (C2) : fonctions pures, essayées sans écran.
 */
import { partialUntilLabel, type TranscriptSummary, type TranscriptionProgress } from '../../../core/contracts/api/recordings';
import { formatDuration } from '../../../core/recordings/transcription-plan';
import { PHASE_LABELS } from './transcription-text';

/** « il reste environ … » n'est montré qu'après 5 % et 30 s de travail (avant, l'estimation serait trompeuse). */
export const REMAINING_MIN_PERCENT = 5;
export const REMAINING_MIN_SECONDS = 30;

/** Temps écoulé écrit : « 45 s », « 3 min 05 s », « 1 h 02 min ». */
export function formatElapsed(seconds: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ${String(s % 60).padStart(2, '0')} s`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

export interface ProgressView {
  /** Entier de 0 à 100. */
  percent: number;
  phase: TranscriptionProgress['phase'];
  phaseLabel: string;
  elapsed: string;
  remaining: string | null;
}

export function progressView(p: TranscriptionProgress): ProgressView {
  const percent = Math.min(100, Math.max(0, Math.round(Number.isFinite(p.percent) ? p.percent : 0)));
  let remaining: string | null = null;
  if (p.phase === 'transcribing' && percent >= REMAINING_MIN_PERCENT && p.elapsedSeconds >= REMAINING_MIN_SECONDS && percent < 100) {
    const left = (p.elapsedSeconds * (100 - percent)) / percent;
    remaining = left < 60 ? 'Il reste moins d’une minute.' : `Il reste environ ${formatDuration(left)}.`;
  }
  return { percent, phase: p.phase, phaseLabel: PHASE_LABELS[p.phase], elapsed: `Temps écoulé : ${formatElapsed(p.elapsedSeconds)}`, remaining };
}

/**
 * Mandat D-288, rd-4g (RD-4g) : signalement d'une transcription partielle (moteur annulé ou arrêté), `null` pour une
 * transcription complète. `badge` : « Partielle (jusqu’à 12 min) » ; `sentence` : ce qu'elle contient et comment obtenir le
 * texte complet, ou par quelle version elle est remplacée.
 */
export function partialView(t: Pick<TranscriptSummary, 'partialUntilMs' | 'replacedBy' | 'replacedByPartial'>): { badge: string; sentence: string } | null {
  if (t.partialUntilMs === null || t.partialUntilMs === undefined) return null;
  const until = partialUntilLabel(t.partialUntilMs);
  return {
    badge: `Partielle (${until})`,
    sentence: t.replacedBy
      ? t.replacedByPartial
        ? `Transcription partielle, remplacée par la transcription partielle n° ${t.replacedBy}, qui va au moins aussi loin.`
        : `Transcription partielle, remplacée par la transcription complète n° ${t.replacedBy}.`
      : `Transcription interrompue : seuls les passages reçus avant l’arrêt sont là (${until}). Relancez la transcription pour obtenir le texte complet ; elle remplacera celle-ci.`,
  };
}

/**
 * Mandat D-288, rd-4g (relance 1) : phrase de l'étape « Transcrire » après une annulation ou un échec, quand une partielle a été
 * gardée par ce lancement (version au-delà de `versionBefore`, non remplacée) ; `null` sinon.
 */
export function keptPartialSentence(transcripts: readonly (Pick<TranscriptSummary, 'version' | 'partialUntilMs' | 'replacedBy'> & { deletedAt?: string | null })[], versionBefore: number): string | null {
  const isPartial = (x: Pick<TranscriptSummary, 'partialUntilMs'>) => x.partialUntilMs !== null && x.partialUntilMs !== undefined;
  const t = [...transcripts].reverse().find((x) => x.version > versionBefore && isPartial(x) && !x.replacedBy);
  if (t) return `Les passages reçus avant l’arrêt sont gardés comme transcription partielle n° ${t.version} (${partialUntilLabel(t.partialUntilMs!)}). Relancez la transcription pour obtenir le texte complet.`;
  // Relance 2 : rien de nouveau gardé (aucun passage, ou une partielle plus ancienne va plus loin) ; la dernière version
  // gardée est une partielle : elle est nommée, jamais « rien n'a été conservé » au-dessus d'elle.
  const last = [...transcripts].filter((x) => !x.deletedAt).reduce<(typeof transcripts)[number] | null>((a, b) => (!a || b.version > a.version ? b : a), null);
  if (!last || !isPartial(last) || last.replacedBy) return null;
  return `Rien de nouveau n’est gardé ; la transcription partielle n° ${last.version} (${partialUntilLabel(last.partialUntilMs!)}) reste la dernière. Relancez la transcription pour obtenir le texte complet.`;
}
