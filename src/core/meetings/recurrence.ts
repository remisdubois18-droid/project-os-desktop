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

/** Jour non travaillé du projet. Hors de 2000 à 2999 (année en cours de frappe) : non jugé. */
const isOff = (calendar: WorkCalendar, d: string): boolean => d >= MIN_DATE && d <= MAX_DATE && !isWorkday(calendar, d);

/** Plus longue suite de jours fermés remontée pour retrouver la date d'origine d'une réunion reportée. */
const OFF_RUN_MAX = 31;

/** `date` suit-elle le rythme de `origin` ? */
function followsRule(origin: string, date: string, unit: MeetingRepeat['unit']): boolean {
  if (unit === 'week') return weekdayOf(origin) === weekdayOf(date);
  return occurrence(origin, { unit, interval: 1 }, monthsBetween(origin, date)) === date;
}

/**
 * Date voulue par le rythme pour une réunion posée le `date` : elle-même si elle suit la règle de la série ; sinon le jour non travaillé qui l'a
 * fait reporter à ce jour de travail (D-680) ; `null` si la réunion a été déplacée pour une autre raison.
 */
function dueDate(date: string, origin: string, unit: MeetingRepeat['unit'], calendar: WorkCalendar | null | undefined): string | null {
  if (followsRule(origin, date, unit)) return date;
  if (!calendar || isOff(calendar, date)) return null;
  for (let n = 1; n <= OFF_RUN_MAX; n++) {
    const d = addDays(date, -n);
    if (!isOff(calendar, d)) return null;
    if (followsRule(origin, d, unit)) return d;
  }
  return null;
}

/** Règle suivie par une réunion : `from`, date qui la porte ; `at`, date que cette règle donnait à la réunion. */
function ruleOf(date: string, origin: string | null | undefined, unit: MeetingRepeat['unit'], calendar?: WorkCalendar | null): { from: string; at: string } {
  if (!isIsoDate(origin) || !isIsoDate(date) || unit === 'day') return { from: date, at: date };
  const at = dueDate(date, origin, unit, calendar);
  if (at === null) return { from: date, at: date };
  // Chaque semaine : le jour suffit, compté depuis cette réunion.
  return { from: unit === 'week' ? at : origin, at };
}

/**
 * Date qui porte la règle d'une série : l'origine d'un rythme mensuel (`origin`) tant que `date` la suit encore (28/02 dans une série du 31,
 * 26/02 dans une série du dernier vendredi) ; sinon `date` elle-même (réunion déplacée, autre rythme). Avec `calendar`, une réunion reportée au
 * jour de travail suivant suit encore sa règle : le mardi d'une série du lundi, si ce lundi est férié.
 */
export function patternDate(date: string, origin: string | null | undefined, unit: MeetingRepeat['unit'], calendar?: WorkCalendar | null): string {
  return ruleOf(date, origin, unit, calendar).from;
}

/**
 * Dates de la série, la première comprise : au plus `count` réunions, et jamais après `until`. Sans l'un ni l'autre, ou sur une date
 * invalide : la première seule. `origin` : première date d'une série que l'on prolonge (voir `patternDate`).
 *
 * `calendar` : jours de travail du projet, nécessaires au rythme « chaque jour de travail » (ni samedi, ni dimanche, ni jour fermé ou férié
 * selon le réglage de l'équipe) et à `offDays` (D-680). Sans eux, la première seule : aucune date n'est devinée. La première reste celle qui a
 * été choisie. Une réunion non créée, ou reportée sur la suivante, est remplacée par une date de plus : le nombre demandé est tenu.
 */
export function seriesDates(first: string, repeat: MeetingRepeat, origin?: string | null, calendar?: WorkCalendar | null): string[] {
  if (!isIsoDate(first)) return [];
  const max = Math.min(repeat.count ?? (repeat.until ? SERIES_MAX : 1), SERIES_MAX);
  const out: string[] = [first];
  if (repeat.unit === 'day') {
    while (calendar && out.length < max) {
      const next = shiftWorkdays(calendar, out.at(-1)!, repeat.interval);
      if (next === null || (repeat.until && next > repeat.until)) break;
      out.push(next);
    }
    return out;
  }
  const off = repeat.offDays ?? 'keep';
  if (off !== 'keep' && !calendar) return out;
  const { from, at } = ruleOf(first, origin, repeat.unit, calendar);
  const skipped = repeat.unit === 'week' ? 0 : monthsBetween(from, at);
  // Borne : un rythme qui ne tombe que sur des jours fermés s'arrête, sans boucle sans fin.
  for (let n = 1; n < SERIES_MAX * 5 && out.length < max; n++) {
    let d = skipped ? occurrence(from, { unit: repeat.unit, interval: 1 }, skipped + n * repeat.interval) : occurrence(from, repeat, n);
    if (repeat.until && d > repeat.until) break;
    if (off !== 'keep' && isOff(calendar!, d)) {
      if (off === 'skip') continue;
      d = shiftWorkdays(calendar!, d, 1) ?? d;
      if (repeat.until && d > repeat.until) break;
    }
    if (d > out.at(-1)!) out.push(d);
  }
  return out;
}

/** Dates qui tombent un jour non travaillé du projet, à annoncer avant de créer la série. */
export function nonWorkedDates(dates: readonly string[], calendar: WorkCalendar): string[] {
  return dates.filter((d) => isOff(calendar, d));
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
