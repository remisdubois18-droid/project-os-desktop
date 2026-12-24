/**
 * Dates d'une échéance qui se répète (T11b, UC-16, UC-37) : règles **pures**, en dates civiles AAAA-MM-JJ. Aucun fuseau, aucun changement
 * d'heure, aucune lecture du jour courant (`today` est toujours un paramètre), aucune dépendance au jour de la semaine du poste.
 *
 * Mois : le **jour d'ancrage** (1 à 31) est gardé, jamais dérivé du résultat précédent : le 31 janvier + 1 mois donne le 28 ou le 29 février,
 * puis le 31 mars. Une année suit la même règle (29 février). Jours et semaines : addition de jours entiers. Normaliser une règle deux fois donne la même règle (idempotence).
 * Ce fichier n'importe que le noyau.
 */
import { addDays, dayNumber, fromDayNumber, isIsoDate } from './dates';
import { redateScheduling, type TaskScheduling } from './task-constraint';
import { addWorkdays, MAX_DATE, MIN_DATE, type WorkCalendar } from './workdays';

/**
 * Unités d'une cadence (CAL-l, D-183 (1)) : `day`, `week`, `month` comptent en jours du calendrier ; `workday` (« tous les N jours de travail ») compte les jours de
 * travail d'un calendrier fourni, chaque date venant N jours de travail après la précédente. Les fonctions du calendrier ci-dessous ne comptent JAMAIS `workday`
 * en jours du calendrier : elles rendent `null`, `-1` ou `false`, sans repli silencieux.
 * D-564 : `year` ; `weekdays` (« toutes les N semaines, les lundi et jeudi ») ; `monthday` (« tous les N mois, le 2e mardi »). Ces deux dernières rangent leurs
 * jours dans `anchorDay` (voir `weekdayMask` et `nthCode`) : ni colonne ni clé nouvelle.
 */
export const REPEAT_UNITS = ['day', 'workday', 'week', 'weekdays', 'month', 'monthday', 'year'] as const;
export type RepeatUnit = (typeof REPEAT_UNITS)[number];
export type RepeatMode = 'calendar' | 'workday';

/** Façon de compter d'une unité (CAL-l, D-184 QL-3) ; `switch` exhaustif : toute unité neuve doit choisir. */
export function repeatModeOf(unit: RepeatUnit): RepeatMode {
  switch (unit) {
    case 'day':
    case 'week':
    case 'month':
    case 'year':
    case 'weekdays':
    case 'monthday':
      return 'calendar';
    case 'workday':
      return 'workday';
  }
}
export const REPEAT_EVERY_MAX = 365;
/** Garde-fou de calcul : nombre de périodes au plus franchies d'un coup (30 ans de jours). */
const STEPS_MAX = 11_000;

export interface RepeatRule {
  unit: RepeatUnit;
  /** Tous les `every` jours, semaines ou mois (1 à 365). */
  every: number;
  /**
   * `month`, `year` : jour du mois gardé (1 à 31). `weekdays` : jours choisis (`weekdayMask`, 1 à 127). `monthday` : rang et jour de la
   * semaine (`nthCode`, 11 à 57). Sans effet pour les autres (jour du mois gardé tel quel).
   */
  anchorDay: number;
}

export type RuleCheck = { ok: true; value: RepeatRule } | { ok: false; message: string };

export const RULE_UNIT_MESSAGE = 'Choisissez « jours », « jours de travail », « semaines », « mois » ou « années ».';
export const RULE_EVERY_MESSAGE = `Le nombre de jours, de jours de travail, de semaines ou de mois va de 1 à ${REPEAT_EVERY_MAX}.`;
export const WORKDAY_BOUNDS_MESSAGE = 'Pour compter en jours de travail, la date va du 1er janvier 2000 au 31 décembre 2999.';
export const WORKDAY_NONE_MESSAGE = 'Aucun jour de travail ne se trouve avant l’an 2999 : la date suivante ne peut pas être comptée.';
export const WORKDAY_TOO_MANY_MESSAGE = 'Trop de dates à compter en jours de travail : la répétition n’est pas exécutée.';
export const RULE_ANCHOR_MESSAGE = 'Le jour du mois va de 1 à 31.';
export const RULE_WEEKDAYS_MESSAGE = 'Choisissez au moins un jour de la semaine.';
export const RULE_NTH_MESSAGE = 'Choisissez un rang et un jour de la semaine, par exemple le 2e mardi.';
export const RULE_SHAPE_MESSAGE = 'Cette répétition est mal formée.';

/** Valide une règle reçue : clé inconnue, unité inconnue, nombre non entier ou hors bornes → refusée (jamais corrigée en silence). */
export function validateRule(raw: unknown): RuleCheck {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false, message: RULE_SHAPE_MESSAGE };
  const o = raw as Record<string, unknown>;
  const keys = Object.keys(o);
  if (keys.length !== 3 || !['unit', 'every', 'anchorDay'].every((k) => keys.includes(k))) return { ok: false, message: RULE_SHAPE_MESSAGE };
  if (!(REPEAT_UNITS as readonly unknown[]).includes(o.unit)) return { ok: false, message: RULE_UNIT_MESSAGE };
  if (typeof o.every !== 'number' || !Number.isInteger(o.every) || o.every < 1 || o.every > REPEAT_EVERY_MAX) return { ok: false, message: RULE_EVERY_MESSAGE };
  const anchor = o.anchorDay;
  const whole = typeof anchor === 'number' && Number.isInteger(anchor);
  if (o.unit === 'weekdays') {
    if (!whole || anchor < 1 || anchor > 127) return { ok: false, message: RULE_WEEKDAYS_MESSAGE };
  } else if (o.unit === 'monthday') {
    if (!whole || nthOf(anchor) === null) return { ok: false, message: RULE_NTH_MESSAGE };
  } else if (!whole || anchor < 1 || anchor > 31) return { ok: false, message: RULE_ANCHOR_MESSAGE };
  return { ok: true, value: { unit: o.unit as RepeatUnit, every: o.every, anchorDay: anchor } };
}

/** Règle lue en base : `null` si discordante (jamais d'exception). */
export function readRule(unit: unknown, every: unknown, anchorDay: unknown): RepeatRule | null {
  const r = validateRule({ unit, every, anchorDay });
  return r.ok ? r.value : null;
}

/* ------------------------------------------------------------------------------------------------ Jours de la semaine (D-564) */

/** Jour de la semaine d'une date : 0 lundi … 6 dimanche (le 1er janvier 1970 était un jeudi). */
export const weekdayOf = (iso: string): number => (((dayNumber(iso) + 3) % 7) + 7) % 7;
/** Jours choisis (0 lundi … 6 dimanche) en un nombre de 1 à 127 ; 0 : aucun jour. */
export const weekdayMask = (days: readonly number[]): number => days.reduce((m, d) => m | (1 << d), 0);
export const weekdaysOf = (mask: number): number[] => [0, 1, 2, 3, 4, 5, 6].filter((d) => (mask & (1 << d)) !== 0);
/** Rang 1 à 4, 5 : le dernier du mois. */
export interface NthWeekday {
  nth: number;
  weekday: number;
}
export const nthCode = ({ nth, weekday }: NthWeekday): number => nth * 10 + weekday + 1;
export function nthOf(code: number): NthWeekday | null {
  const nth = Math.floor(code / 10);
  const weekday = (code % 10) - 1;
  return nth >= 1 && nth <= 5 && weekday >= 0 && weekday <= 6 ? { nth, weekday } : null;
}
/** Rang d'une date dans son mois : la 5e semaine se lit « le dernier ». */
export const nthOfDate = (iso: string): NthWeekday => ({ nth: Math.min(5, Math.ceil(Number(iso.slice(8, 10)) / 7)), weekday: weekdayOf(iso) });

/** `k`e date choisie après `from` ; une semaine sur `every`, comptée depuis la semaine de `from` (elle commence le lundi). */
function weekdaysLater(from: string, every: number, mask: number, k: number): string {
  const days = weekdaysOf(mask);
  const today = weekdayOf(from);
  const at = days.filter((d) => d <= today).length + k - 1;
  return addDays(from, Math.floor(at / days.length) * every * 7 + days[at % days.length]! - today);
}

/** `k`e mois après `from` au rang voulu ; un mois dont la date est encore à venir compte. */
function monthdaysLater(from: string, every: number, code: number, k: number): string {
  const { nth, weekday } = nthOf(code)!;
  const inMonth = (months: number): string => {
    const first = monthsLater(from, months, 1);
    const day = 1 + ((weekday - weekdayOf(first) + 7) % 7) + (nth - 1) * 7;
    const last = daysInMonth(Number(first.slice(0, 4)), Number(first.slice(5, 7)) - 1);
    return addDays(first, (day > last ? day - 7 : day) - 1);
  };
  return inMonth((inMonth(0) > from ? k - 1 : k) * every);
}

const daysInMonth = (year: number, month0: number): number => new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();

function monthsLater(day: string, months: number, anchorDay: number): string {
  const y = Number(day.slice(0, 4));
  const m0 = Number(day.slice(5, 7)) - 1;
  const total = y * 12 + m0 + months;
  const ny = Math.floor(total / 12);
  const nm0 = total - ny * 12;
  const d = Math.min(anchorDay, daysInMonth(ny, nm0));
  return `${String(ny).padStart(4, '0')}-${String(nm0 + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Date `k` périodes après `from` (k ≥ 1), le jour d'ancrage étant gardé pour les mois. */
function periodsLater(rule: RepeatRule, from: string, k: number): string {
  switch (rule.unit) {
    case 'month':
      return monthsLater(from, rule.every * k, rule.anchorDay);
    case 'year':
      return monthsLater(from, rule.every * k * 12, rule.anchorDay);
    case 'weekdays':
      return weekdaysLater(from, rule.every, rule.anchorDay, k);
    case 'monthday':
      return monthdaysLater(from, rule.every, rule.anchorDay, k);
    case 'week':
      return addDays(from, rule.every * k * 7);
    case 'day':
      return addDays(from, rule.every * k);
    case 'workday':
      // Jamais atteint : chaque fonction exportée ci-dessous refuse `workday` avant d'appeler celle-ci (aucun calendrier n'est connu ici).
      throw new RangeError('Une cadence en jours de travail ne se compte pas en jours du calendrier.');
  }
}

const calendarOnly = (rule: RepeatRule): boolean => rule.unit !== 'workday';

/** La date qui suit `from` d'une période. `null` : `from` n'est pas une date valide. */
export function nextOccurrence(rule: RepeatRule, from: string): string | null {
  return calendarOnly(rule) && isIsoDate(from) ? periodsLater(rule, from, 1) : null;
}

/** Première date de la cadence (partant de `from`) qui est `day` ou après. `null` : date invalide, ou trop loin (garde-fou). */
export function firstOnOrAfter(rule: RepeatRule, from: string, day: string): string | null {
  if (!calendarOnly(rule) || !isIsoDate(from) || !isIsoDate(day)) return null;
  if (from >= day) return from;
  let lo = 1;
  // Recherche : la plus petite k telle que periodsLater(k) >= day (la suite est croissante).
  let hi = 1;
  while (periodsLater(rule, from, hi) < day) {
    lo = hi;
    hi *= 2;
    if (hi > STEPS_MAX) return null;
  }
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (periodsLater(rule, from, mid) >= day) hi = mid;
    else lo = mid + 1;
  }
  return periodsLater(rule, from, lo);
}

export interface Advanced {
  due: string;
  /** `null` : la carte n'avait pas de début. */
  start: string | null;
  /** Périodes sautées parce que la carte était en retard de plusieurs périodes (0 : la date suivante directement). */
  skipped: number;
}

/**
 * Échéance suivante d'une carte cochée « Terminé ». Le calcul part de l'**ancienne échéance** (pas du jour où l'on coche) et saute jusqu'à la
 * première date qui n'est pas passée (`>= today`) quand on est en retard de plusieurs périodes. Le début garde le même écart avec l'échéance.
 * Échéance vide ou invalide : `null` (aucune répétition).
 */
export function advanceDates(rule: RepeatRule, due: string | null, start: string | null, today: string): Advanced | null {
  if (!calendarOnly(rule) || due === null || !isIsoDate(due) || !isIsoDate(today)) return null;
  const first = periodsLater(rule, due, 1);
  const next = firstOnOrAfter(rule, due, today > first ? today : first);
  if (next === null) return null;
  let skipped = 0;
  if (next > first) {
    // Nombre de périodes franchies au-delà de la première : borne par dichotomie (même suite croissante).
    let lo = 1;
    let hi = 1;
    while (periodsLater(rule, due, hi) < next) {
      lo = hi;
      hi *= 2;
    }
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (periodsLater(rule, due, mid) >= next) hi = mid;
      else lo = mid + 1;
    }
    skipped = lo - 1;
  }
  const gap = start !== null && isIsoDate(start) ? dayNumber(due) - dayNumber(start) : null;
  return { due: next, start: gap === null ? null : fromDayNumber(dayNumber(next) - gap), skipped };
}

/** Contrainte de date et date limite (D-555) de l'occurrence suivante : même écart avec l'échéance, en jours du calendrier, comme le début. */
export const advanceScheduling = (s: TaskScheduling, due: string, next: string): TaskScheduling => redateScheduling(s, (iso) => addDays(iso, dayNumber(next) - dayNumber(due)));

/** Jour du mois d'une date valide (1 à 31), ou `null`. */
export const dayOfMonth = (iso: string | null): number | null => (iso !== null && isIsoDate(iso) ? Number(iso.slice(8, 10)) : null);

/** Champ qui porte l'échéance d'un type (rôle `due`, sinon `date`) et celui du début (rôle `start`) ; `null` : le type n'en déclare pas. */
export function dueKeyOf(type: { roles?: { due?: string | undefined; date?: string | undefined } | undefined } | undefined): string | null {
  return type?.roles?.due ?? type?.roles?.date ?? null;
}
export const startKeyOf = (type: { roles?: { start?: string | undefined } | undefined } | undefined): string | null => type?.roles?.start ?? null;

/* ------------------------------------------------------------------------------------------------ Suite de dates indexée (T11c) */

/** La date de rang `k` (k ≥ 0) d'une suite qui commence à `from` : le rang 0 est `from` lui-même. */
export function occurrenceAt(rule: RepeatRule, from: string, k: number): string {
  return k <= 0 || !calendarOnly(rule) ? from : periodsLater(rule, from, k);
}

/**
 * Plus grand rang `k ≥ 0` tel que la date de rang `k` est `day` ou avant ; `-1` si `from` est après `day`, ou si `from`/`day` est invalide, ou si
 * la suite est trop longue (garde-fou de calcul : 30 ans de jours).
 */
export function lastIndexOnOrBefore(rule: RepeatRule, from: string, day: string): number {
  if (!calendarOnly(rule) || !isIsoDate(from) || !isIsoDate(day) || from > day) return -1;
  let lo = 0;
  let hi = 1;
  while (periodsLater(rule, from, hi) <= day) {
    lo = hi;
    hi *= 2;
    if (hi > STEPS_MAX) return -1;
  }
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (periodsLater(rule, from, mid) <= day) lo = mid;
    else hi = mid;
  }
  return lo;
}

/** La date `day` est-elle une date de la suite qui commence à `from` ? */
export function isOnSequence(rule: RepeatRule, from: string, day: string): boolean {
  const k = lastIndexOnOrBefore(rule, from, day);
  return k >= 0 && occurrenceAt(rule, from, k) === day;
}


/* ------------------------------------------------------------------------------------------------ Jours de travail (CAL-l) */

/** Date de la suite en jours de travail : `from` est dans 2000–2999 et le calendrier est connu. */
const inWorkdayBounds = (day: string): boolean => isIsoDate(day) && day >= MIN_DATE && day <= MAX_DATE;

/**
 * La date N jours de travail après `from` (`from` exclu ; une demi-journée compte 1, comme `addWorkdays`). `null` : `from` invalide ou hors de 2000–2999, ou moins de
 * `every` jours de travail avant 2999-12-31. Ne lève jamais.
 */
export function nextWorkdayOccurrence(cal: WorkCalendar, every: number, from: string): string | null {
  if (!inWorkdayBounds(from) || !Number.isInteger(every) || every < 1) return null;
  try {
    return addWorkdays(cal, from, every);
  } catch {
    return null;
  }
}

export type WorkdayAdvance = { ok: true; due: string; start: string | null; skipped: number } | { ok: false; why: string };

/**
 * Échéance suivante d'une échéance qui se répète « tous les N jours de travail » (même sens que `advanceDates`) : N jours de travail après l'ancienne échéance,
 * puis on saute jusqu'à la première date qui n'est pas passée (`>= today`) ; `skipped` périodes ont été franchies au-delà de la première. Le début garde le même
 * écart, en jours du calendrier, avec l'échéance. Ne lève jamais : hors bornes, sans jour de travail avant 2999 ou garde-fou de 11 000 dates → `{ ok: false, why }`.
 */
export function advanceWorkdayDates(cal: WorkCalendar, every: number, due: string | null, start: string | null, today: string): WorkdayAdvance {
  if (due === null || !inWorkdayBounds(due) || !isIsoDate(today)) return { ok: false, why: WORKDAY_BOUNDS_MESSAGE };
  let current = due;
  let steps = 0;
  for (;;) {
    const next = nextWorkdayOccurrence(cal, every, current);
    if (next === null) return { ok: false, why: WORKDAY_NONE_MESSAGE };
    steps += 1;
    if (next >= today) {
      const gap = start !== null && isIsoDate(start) ? dayNumber(due) - dayNumber(start) : null;
      return { ok: true, due: next, start: gap === null ? null : fromDayNumber(dayNumber(next) - gap), skipped: steps - 1 };
    }
    if (steps >= STEPS_MAX) return { ok: false, why: WORKDAY_TOO_MANY_MESSAGE };
    current = next;
  }
}

export { STEPS_MAX as WORKDAY_STEPS_MAX };
