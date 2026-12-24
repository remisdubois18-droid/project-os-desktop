/**
 * Réunions qui se répètent (D-566) : dates d'une série. Règle pure ; chaque date donne une réunion ordinaire, avec sa fiche, son
 * ordre du jour et son compte rendu.
 */
import type { MeetingRepeat } from '../contracts/api/meetings';
import { addDays, formatDateFr, isIsoDate } from '../domain/dates';
import { shiftWorkdays } from '../domain/link-timing';
import { isWorkday, MAX_DATE, MIN_DATE, type WorkCalendar } from '../domain/workdays';

/** Au plus autant de réunions dans une série (un an chaque semaine, avec une marge). */
export const SERIES_MAX = 60;

const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'] as const;
const weekdayOf = (iso: string): number => new Date(`${iso}T00:00:00Z`).getUTCDay();
const iso = (y: number, m: number, d: number): string => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
const daysIn = (y: number, m: number): number => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/** Rang du jour dans son mois : 1 à 4, ou -1 pour le dernier (29, 30 et 31 : un cinquième n'existe pas chaque mois). */
export function weekdayRank(date: string): number {
  const rank = Math.ceil(Number(date.slice(8, 10)) / 7);
  return rank === 5 ? -1 : rank;
}

/** Date de la n-ième réunion après `first` (n = 0 : la première). Le rythme « jour de travail » se compte dans `seriesDates`. */
function occurrence(first: string, repeat: MeetingRepeat, n: number): string {
  const step = n * repeat.interval;
  if (repeat.unit === 'week') return addDays(first, step * 7);
  const y = Number(first.slice(0, 4));
  const m = Number(first.slice(5, 7)) - 1 + step;
  const year = y + Math.floor(m / 12);
  const month = ((m % 12) + 12) % 12;
  // Le 31 d'un mois court devient son dernier jour : aucune réunion n'est sautée.
  if (repeat.unit === 'month') return iso(year, month, Math.min(Number(first.slice(8, 10)), daysIn(year, month)));
  const day = weekdayOf(first);
  const rank = weekdayRank(first);
  if (rank === -1) {
    const last = daysIn(year, month);
    return iso(year, month, last - ((weekdayOf(iso(year, month, last)) - day + 7) % 7));
  }
  return iso(year, month, 1 + ((day - weekdayOf(iso(year, month, 1)) + 7) % 7) + (rank - 1) * 7);
}

const monthsBetween = (a: string, b: string): number => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));

/**
 * Date qui porte la règle d'un rythme mensuel : l'origine de la série (`origin`) tant que `date` la suit encore (28/02 dans une série du
 * 31, 26/02 dans une série du dernier vendredi) ; sinon `date` elle-même (réunion déplacée, autre rythme).
 */
export function patternDate(date: string, origin: string | null | undefined, unit: MeetingRepeat['unit']): string {
  if (!isIsoDate(origin) || !isIsoDate(date) || (unit !== 'month' && unit !== 'month_weekday')) return date;
  return occurrence(origin, { unit, interval: 1 }, monthsBetween(origin, date)) === date ? origin : date;
}

/**
 * Dates de la série, la première comprise : au plus `count` réunions, et jamais après `until`. Sans l'un ni l'autre, ou sur une date
 * invalide : la première seule. `origin` : première date d'une série que l'on prolonge (voir `patternDate`).
 *
 * `calendar` : jours de travail du projet, nécessaires au rythme « chaque jour de travail » (ni samedi, ni dimanche, ni jour fermé ou férié
 * selon le réglage de l'équipe). Sans eux, la première seule : aucune date n'est devinée. La première reste celle qui a été choisie.
 */
export function seriesDates(first: string, repeat: MeetingRepeat, origin?: string | null, calendar?: WorkCalendar | null): string[] {
  if (!isIsoDate(first)) return [];
  const from = patternDate(first, origin, repeat.unit);
  const skipped = from === first ? 0 : monthsBetween(from, first);
  const max = Math.min(repeat.count ?? (repeat.until ? SERIES_MAX : 1), SERIES_MAX);
  const out: string[] = [];
  if (repeat.unit === 'day') {
    out.push(first);
    while (calendar && out.length < max) {
      const next = shiftWorkdays(calendar, out.at(-1)!, repeat.interval);
      if (next === null || (repeat.until && next > repeat.until)) break;
      out.push(next);
    }
    return out;
  }
  for (let n = 0; n < max; n++) {
    const d = skipped ? occurrence(from, { unit: repeat.unit, interval: 1 }, skipped + n * repeat.interval) : occurrence(first, repeat, n);
    if (repeat.until && d > repeat.until) break;
    out.push(d);
  }
  return out.length ? out : [first];
}

/** Dates qui tombent un jour non travaillé du projet, à annoncer avant de créer la série. Hors de 2000 à 2999 (année en cours de frappe) : non jugées. */
export function nonWorkedDates(dates: readonly string[], calendar: WorkCalendar): string[] {
  return dates.filter((d) => d >= MIN_DATE && d <= MAX_DATE && !isWorkday(calendar, d));
}

/** « chaque semaine, le mardi », « tous les 2 mois, le dernier vendredi ». */
export function repeatWords(first: string, repeat: Pick<MeetingRepeat, 'unit' | 'interval'>): string {
  const n = repeat.interval;
  const day = WEEKDAYS[weekdayOf(first)]!;
  if (repeat.unit === 'day') return n === 1 ? 'chaque jour de travail' : `tous les ${n} jours de travail`;
  if (repeat.unit === 'week') return `${n === 1 ? 'chaque semaine' : `toutes les ${n} semaines`}, le ${day}`;
  const every = n === 1 ? 'chaque mois' : `tous les ${n} mois`;
  if (repeat.unit === 'month') return `${every}, le ${Number(first.slice(8, 10)) === 1 ? '1er' : Number(first.slice(8, 10))}`;
  const rank = weekdayRank(first);
  return `${every}, le ${rank === -1 ? 'dernier' : ['premier', 'deuxième', 'troisième', 'quatrième'][rank - 1]} ${day}`;
}

/** « 12 réunions, du 05/01/2027 au 23/03/2027 ». */
export function seriesWords(dates: readonly string[]): string {
  if (dates.length < 2) return 'Une seule réunion : allongez la répétition.';
  return `${dates.length} réunions, du ${formatDateFr(dates[0]!)} au ${formatDateFr(dates.at(-1)!)}`;
}
