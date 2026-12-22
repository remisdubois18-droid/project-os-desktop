/**
 * Mode de mesure de la transcription (C2, UC-31) : noyau pur. Facultatif, désactivé par défaut, **local** : par
 * transcription, des nombres et des mots d'une liste fermée seulement — jamais le texte, le son, un nom de fichier, un
 * titre, un chemin ni le message brut d'une erreur (il peut contenir un chemin avec le nom de l'utilisateur). Rien ne part
 * par le réseau ; le résumé se copie dans le presse-papiers. Cent lignes au plus (anneau).
 */
import type { MeasureOutcome, TranscriptionMeasure, TranscriptionMeasures } from '../contracts/api/recordings';
import { ASSISTANT_ERROR_KINDS } from '../providers/protocols';

export const MEASURE_MAX_ROWS = 100;

/** Genres d'erreur admis dans une ligne : ceux du moteur du poste (`localEngine.ts`), l'annulation, ceux d'un service en ligne. */
export const MEASURE_ERROR_KINDS: readonly string[] = [
  'engine_missing', 'model_missing', 'model_modified', 'model_unreadable', 'bad_wave', 'bad_job', 'too_long', 'inference_failed', 'timeout', 'busy', 'crashed', 'spawn_failed', 'failed', 'cancelled',
  ...ASSISTANT_ERROR_KINDS,
];

/** Genre d'erreur de la liste fermée ; tout autre texte devient « inconnu » (aucun message brut ne passe). */
export function sanitizeKind(kind: string | null | undefined): string | null {
  if (kind === null || kind === undefined) return null;
  return MEASURE_ERROR_KINDS.includes(kind) ? kind : 'inconnu';
}

const num = (n: number | null | undefined): number | null => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null);
const round = (n: number, digits: number): number => Math.round(n * 10 ** digits) / 10 ** digits;

export interface MeasureInput {
  /** Instant ISO (ramené à la minute). */
  at: string;
  engine: 'poste' | 'service';
  audioSeconds: number | null;
  decodeMs: number | null;
  engineMs: number | null;
  totalMs: number | null;
  passages: number | null;
  characters: number | null;
  outcome: MeasureOutcome;
  errorKind: string | null;
}

export function buildMeasure(i: MeasureInput): TranscriptionMeasure {
  const audio = num(i.audioSeconds);
  const engineSeconds = num(i.engineMs) === null ? null : round(num(i.engineMs)! / 1000, 1);
  // Le rapport est calculé sur la durée non arrondie (une durée affichée à 0,0 s ne donne pas un rapport nul).
  const ratio = audio !== null && audio > 0 && num(i.engineMs) !== null ? round(num(i.engineMs)! / 1000 / audio, 3) : null;
  const sec = (ms: number | null) => (num(ms) === null ? null : round(num(ms)! / 1000, 1));
  return {
    at: i.at.slice(0, 16),
    engine: i.engine,
    audioSeconds: audio === null ? null : round(audio, 1),
    decodeSeconds: sec(i.decodeMs),
    engineSeconds,
    totalSeconds: sec(i.totalMs),
    ratio,
    passages: num(i.passages),
    characters: num(i.characters),
    outcome: i.outcome,
    errorKind: sanitizeKind(i.errorKind),
  };
}

/** Issue d'une transcription d'après son résultat (texte) ou son erreur. */
export function measureOutcome(r: { text: string } | { error: unknown }): MeasureOutcome {
  if ('text' in r) return r.text.trim() ? 'ok' : 'vide';
  const e = r.error as { code?: string; details?: { kind?: unknown } } | null;
  if (e?.code === 'CANCELLED') return 'annulée';
  const kind = e?.details && typeof e.details === 'object' ? e.details.kind : undefined;
  if (kind === 'timeout') return 'délai';
  if (kind === 'too_long') return 'trop long';
  return 'échec';
}

/** Médiane des rapports mesurés (moteur du poste, issue « ok ») ; `null` tant qu'il n'y en a pas. */
export function medianRatio(rows: readonly TranscriptionMeasure[]): number | null {
  const v = rows.filter((r) => r.engine === 'poste' && r.outcome === 'ok' && r.ratio !== null && r.ratio > 0).map((r) => r.ratio!).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return round(v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2, 3);
}

/** Ajoute une ligne ; au-delà de cent, les plus anciennes sont chassées. */
export function appendMeasure(rows: readonly TranscriptionMeasure[], row: TranscriptionMeasure): TranscriptionMeasure[] {
  return [...rows, row].slice(-MEASURE_MAX_ROWS);
}

/** Nombre écrit à la française (virgule), une décimale au plus : « 2 », « 2,5 ». */
export function fmt(n: number): string {
  const r = round(n, 1);
  return String(r).replace('.', ',');
}

/** Rapport lisible : « 2 fois plus vite que le son », « 1,5 fois plus lent que le son ». */
export function ratioText(ratio: number | null): string {
  if (ratio === null || !Number.isFinite(ratio) || ratio <= 0) return '—';
  if (round(ratio, 1) === 1) return 'aussi vite que le son';
  return ratio < 1 ? `${fmt(1 / ratio)} fois plus vite que le son` : `${fmt(ratio)} fois plus lent que le son`;
}

const secs = (s: number | null) => (s === null ? '—' : `${fmt(s)} s`);

/** Résumé copiable : la description du poste, la médiane et une ligne par transcription, des nombres seulement. */
export function summaryText(m: TranscriptionMeasures): string {
  const lines = [
    'Mesure de la transcription — résumé (nombres seulement, aucun texte ni nom)',
    `Poste : ${m.station.system}, ${m.station.cores} cœurs, ${m.station.memoryMb} Mo de mémoire`,
    `Médiane : ${m.medianRatio === null ? '—' : fmt(m.medianRatio)} (durée de travail divisée par durée du son, moteur du poste, transcriptions réussies)`,
  ];
  for (const r of m.rows) {
    const issue = r.outcome === 'ok' ? 'ok' : `${r.outcome}${r.errorKind ? ` (${r.errorKind})` : ''}`;
    lines.push(
      `- ${r.at} · ${r.engine} · son ${secs(r.audioSeconds)} · préparation ${secs(r.decodeSeconds)} · moteur ${secs(r.engineSeconds)} · total ${secs(r.totalSeconds)} · rapport ${r.ratio === null ? '—' : fmt(r.ratio)} · ${r.passages ?? '—'} passages · ${r.characters ?? '—'} caractères · ${issue}`,
    );
  }
  return lines.join('\n');
}
