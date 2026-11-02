/**
 * Échelle du temps du Planning (T8, UC-16) : règles pures. « Automatique » est **exactement** la règle d'avant T8 (26 px par jour
 * jusqu'à 120 jours à montrer, 10 px jusqu'à 365, 4 px au-delà) ; « Par jour », « Par semaine » et « Par mois » fixent la largeur
 * d'un jour. Les dates sont répliquées par d'autres postes et lues comme hostiles : une largeur totale et un nombre de graduations
 * sont plafonnés, un niveau qui les dépasserait est indisponible (sa raison est dite à l'écran), et « Automatique » prend alors
 * le niveau le plus large permis ; si même « Par mois » dépasse, seule une fenêtre de jours est dessinée (les éléments restent
 * comptés et exportés). Aucune fonction ne lit l'heure ni le jour courant.
 */
import { fromDayNumber } from './dates';

export type TimelineScale = 'auto' | 'day' | 'week' | 'month';
export type TimelineLevel = Exclude<TimelineScale, 'auto'>;
export const TIMELINE_SCALES: readonly TimelineScale[] = ['auto', 'day', 'week', 'month'];

/** Largeur d'un jour, en pixels, pour chaque niveau. */
export const DAY_WIDTH: Readonly<Record<TimelineLevel, number>> = { day: 26, week: 10, month: 4 };
/** Seuils d'« Automatique » (durée à montrer, en jours) : ceux d'avant T8, figés par un essai. */
export const AUTO_DAY_MAX_DAYS = 120;
export const AUTO_WEEK_MAX_DAYS = 365;
/** Plafonds (repères de départ, à remesurer) : largeur totale de la frise et nombre de graduations. */
export const MAX_TOTAL_WIDTH = 30_000;
export const MAX_GRADUATIONS = 1_500;

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** Année, mois (1 à 12), jour et rang dans la semaine (0 = lundi) d'un numéro de jour : sûr au-delà de l'an 9999 (année sur plus de 4 chiffres). */
function parts(n: number): { year: string; month: number; day: number; weekday: number } {
  const [year = '', month = '1', day = '1'] = fromDayNumber(n).split('-');
  return { year, month: Number(month), day: Number(day), weekday: (((n + 3) % 7) + 7) % 7 };
}

/** Niveau qu'« Automatique » aurait choisi avant T8, d'après la durée à montrer. */
export function autoLevel(days: number): TimelineLevel {
  return days <= AUTO_DAY_MAX_DAYS ? 'day' : days <= AUTO_WEEK_MAX_DAYS ? 'week' : 'month';
}

/** Graduations d'un niveau : chaque jour (≥ 20 px), chaque début de semaine (8 à 19 px) ou seulement les mois (en dessous). */
export function tickKind(dayWidth: number): 'day' | 'week' | 'none' {
  return dayWidth >= 20 ? 'day' : dayWidth >= 8 ? 'week' : 'none';
}

function tickCount(days: number, dayWidth: number): number {
  const kind = tickKind(dayWidth);
  return kind === 'day' ? days : kind === 'week' ? Math.ceil(days / 7) + 1 : 0;
}

/** Vrai si le niveau (explicite) tient dans les plafonds pour une durée de `days` jours. */
export function levelFits(level: TimelineLevel, days: number): boolean {
  const w = DAY_WIDTH[level];
  return days * w <= MAX_TOTAL_WIDTH && tickCount(days, w) <= MAX_GRADUATIONS;
}

/** Vrai si le choix `scale` peut être dessiné ; « Automatique » l'est toujours (il se replie). */
export function scaleAvailable(scale: TimelineScale, days: number): boolean {
  return scale === 'auto' || levelFits(scale, days);
}

export interface ScalePlan {
  /** Niveau réellement appliqué. */
  level: TimelineLevel;
  dayWidth: number;
  /** Jours à montrer (durée demandée). */
  days: number;
  /** Jours dessinés : égal à `days`, sauf si même « Par mois » dépasse (`truncated`). */
  drawnDays: number;
  /** Largeur totale de la frise : `drawnDays × dayWidth`. */
  width: number;
  ticks: 'day' | 'week' | 'none';
  truncated: boolean;
}

/**
 * Plan de dessin. Un choix explicite indisponible retombe sur « Automatique » ; « Automatique » est la règle d'avant T8 tant qu'elle
 * tient dans les plafonds, sinon le niveau le plus large permis, sinon « Par mois » sur une fenêtre de jours.
 */
export function planScale(scale: TimelineScale, days: number): ScalePlan {
  const wanted: TimelineLevel = scale === 'auto' || !levelFits(scale, days) ? autoLevel(days) : scale;
  let level = wanted;
  if (!levelFits(level, days)) level = (['day', 'week', 'month'] as const).filter((l) => DAY_WIDTH[l] <= DAY_WIDTH[wanted]).find((l) => levelFits(l, days)) ?? 'month';
  const dayWidth = DAY_WIDTH[level];
  const fits = levelFits(level, days);
  const drawnDays = fits ? days : Math.max(1, Math.floor(MAX_TOTAL_WIDTH / dayWidth));
  return { level, dayWidth, days, drawnDays, width: drawnDays * dayWidth, ticks: tickKind(dayWidth), truncated: !fits };
}

export interface MonthSegment {
  label: string;
  left: number;
  width: number;
}

/** Mois écrits en haut de la frise (toujours, comme avant T8) : un segment par mois, de `from` (numéro de jour) sur `drawnDays` jours. */
export function monthSegments(from: number, drawnDays: number, dayWidth: number): MonthSegment[] {
  const months: MonthSegment[] = [];
  for (let d = from; d < from + drawnDays; d++) {
    const p = parts(d);
    const label = `${MONTHS[p.month - 1]} ${p.year}`;
    const last = months[months.length - 1];
    if (last && last.label === label) last.width += dayWidth;
    else months.push({ label, left: (d - from) * dayWidth, width: dayWidth });
  }
  return months;
}

export interface Graduation {
  key: string;
  left: number;
  width: number;
  /** Numéro du jour (ou du lundi de la semaine). */
  label: number;
  weekend: boolean;
}

/** Graduations du niveau : un repère par jour, par début de semaine (lundi, et le premier jour), ou aucun. */
export function graduations(from: number, plan: Pick<ScalePlan, 'drawnDays' | 'dayWidth' | 'ticks'>): Graduation[] {
  const out: Graduation[] = [];
  if (plan.ticks === 'none') return out;
  for (let k = 0; k < plan.drawnDays; k++) {
    const p = parts(from + k);
    const index = p.weekday;
    if (plan.ticks === 'week' && index !== 0 && k !== 0) continue;
    const span = plan.ticks === 'week' ? Math.min(7 - index, plan.drawnDays - k) : 1;
    out.push({ key: fromDayNumber(from + k), left: k * plan.dayWidth, width: span * plan.dayWidth, label: p.day, weekend: plan.ticks === 'day' && index >= 5 });
  }
  return out;
}

/** Nouveau défilement horizontal après un changement de largeur du jour : la date au bord gauche reste au bord gauche. */
export function rescaleScroll(scrollLeft: number, oldDayWidth: number, newDayWidth: number): number {
  if (oldDayWidth <= 0 || newDayWidth <= 0 || scrollLeft <= 0) return 0;
  return Math.round((scrollLeft / oldDayWidth) * newDayWidth);
}

/** Jour (numéro) au bord gauche de la zone défilante. */
export function dayAtLeft(from: number, scrollLeft: number, dayWidth: number): number {
  return from + Math.floor(Math.max(0, scrollLeft) / dayWidth);
}
