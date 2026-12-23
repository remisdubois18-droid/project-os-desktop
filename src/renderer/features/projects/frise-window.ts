/**
 * Fenêtre de temps de la frise du tableau de bord (apparence « Frise ») : semaines entières, du lundi, autour d'aujourd'hui.
 * Calcul pur, sans écran. Une date hors de la fenêtre est ramenée à son bord : la ligne écrit toujours la vraie échéance.
 */
import { addDays, dayNumber } from '../../../core/domain/dates';

/** Au plus six semaines avant aujourd'hui et six après : au-delà, les barres du moment deviendraient illisibles. */
export const FRISE_REACH_DAYS = 42;
const WEEK = 7;

export interface FriseSpan {
  /** Début prévu ; à défaut, l'échéance. */
  start: string;
  due: string;
}

export interface FriseWindow {
  /** Lundi de la première semaine. */
  from: string;
  days: number;
  /** Lundis repérés en tête de la frise (six au plus). */
  marks: string[];
}

const daysBetween = (a: string, b: string): number => dayNumber(b) - dayNumber(a);
const monday = (iso: string): string => addDays(iso, -((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % WEEK));

export function friseWindow(spans: readonly FriseSpan[], today: string): FriseWindow {
  const starts = spans.map((s) => (s.start < s.due ? s.start : s.due));
  const first = [...starts, addDays(today, -WEEK)].reduce((a, b) => (b < a ? b : a));
  const last = [...spans.map((s) => s.due), addDays(today, WEEK)].reduce((a, b) => (b > a ? b : a));
  const from = monday(first < addDays(today, -FRISE_REACH_DAYS) ? addDays(today, -FRISE_REACH_DAYS) : first);
  const end = last > addDays(today, FRISE_REACH_DAYS) ? addDays(today, FRISE_REACH_DAYS) : last;
  const weeks = Math.floor(daysBetween(from, end) / WEEK) + 1;
  const step = Math.ceil(weeks / 6);
  return { from, days: weeks * WEEK, marks: Array.from({ length: Math.ceil(weeks / step) }, (_, i) => addDays(from, i * step * WEEK)) };
}

/** Place d'un jour dans la fenêtre, de 0 à 100. `end` : la fin de ce jour, et non son début. */
export function frisePlace(w: FriseWindow, iso: string, end = false): number {
  const day = daysBetween(w.from, iso) + (end ? 1 : 0);
  return Math.round((Math.min(Math.max(day, 0), w.days) / w.days) * 10_000) / 100;
}
