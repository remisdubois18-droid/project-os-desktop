/**
 * Jours de travail (CAL-a, D-132 (1) et (2), D-136) : domaine pur, sans horloge, sans réseau, sans dépendance.
 * Journées entières, rythme d'une semaine, jours fermés, jours « travaillé quand même ». Les demi-journées, le rythme de
 * deux semaines et la liste des jours fériés relèvent de CAL-b.
 *
 * Compte de D-132 (1) : les jours de travail qui restent, le jour même et le jour d'échéance compris. Lundi à vendredi,
 * échéance le lundi 10 août 2026 : le jeudi 6 → 3, le samedi 8 → 1, le lundi 10 → 1.
 *
 * Priorité d'un jour : « travaillé quand même » > fermé > rythme de la semaine (Q1 : les fermetures valent pour tous
 * sauf jour noté travaillé). Aucune fonction ne déplace une date (D-112 (7)).
 *
 * Étapes bornées par construction : toute date est entre 2000-01-01 et 2999-12-31 (au plus 365 243 jours parcourus).
 */
import { dayNumber, fromDayNumber, isIsoDate } from './dates';

export const MIN_YEAR = 2000;
export const MAX_YEAR = 2999;
export const MIN_DATE = '2000-01-01';
export const MAX_DATE = '2999-12-31';

const MIN_DAY = dayNumber(MIN_DATE);
const MAX_DAY = dayNumber(MAX_DATE);

export interface ClosedRange {
  /** Premier jour fermé (AAAA-MM-JJ), compris. */
  readonly from: string;
  /** Dernier jour fermé, compris. */
  readonly to: string;
}

export interface WorkCalendarInput {
  /** Jours travaillés chaque semaine : 1 = lundi … 7 = dimanche. Au moins un. */
  readonly weekdays: readonly number[];
  /** Fermetures (fermeture de l'équipe, absences) : intervalles, bornes comprises. */
  readonly closed?: readonly ClosedRange[];
  /** Jours « travaillés quand même » : l'emportent sur le rythme et sur les fermetures. */
  readonly worked?: readonly string[];
}

export interface WorkCalendar {
  /** `weekdays[0]` = lundi … `weekdays[6]` = dimanche. */
  readonly weekdays: readonly boolean[];
  readonly closed: readonly { readonly from: number; readonly to: number }[];
  readonly worked: ReadonlySet<number>;
}

/** Date civile en numéro de jour, ou `RangeError` (forme, existence, 2000 à 2999). */
function toDay(iso: unknown, what = 'Date'): number {
  if (typeof iso !== 'string' || !isIsoDate(iso)) throw new RangeError(`${what} invalide : ${String(iso)}`);
  const n = dayNumber(iso);
  if (n < MIN_DAY || n > MAX_DAY) throw new RangeError(`${what} hors ${MIN_DATE} à ${MAX_DATE} : ${iso}`);
  return n;
}

/** 0 = lundi … 6 = dimanche (le jour 0 de l'époque, 1970-01-01, est un jeudi). */
function weekdayIndex(day: number): number {
  return (((day + 3) % 7) + 7) % 7;
}

/** Valide et fige un calendrier. Rythme vide, jour hors 1 à 7, intervalle à l'envers ou date impossible : `RangeError`. */
export function createWorkCalendar(input: WorkCalendarInput): WorkCalendar {
  const weekdays: boolean[] = [false, false, false, false, false, false, false];
  for (const d of input.weekdays) {
    if (!Number.isInteger(d) || d < 1 || d > 7) throw new RangeError(`Jour de semaine hors 1 à 7 : ${String(d)}`);
    weekdays[d - 1] = true;
  }
  if (!weekdays.some(Boolean)) throw new RangeError('Rythme vide : au moins un jour de travail par semaine');
  const closed = (input.closed ?? []).map((r) => {
    const from = toDay(r.from, 'Début de fermeture');
    const to = toDay(r.to, 'Fin de fermeture');
    if (to < from) throw new RangeError(`Fermeture à l'envers : ${r.from} > ${r.to}`);
    return Object.freeze({ from, to });
  });
  const worked = new Set((input.worked ?? []).map((w) => toDay(w, 'Jour travaillé')));
  return Object.freeze({ weekdays: Object.freeze(weekdays), closed: Object.freeze(closed), worked });
}

function workdayAt(cal: WorkCalendar, day: number): boolean {
  if (cal.worked.has(day)) return true;
  if (cal.closed.some((r) => day >= r.from && day <= r.to)) return false;
  return cal.weekdays[weekdayIndex(day)] === true;
}

/** Le jour `iso` est-il un jour de travail ? */
export function isWorkday(cal: WorkCalendar, iso: string): boolean {
  return workdayAt(cal, toDay(iso));
}

/** Nombre de jours de travail de `from` à `to`, bornes comprises ; 0 si `to` précède `from`. */
export function countWorkdays(cal: WorkCalendar, from: string, to: string): number {
  const a = toDay(from);
  const b = toDay(to);
  let n = 0;
  for (let day = a; day <= b; day += 1) if (workdayAt(cal, day)) n += 1;
  return n;
}

/**
 * Jours de travail qui restent de `today` à `due`, le jour même et le jour d'échéance compris (D-132 (1)) ; 0 une fois
 * l'échéance passée. La règle « dans N jours ou moins » se déclenche quand ce nombre est ≤ N.
 */
export function workdaysLeft(cal: WorkCalendar, today: string, due: string): number {
  return countWorkdays(cal, today, due);
}

/**
 * La date du `n`-ième jour de travail après `from` (`from` exclu). `n` = 0 rend `from` tel quel. `n` négatif, non entier ou
 * infini : `RangeError`. Si la borne 2999-12-31 est atteinte avant le `n`-ième jour : `RangeError` (jamais de boucle sans fin).
 */
export function addWorkdays(cal: WorkCalendar, from: string, n: number): string {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`Nombre de jours invalide : ${String(n)}`);
  const start = toDay(from);
  if (n === 0) return from;
  let left = n;
  for (let day = start + 1; day <= MAX_DAY; day += 1) {
    if (workdayAt(cal, day)) {
      left -= 1;
      if (left === 0) return fromDayNumber(day);
    }
  }
  throw new RangeError(`Moins de ${n} jours de travail entre ${from} et ${MAX_DATE}`);
}

