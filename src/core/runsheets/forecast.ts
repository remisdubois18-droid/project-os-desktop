/**
 * Heures prévues, heures attendues et retard d'un déroulé (D-789). Fonctions pures : l'heure est toujours un paramètre.
 *
 * Heure attendue d'une étape pas commencée : son heure prévue, ou plus tard si une étape qui devait finir avant elle est en retard. Un temps
 * libre entre deux étapes absorbe donc le retard, et des étapes menées en même temps ne se repoussent pas l'une l'autre.
 */
import { RUNSHEET_DECISION_LABELS, runsheetState, stepsOf, type Runsheet, type RunsheetStep, type RunsheetTrack } from './model';

const MINUTE = 60_000;
const ms = (at: string): number => Date.parse(at);
/** Écart en minutes entre deux heures telles qu'elles s'affichent, sans les secondes : 15:43 puis 16:13 font 30 minutes. */
const gap = (from: number, to: number): number => Math.floor(to / MINUTE) - Math.floor(from / MINUTE);

/** `dropped` : jamais faite, l'opération s'est arrêtée ou est revenue en arrière avant elle. */
export type StepState = 'todo' | 'running' | 'done' | 'skipped' | 'dropped';
export const STEP_STATE_LABELS: Record<StepState, string> = { todo: 'À faire', running: 'En cours', done: 'Faite', skipped: 'Passée', dropped: 'Non faite' };

/** Mot d'état d'une étape : la décision prise, « À décider », ou « Interrompue » si l'opération s'est arrêtée pendant qu'elle se faisait. */
export function stepWord(t: Pick<StepTiming, 'step' | 'state'>): string {
  const { step: s, state } = t;
  if (s.decision) return RUNSHEET_DECISION_LABELS[s.decision];
  if (state === 'todo' && s.kind === 'gate') return 'À décider';
  return state === 'dropped' && s.startedAt !== null ? 'Interrompue' : STEP_STATE_LABELS[state];
}

export interface StepTiming {
  step: RunsheetStep;
  state: StepState;
  /** Heures prévues, en millisecondes ; `null` pour le retour en arrière tant qu'il n'est pas décidé. */
  plannedStart: number | null;
  plannedEnd: number | null;
  /** Heure réelle si elle est connue, sinon heure attendue. */
  start: number | null;
  end: number | null;
  /** Écart de début, en minutes : réel, ou attendu ; `null` si l'étape n'est pas faite. */
  delayMin: number | null;
}

export interface RunsheetTiming {
  main: StepTiming[];
  back: StepTiming[];
  /** Fin prévue de la suite en cours, et fin attendue. */
  plannedEnd: number | null;
  expectedEnd: number | null;
  /** Retard à la fin, en minutes (négatif : avance). */
  delayMin: number;
  /** Étapes en cours, puis la prochaine à commencer. */
  running: RunsheetStep[];
  next: RunsheetStep | null;
  /** Étapes faites ou passées, sur le total de la suite en cours. */
  settled: number;
  total: number;
}

function stepState(r: Runsheet, s: RunsheetStep): StepState {
  if (s.skipped) return 'skipped';
  if (s.endedAt !== null) return 'done';
  if (r.endedAt !== null || (s.track === 'main' && r.backAt !== null)) return 'dropped';
  return s.startedAt !== null ? 'running' : 'todo';
}

function timeTrack(r: Runsheet, track: RunsheetTrack, now: number): StepTiming[] {
  const base = track === 'main' ? ms(r.startAt) : r.backAt === null ? null : ms(r.backAt);
  const live = track === 'main' ? r.startedAt !== null : base !== null;
  const out: StepTiming[] = [];
  for (const step of stepsOf(r.steps, track)) {
    const state = stepState(r, step);
    if (base === null) {
      out.push({ step, state, plannedStart: null, plannedEnd: null, start: null, end: null, delayMin: null });
      continue;
    }
    const plannedStart = base + step.offsetMin * MINUTE;
    const plannedEnd = plannedStart + step.durationMin * MINUTE;
    let start: number | null = null;
    let end: number | null = null;
    if (state === 'done' || state === 'running') {
      start = step.startedAt === null ? ms(step.endedAt!) : ms(step.startedAt);
      end = step.endedAt === null ? Math.max(now, start + step.durationMin * MINUTE) : ms(step.endedAt);
    } else if (state === 'todo') {
      const before = out.filter((o) => o.end !== null && o.plannedEnd! <= plannedStart).map((o) => o.end!);
      start = Math.max(plannedStart, ...(live ? [now, ...before] : []));
      end = start + step.durationMin * MINUTE;
    }
    out.push({ step, state, plannedStart, plannedEnd, start, end, delayMin: start === null ? null : gap(plannedStart, start) });
  }
  return out;
}

const latest = (values: readonly (number | null)[]): number | null => values.reduce<number | null>((m, v) => (v === null ? m : m === null ? v : Math.max(m, v)), null);

export function runsheetTiming(r: Runsheet, now: number): RunsheetTiming {
  const main = timeTrack(r, 'main', now);
  const back = timeTrack(r, 'back', now);
  const current = r.backAt === null ? main : back;
  // Une étape passée ou jamais faite ne compte ni dans la fin prévue ni dans la fin attendue, sauf si toutes le sont.
  const counted = current.filter((t) => t.state !== 'skipped' && t.state !== 'dropped');
  const plannedEnd = latest((counted.length > 0 ? counted : current).map((t) => t.plannedEnd));
  const expectedEnd = latest(counted.map((t) => t.end)) ?? plannedEnd;
  const open = r.endedAt === null;
  return {
    main,
    back,
    plannedEnd,
    expectedEnd,
    delayMin: plannedEnd === null || expectedEnd === null ? 0 : gap(plannedEnd, expectedEnd),
    running: open ? current.filter((t) => t.state === 'running').map((t) => t.step) : [],
    next: open ? (current.find((t) => t.state === 'todo')?.step ?? null) : null,
    settled: current.filter((t) => t.state === 'done' || t.state === 'skipped').length,
    total: current.length,
  };
}

/** « 45 min », « 1 h 05 », « 2 h », « 1 j 3 h ». */
export function durationText(minutes: number): string {
  const n = Math.abs(Math.round(minutes));
  const days = Math.floor(n / 1440);
  const hours = Math.floor((n % 1440) / 60);
  const rest = n % 60;
  const parts = [days > 0 ? `${days} j` : '', hours > 0 ? `${hours} h` : '', rest > 0 ? (hours > 0 ? String(rest).padStart(2, '0') : `${rest} min`) : ''].filter((p) => p !== '');
  return parts.length > 0 ? parts.join(' ') : '0 min';
}

/** « à l'heure », « 10 min de retard », « 5 min d'avance ». */
export function delayText(minutes: number): string {
  if (Math.round(minutes) === 0) return 'à l’heure';
  return `${durationText(minutes)} ${minutes > 0 ? 'de retard' : 'd’avance'}`;
}

/** Ce qui empêche de lancer ; `null` si rien. */
export function launchProblem(r: Runsheet): string | null {
  if (runsheetState(r) !== 'preparation') return 'Ce déroulé est déjà lancé.';
  return r.steps.some((s) => s.track === 'main') ? null : 'Ajoutez d’abord une étape.';
}
