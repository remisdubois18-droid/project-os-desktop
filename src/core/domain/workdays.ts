/**
 * Jours de travail (CAL-a, D-132 (1) et (2), D-136 ; CAL-b : demi-journées, rythme de deux semaines, fériés) : domaine pur, sans
 * horloge, sans réseau, sans dépendance. Journées entières ou demi-journées, rythme d'une ou de deux semaines (la seconde ancrée sur
 * un lundi, jamais sur la parité des semaines ISO), jours fermés, jours « travaillés quand même », jours fériés fournis par l'appelant.
 *
 * Compte de D-132 (1) : les jours de travail qui restent, le jour même et le jour d'échéance compris. Lundi à vendredi,
 * échéance le lundi 10 août 2026 : le jeudi 6 → 3, le samedi 8 → 1, le lundi 10 → 1. Une demi-journée travaillée compte 1 pour une
 * alerte (`countWorkdays`, `workdaysLeft`) et 0,5 pour la charge (`workWeight`, `workWeightBetween`, D-136 Q6).
 *
 * Priorité d'un jour, par demi-journée : « travaillé quand même » > fermé ou férié > rythme (Q1 : les fermetures valent pour tous
 * sauf jour noté travaillé) ; l'arrêt d'une tâche passe avant tout, pour elle seule (`paused`, D-1555). Aucune fonction ne déplace une date (D-112 (7)).
 *
 * Étapes bornées par construction : toute date est entre 2000-01-01 et 2999-12-31 (au plus 365 243 jours parcourus, une seule fois par calendrier).
 */
import { dayNumber, formatDateFr, fromDayNumber, isIsoDate } from './dates';

export const MIN_YEAR = 2000;
export const MAX_YEAR = 2999;
export const MIN_DATE = '2000-01-01';
export const MAX_DATE = '2999-12-31';

const MIN_DAY = dayNumber(MIN_DATE);
const MAX_DAY = dayNumber(MAX_DATE);

/** Partie de journée : toute la journée, le matin seulement, l'après-midi seulement. */
export type DayPart = 'day' | 'am' | 'pm';
const BITS: Readonly<Record<DayPart, number>> = { am: 1, pm: 2, day: 3 };

function bitsOf(part: unknown): number {
  if (part === undefined) return 3;
  if (part === 'day' || part === 'am' || part === 'pm') return BITS[part];
  throw new RangeError(`Partie de journée inconnue : ${String(part)}`);
}

export interface ClosedRange {
  /** Premier jour fermé (AAAA-MM-JJ), compris. */
  readonly from: string;
  /** Dernier jour fermé, compris. */
  readonly to: string;
  /** Partie fermée de chaque jour de l'intervalle ; défaut : la journée entière. */
  readonly part?: DayPart;
}

/** Jour « travaillé quand même » (journée entière par défaut). */
export interface WorkedDay {
  readonly day: string;
  readonly part?: DayPart;
}

/** Jour du rythme : numéro 1 à 7 (journée entière) ou numéro et partie. */
export type RhythmDay = number | { readonly day: number; readonly part?: DayPart };

/** Jours fériés d'une année (AAAA-MM-JJ), fournis par l'appelant (le domaine n'en connaît aucun). */
export type HolidaysOfYear = (year: number) => readonly string[];

/** Rythme d'une période (CAL-r) : mêmes champs que le rythme de base (`weekdays` ou `weeks` + `anchor`). */
export interface RhythmInput {
  readonly weekdays?: readonly number[];
  readonly weeks?: readonly (readonly RhythmDay[])[];
  readonly anchor?: string;
}

/** Période de rythme (CAL-r) : ce rythme vaut à partir du jour `from` (compris), jusqu'à la période suivante. */
export interface RhythmPeriodInput extends RhythmInput {
  /** Premier jour d'application (AAAA-MM-JJ). Avant 2000 : vaut depuis le début du calendrier. */
  readonly from: string;
}

export interface WorkCalendarInput {
  /** Rythme d'une semaine en journées entières : 1 = lundi … 7 = dimanche. Raccourci de `weeks: [weekdays]`. */
  readonly weekdays?: readonly number[];
  /**
   * Rythme d'une ou de deux semaines (une des deux peut être vide, pas toutes). Deux semaines : `anchor` donne un lundi, début de la
   * première semaine ; le rythme se poursuit vers le passé et vers l'avenir. Jamais la parité des semaines ISO.
   */
  readonly weeks?: readonly (readonly RhythmDay[])[];
  /** Lundi d'ancrage (2000 à 2999) : obligatoire pour deux semaines, interdit pour une. */
  readonly anchor?: string;
  /**
   * Périodes de rythme (CAL-r), dans n'importe quel ordre : chaque jour prend le rythme de la dernière période commencée au plus tard ce
   * jour-là ; avant la première période, le rythme de base ci-dessus. À `from` égal, la dernière de la liste l'emporte. Un rythme de deux
   * semaines garde la parité de sa propre ancre. Fermetures, jours travaillés et fériés ne dépendent pas des périodes.
   */
  readonly periods?: readonly RhythmPeriodInput[];
  /** Fermetures (fermeture de l'équipe, absences) : intervalles, bornes comprises. */
  readonly closed?: readonly ClosedRange[];
  /** Jours « travaillés quand même » : l'emportent sur le rythme, les fermetures et les fériés. */
  readonly worked?: readonly (string | WorkedDay)[];
  /** Intervalles « travaillés quand même » (même priorité que `worked`, sans les développer jour par jour). */
  readonly workedRanges?: readonly ClosedRange[];
  /** Jours fériés : comptent comme des fermetures de la journée entière. Appelée au plus une fois par année (mémorisée). */
  readonly holidays?: HolidaysOfYear;
}

export interface WorkCalendar {
  /** Une ou deux semaines ; chaque semaine : 7 masques (0 = lundi … 6 = dimanche), matin = 1, après-midi = 2. */
  readonly weeks: readonly (readonly number[])[];
  /** Numéro de jour du lundi d'ancrage (deux semaines), sinon `null`. */
  readonly anchor: number | null;
  /** Périodes de rythme rangées par début croissant, un seul rythme par début (CAL-r) ; vide : le rythme de base partout. */
  readonly periods: readonly { readonly from: number; readonly weeks: readonly (readonly number[])[]; readonly anchor: number | null }[];
  readonly closed: readonly { readonly from: number; readonly to: number; readonly bits: number }[];
  readonly worked: ReadonlyMap<number, number>;
  readonly workedRanges: readonly { readonly from: number; readonly to: number; readonly bits: number }[];
  /** Jours fériés d'une année, en numéros de jour (mémorisés), ou `null`. */
  readonly holidays: ((year: number) => ReadonlySet<number>) | null;
  /** Calendrier compté en demi-journées (`day-halves.ts`) : chaque jour de celui-ci y tient deux places. Jamais lu hors du calcul des dates. */
  readonly halfOf?: WorkCalendar;
  /** Jours où une tâche précise est arrêtée (`task-pauses.ts`) : fermés avant toute autre règle, même « travaillés quand même ». */
  readonly paused?: readonly { readonly from: number; readonly to: number }[];
  /** Le même calendrier sans ces arrêts. */
  readonly pausedOf?: WorkCalendar;
}

/** Date civile en numéro de jour, ou `RangeError` (forme, existence, 2000 à 2999). */
function toDay(iso: unknown, what = 'Date'): number {
  if (typeof iso !== 'string' || !isIsoDate(iso)) throw new RangeError(`${what} invalide : ${String(iso)}`);
  const n = dayNumber(iso);
  if (n < MIN_DAY || n > MAX_DAY) throw new RangeError(`${what} hors 2000 à 2999 : ${formatDateFr(iso)}`);
  return n;
}

/** 0 = lundi … 6 = dimanche (le jour 0 de l'époque, 1970-01-01, est un jeudi). */
function weekdayIndex(day: number): number {
  return (((day + 3) % 7) + 7) % 7;
}

function weekMask(week: readonly RhythmDay[]): number[] {
  if (!Array.isArray(week)) throw new RangeError('Semaine de rythme invalide');
  const masks = [0, 0, 0, 0, 0, 0, 0];
  for (const entry of week) {
    const day = typeof entry === 'number' ? entry : entry?.day;
    if (!Number.isInteger(day) || (day as number) < 1 || (day as number) > 7) throw new RangeError(`Jour de semaine hors 1 à 7 : ${String(day)}`);
    const bits = typeof entry === 'number' ? 3 : bitsOf(entry.part);
    masks[(day as number) - 1]! |= bits;
  }
  return masks;
}

/** Valide un rythme (base ou période) : une ou deux semaines, ancre d'un lundi pour deux semaines seulement. */
function buildRhythm(input: RhythmInput): { weeks: readonly (readonly number[])[]; anchor: number | null } {
  if (input.weekdays !== undefined && input.weeks !== undefined) throw new RangeError('Rythme donné deux fois : weekdays ou weeks, pas les deux');
  const source = input.weeks ?? (input.weekdays !== undefined ? [input.weekdays] : undefined);
  if (!source) throw new RangeError('Rythme absent : au moins un jour de travail par semaine');
  if (source.length < 1 || source.length > 2) throw new RangeError('Rythme d’une ou de deux semaines seulement');
  const weeks = source.map((w) => Object.freeze(weekMask(w)));
  if (!weeks.some((w) => w.some((m) => m !== 0))) throw new RangeError('Rythme vide : au moins un jour de travail par semaine');
  let anchor: number | null = null;
  if (weeks.length === 2) {
    if (input.anchor === undefined) throw new RangeError('Rythme de deux semaines : l’ancre (un lundi) est obligatoire');
    anchor = toDay(input.anchor, 'Ancre du rythme');
    if (weekdayIndex(anchor) !== 0) throw new RangeError(`L’ancre du rythme doit être un lundi : ${formatDateFr(input.anchor)}`);
  } else if (input.anchor !== undefined) {
    throw new RangeError('Rythme d’une semaine : pas d’ancre');
  }
  return { weeks: Object.freeze(weeks), anchor };
}

/**
 * Valide et fige un calendrier. Rythme vide, jour hors 1 à 7, partie inconnue, ancre absente (deux semaines), ancre qui n'est pas un
 * lundi, plus de deux semaines, intervalle à l'envers ou date impossible : `RangeError`.
 */
export function createWorkCalendar(input: WorkCalendarInput): WorkCalendar {
  if (input.weekdays !== undefined && input.weeks !== undefined) throw new RangeError('Rythme donné deux fois : weekdays ou weeks, pas les deux');
  const { weeks, anchor } = buildRhythm(input);
  const byStart = new Map<number, { from: number; weeks: readonly (readonly number[])[]; anchor: number | null }>();
  for (const p of input.periods ?? []) {
    if (typeof p?.from !== 'string' || !isIsoDate(p.from)) throw new RangeError(`Début de période de rythme invalide : ${String(p?.from)}`);
    // Début réel, jamais ramené à 2000 avant de ranger : deux débuts d'avant 2000 restent distincts (D-166) ; `maskAt` compare `from <= jour`,
    // donc une période commencée avant 2000 vaut dès le 2000-01-01.
    const from = dayNumber(p.from);
    byStart.set(from, { from, ...buildRhythm(p) });
  }
  const periods = [...byStart.values()].sort((a, b) => a.from - b.from).map((p) => Object.freeze(p));
  const closed = (input.closed ?? []).map((r) => {
    const from = toDay(r.from, 'Début de fermeture');
    const to = toDay(r.to, 'Fin de fermeture');
    if (to < from) throw new RangeError(`La fermeture finit avant son début : du ${formatDateFr(r.from)} au ${formatDateFr(r.to)}`);
    return Object.freeze({ from, to, bits: bitsOf(r.part) });
  });
  const worked = new Map<number, number>();
  for (const w of input.worked ?? []) {
    const day = typeof w === 'string' ? toDay(w, 'Jour travaillé') : toDay(w.day, 'Jour travaillé');
    worked.set(day, (worked.get(day) ?? 0) | (typeof w === 'string' ? 3 : bitsOf(w.part)));
  }
  const workedRanges = (input.workedRanges ?? []).map((r) => {
    const from = toDay(r.from, 'Début de période travaillée');
    const to = toDay(r.to, 'Fin de période travaillée');
    if (to < from) throw new RangeError(`La période travaillée finit avant son début : du ${formatDateFr(r.from)} au ${formatDateFr(r.to)}`);
    return Object.freeze({ from, to, bits: bitsOf(r.part) });
  });
  let holidays: WorkCalendar['holidays'] = null;
  if (input.holidays) {
    const provider = input.holidays;
    const memo = new Map<number, ReadonlySet<number>>();
    holidays = (year) => {
      let set = memo.get(year);
      if (!set) {
        set = new Set(provider(year).map((d) => toDay(d, 'Jour férié')));
        memo.set(year, set);
      }
      return set;
    };
  }
  return Object.freeze({ weeks: Object.freeze(weeks), anchor, periods: Object.freeze(periods), closed: Object.freeze(closed), worked, workedRanges: Object.freeze(workedRanges), holidays });
}

/** Masque des demi-journées travaillées (matin = 1, après-midi = 2). */
function maskAt(cal: WorkCalendar, day: number): number {
  if (cal.halfOf) return maskAt(cal.halfOf, MIN_DAY + Math.floor((day - MIN_DAY) / 2)) === 0 ? 0 : 3;
  if (cal.paused) for (const p of cal.paused) if (day >= p.from && day <= p.to) return 0;
  // Rythme en vigueur ce jour-là (CAL-r) : la dernière période commencée au plus tard ce jour, sinon le rythme de base.
  let weeks = cal.weeks;
  let anchor = cal.anchor;
  for (let i = cal.periods.length - 1; i >= 0; i -= 1) {
    const p = cal.periods[i]!;
    if (p.from <= day) {
      weeks = p.weeks;
      anchor = p.anchor;
      break;
    }
  }
  let week = weeks[0]!;
  if (anchor !== null) {
    const monday = day - weekdayIndex(day);
    const n = Math.floor((monday - anchor) / 7);
    week = weeks[((n % 2) + 2) % 2]!;
  }
  let mask = week[weekdayIndex(day)]!;
  let closedBits = 0;
  for (const r of cal.closed) if (day >= r.from && day <= r.to) closedBits |= r.bits;
  if (cal.holidays && cal.holidays(new Date(day * 86_400_000).getUTCFullYear()).has(day)) closedBits = 3;
  mask &= ~closedBits;
  let workedBits = cal.worked.get(day) ?? 0;
  for (const r of cal.workedRanges) if (day >= r.from && day <= r.to) workedBits |= r.bits;
  return mask | workedBits;
}

function workdayAt(cal: WorkCalendar, day: number): boolean {
  return maskAt(cal, day) !== 0;
}

/** Le jour `iso` est-il un jour de travail (au moins une demi-journée) ? */
export function isWorkday(cal: WorkCalendar, iso: string): boolean {
  return workdayAt(cal, toDay(iso));
}

/** Demi-journées travaillées du jour `iso`. */
export function workParts(cal: WorkCalendar, iso: string): { am: boolean; pm: boolean } {
  const mask = maskAt(cal, toDay(iso));
  return { am: (mask & 1) !== 0, pm: (mask & 2) !== 0 };
}

/** Poids du jour pour la charge : 1 (journée), 0,5 (une demi-journée) ou 0. Une alerte compte 1 dès qu'il y a une demi-journée. */
export function workWeight(cal: WorkCalendar, iso: string): 0 | 0.5 | 1 {
  const mask = maskAt(cal, toDay(iso));
  return mask === 3 ? 1 : mask === 0 ? 0 : 0.5;
}

/** Comptes d'une année : pour chaque jour depuis le 1er janvier, jours de travail et demi-journées travaillées jusqu'à ce jour compris. */
interface YearCount {
  readonly first: number;
  readonly days: Uint16Array;
  readonly halves: Uint16Array;
}
const DAY_MS = 86_400_000;
const yearOf = (day: number): number => new Date(day * DAY_MS).getUTCFullYear();
const firstDayOf = (year: number): number => Date.UTC(year, 0, 1) / DAY_MS;
/** Un calendrier ne change jamais une fois créé : ses comptes se gardent aussi longtemps que lui. */
const COUNTS = new WeakMap<WorkCalendar, Map<number, YearCount>>();
/** En dessous, parcourir les jours coûte moins que compter une année. */
const FEW_DAYS = 60;

function yearCount(cal: WorkCalendar, year: number): YearCount {
  let years = COUNTS.get(cal);
  if (!years) COUNTS.set(cal, (years = new Map()));
  let one = years.get(year);
  if (!one) {
    const first = firstDayOf(year);
    const size = firstDayOf(year + 1) - first;
    const days = new Uint16Array(size);
    const halves = new Uint16Array(size);
    for (let i = 0, d = 0, h = 0; i < size; i += 1) {
      const mask = maskAt(cal, first + i);
      if (mask !== 0) d += 1;
      h += mask === 3 ? 2 : mask === 0 ? 0 : 1;
      days[i] = d;
      halves[i] = h;
    }
    years.set(year, (one = { first, days, halves }));
  }
  return one;
}

/**
 * Jours de travail et demi-journées de `a` à `b`, bornes comprises. Une longue période se compte année par année, chaque année n'étant parcourue
 * qu'une fois (D-1321) : une seule date tapée en 2227 faisait parcourir deux cents ans de jours pour chaque tâche du planning.
 */
function countBetween(cal: WorkCalendar, a: number, b: number): { days: number; halves: number } {
  let days = 0;
  let halves = 0;
  if (b - a < FEW_DAYS) {
    for (let day = a; day <= b; day += 1) {
      const mask = maskAt(cal, day);
      if (mask !== 0) days += 1;
      halves += mask === 3 ? 2 : mask === 0 ? 0 : 1;
    }
    return { days, halves };
  }
  for (let year = yearOf(a), last = yearOf(b); year <= last; year += 1) {
    const one = yearCount(cal, year);
    const to = Math.min(b - one.first, one.days.length - 1);
    const before = a - one.first - 1;
    days += one.days[to]! - (before >= 0 ? one.days[before]! : 0);
    halves += one.halves[to]! - (before >= 0 ? one.halves[before]! : 0);
  }
  return { days, halves };
}

/** Somme des poids de `from` à `to`, bornes comprises (charge, D-136 Q6) ; 0 si `to` précède `from`. */
export function workWeightBetween(cal: WorkCalendar, from: string, to: string): number {
  return countBetween(cal, toDay(from), toDay(to)).halves / 2;
}

/** Nombre de jours de travail de `from` à `to`, bornes comprises ; 0 si `to` précède `from`. */
export function countWorkdays(cal: WorkCalendar, from: string, to: string): number {
  return countBetween(cal, toDay(from), toDay(to)).days;
}

/**
 * Jours de travail qui restent de `today` à `due`, le jour même et le jour d'échéance compris (D-132 (1)) ; 0 une fois
 * l'échéance passée. La règle « dans N jours ou moins » se déclenche quand ce nombre est ≤ N.
 */
export function workdaysLeft(cal: WorkCalendar, today: string, due: string): number {
  return countWorkdays(cal, today, due);
}

/** `from` s'il est un jour de travail, sinon le premier qui suit. Aucun jusqu'à 2999-12-31 : `RangeError`. */
export function workdayFrom(cal: WorkCalendar, from: string): string {
  return workdayAt(cal, toDay(from)) ? from : addWorkdays(cal, from, 1);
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

