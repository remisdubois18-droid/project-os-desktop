/**
 * Échelle automatique du diagramme de Gantt (UX-N10, audit du 2026-12-16) : la même règle que la Frise (`core/domain/timeline-scale.ts`,
 * `autoLevel`) choisit, d'après la durée du planning montré, des jours (jusqu'à 120 jours), des semaines (jusqu'à 365) ou des mois.
 * Un projet de dix mois ne s'étale plus sur 300 colonnes d'un jour.
 *
 * Les semaines commencent le lundi. L'unité « week » de SVAR suit la langue de sa bibliothèque (anglaise, semaine au dimanche), que
 * la vue ne remplace pas : une unité « semaine » au lundi est déclarée une fois par `registerScaleUnit` (API publique de l'édition gratuite).
 * Le pas des gestes reste le jour (`lengthUnit` par défaut de SVAR) : déplacer une barre la décale de jours entiers à toute échelle.
 */
import { registerScaleUnit } from '@svar-ui/react-gantt';
import { autoLevel, MAX_TOTAL_WIDTH, type TimelineLevel, type TimelineScale } from '../../../../core/domain/timeline-scale';
import { MONTHS as MONTHS_LONG } from './gantt-messages';

const DAY_MS = 86_400_000;

/** Lundi 0 h de la semaine de `date` (heure locale). */
export function mondayOf(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

function addWeeks(date: Date, n: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + 7 * n);
  return d;
}

/** Semaines (au lundi) touchées par la période [from, to[ : sert de nombre de « semaines » d'un mois, d'un trimestre ou d'une année. */
function weeksBetween(from: Date, to: Date): number {
  return Math.round((mondayOf(to).getTime() - mondayOf(from).getTime()) / (7 * DAY_MS));
}

function monthWeeks(date: Date): number {
  const start = new Date(date.getFullYear(), date.getMonth(), 1);
  return weeksBetween(start, new Date(date.getFullYear(), date.getMonth() + 1, 1));
}
function quarterWeeks(date: Date): number {
  const q = Math.floor(date.getMonth() / 3) * 3;
  return weeksBetween(new Date(date.getFullYear(), q, 1), new Date(date.getFullYear(), q + 3, 1));
}
function yearWeeks(date: Date): number {
  return weeksBetween(new Date(date.getFullYear(), 0, 1), new Date(date.getFullYear() + 1, 0, 1));
}

/** Nom de l'unité déclarée à SVAR. */
export const WEEK_UNIT = 'semaine';

let registered = false;
/** Déclare l'unité « semaine » (lundi) une seule fois. */
export function registerMondayWeek(): void {
  if (registered) return;
  registered = true;
  registerScaleUnit(WEEK_UNIT, {
    start: mondayOf,
    end: (date: Date) => new Date(addWeeks(mondayOf(date), 1).getTime() - 1),
    isSame: (a: Date, b: Date) => mondayOf(a).getTime() === mondayOf(b).getTime(),
    add: addWeeks,
    diff: (next: Date, prev: Date) => weeksBetween(prev, next),
    smallerCount: { day: 7, hour: 168 },
    biggerCount: { year: yearWeeks, quarter: quarterWeeks, month: monthWeeks },
  });
}

const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export interface GanttScalePlan {
  level: TimelineLevel;
  scales: { unit: string; step: number; format: (d: Date) => string }[];
  /** Largeur d'une colonne de la ligne du bas : 32 px par jour, 70 px par semaine (10 px par jour), 120 px par mois (4 px par jour, comme la Frise). */
  cellWidth: number;
  /** Largeur d'un jour, pour ce que la vue dessine elle-même (marge, référence, retard, date limite). */
  dayWidth: number;
}

/** Jours couverts par les barres (premier début → dernière fin), au moins 1. */
export function spanDays(tasks: readonly { start?: Date | null; end?: Date | null }[]): number {
  let min = Infinity;
  let max = -Infinity;
  for (const t of tasks) {
    if (t.start) min = Math.min(min, t.start.getTime());
    if (t.end) max = Math.max(max, t.end.getTime());
    else if (t.start) max = Math.max(max, t.start.getTime());
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return 1;
  return Math.max(1, Math.round((max - min) / DAY_MS));
}

export interface DateRange {
  start: Date;
  end: Date;
}

/** Premier et dernier jour montrés, bornés aux semaines entières ; `null` sans date. */
export function shownRange(tasks: readonly { start?: Date | null; end?: Date | null }[]): DateRange | null {
  const times = tasks.flatMap((t) => [t.start, t.end]).flatMap((d) => (d ? [d.getTime()] : []));
  if (times.length === 0) return null;
  const last = mondayOf(new Date(Math.max(...times)));
  last.setDate(last.getDate() + 7);
  return { start: mondayOf(new Date(Math.min(...times))), end: last };
}

/** Largeur (px) laissée au nom du mois de `d` : ses jours montrés seulement. */
function monthRoom(d: Date, dayWidth: number, range?: DateRange | null): number {
  const from = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const to = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
  const shown = range ? Math.min(to, range.end.getTime()) - Math.max(from, range.start.getTime()) : to - from;
  return Math.round(shown / DAY_MS) * dayWidth;
}

/** Nom d'un mois selon la place : « novembre 2026 », « nov. 2026 », « nov. », rien plutôt qu'un mot coupé. */
export function monthLabel(d: Date, room: number): string {
  const short = MONTHS_SHORT[d.getMonth()] ?? '';
  if (room >= 130) return `${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
  if (room >= 90) return `${short} ${d.getFullYear()}`;
  return room >= 50 ? short : '';
}

/** Largeur d'un jour à chaque niveau du Gantt (colonne du bas ÷ jours qu'elle couvre, arrondi pour les mois). */
const GANTT_DAY_WIDTH: Readonly<Record<TimelineLevel, number>> = { day: 32, week: 10, month: 4 };

/**
 * Vrai si le niveau peut être choisi à la main pour `days` jours (D-440) : le diagramme ne dépasse pas la largeur plafond de la Frise
 * (`MAX_TOTAL_WIDTH`) ; « Automatique » l'est toujours. Un projet de trois ans ne se dessine pas jour par jour (35 000 px).
 */
export function ganttScaleAvailable(scale: TimelineScale, days: number): boolean {
  return scale === 'auto' || days * GANTT_DAY_WIDTH[scale] <= MAX_TOTAL_WIDTH;
}

/**
 * Échelles de SVAR pour une durée de `days` jours. `scale` (D-440, choix de la personne, comme la Frise) : « auto » suit la durée ;
 * un niveau trop fin pour la durée (`ganttScaleAvailable`) retombe sur « auto ». `range` : dates montrées, pour abréger le nom d'un mois
 * dont on ne voit que quelques jours au bord du diagramme.
 */
export function ganttScalePlan(days: number, scale: TimelineScale = 'auto', range?: DateRange | null): GanttScalePlan {
  const level = scale !== 'auto' && ganttScaleAvailable(scale, days) ? scale : autoLevel(days);
  if (level === 'day') {
    return {
      level,
      cellWidth: 32,
      dayWidth: GANTT_DAY_WIDTH.day,
      scales: [
        { unit: 'month', step: 1, format: (d) => monthLabel(d, monthRoom(d, GANTT_DAY_WIDTH[level], range)) },
        { unit: 'day', step: 1, format: (d) => String(d.getDate()) },
      ],
    };
  }
  if (level === 'week') {
    return {
      level,
      cellWidth: 70,
      dayWidth: GANTT_DAY_WIDTH.week,
      scales: [
        { unit: 'month', step: 1, format: (d) => monthLabel(d, monthRoom(d, GANTT_DAY_WIDTH[level], range)) },
        // Date du lundi de la semaine (« 14 » = semaine du lundi 14).
        { unit: WEEK_UNIT, step: 1, format: (d) => `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}` },
      ],
    };
  }
  return {
    level,
    cellWidth: 120,
    dayWidth: GANTT_DAY_WIDTH.month,
    scales: [
      { unit: 'year', step: 1, format: (d) => String(d.getFullYear()) },
      { unit: 'month', step: 1, format: (d) => MONTHS_SHORT[d.getMonth()] ?? '' },
    ],
  };
}

/** Vrai si la colonne (`date`, `unit`) contient aujourd'hui (`today`, 0 h locale). */
export function columnHoldsToday(date: Date, unit: string, today: Date): boolean {
  const t = new Date(today);
  t.setHours(0, 0, 0, 0);
  if (unit === WEEK_UNIT) return mondayOf(date).getTime() === mondayOf(t).getTime();
  if (unit === 'month') return date.getFullYear() === t.getFullYear() && date.getMonth() === t.getMonth();
  return false;
}
