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

/** Place à laisser avant et après le mot « Aujourd’hui », en part de la frise (environ 90 px et 50 px) : frise de 437 px et plus ;
 *  puis `tight`, la plus étroite montrée (240 px, sous 920 px de tableau : `dashboard-frise.css`). */
const ROOM = { wide: { before: 20, after: 12 }, tight: { before: 38, after: 21 } };

/** Lundis à écrire en tête : ceux qui ne toucheraient pas le mot « Aujourd’hui ». Une date s'écrit à droite de son repère : elle
 *  demande plus de place avant ce mot qu'après. */
export function axisMarks(w: FriseWindow, today: string, size: keyof typeof ROOM = 'wide'): string[] {
  const now = frisePlace(w, today);
  return w.marks.filter((m) => {
    const gap = frisePlace(w, m) - now;
    return gap < 0 ? -gap >= ROOM[size].before : gap >= ROOM[size].after;
  });
}

/** Place d'un jour dans la fenêtre, de 0 à 100. `end` : la fin de ce jour, et non son début. */
export function frisePlace(w: FriseWindow, iso: string, end = false): number {
  const day = daysBetween(w.from, iso) + (end ? 1 : 0);
  return Math.round((Math.min(Math.max(day, 0), w.days) / w.days) * 10_000) / 100;
}
