/**
 * Dates d'une échéance qui se répète (T11b, UC-16, UC-37) : règles **pures**, en dates civiles AAAA-MM-JJ. Aucun fuseau, aucun changement
 * d'heure, aucune lecture du jour courant (`today` est toujours un paramètre), aucune dépendance au jour de la semaine du poste.
 *
 * Mois : le **jour d'ancrage** (1 à 31) est gardé, jamais dérivé du résultat précédent : le 31 janvier + 1 mois donne le 28 ou le 29 février,
 * puis le 31 mars. Jours et semaines : addition de jours entiers. Normaliser une règle deux fois donne la même règle (idempotence).
 * Ce fichier n'importe que le noyau (`dates`).
 */
import { addDays, dayNumber, fromDayNumber, isIsoDate } from './dates';

export const REPEAT_UNITS = ['day', 'week', 'month'] as const;
export type RepeatUnit = (typeof REPEAT_UNITS)[number];
export const REPEAT_EVERY_MAX = 365;
/** Garde-fou de calcul : nombre de périodes au plus franchies d'un coup (30 ans de jours). */
const STEPS_MAX = 11_000;

export interface RepeatRule {
  unit: RepeatUnit;
  /** Tous les `every` jours, semaines ou mois (1 à 365). */
  every: number;
  /** Jour du mois gardé pour les mois (1 à 31) ; sans effet pour les jours et les semaines (gardé tel quel). */
  anchorDay: number;
}

export type RuleCheck = { ok: true; value: RepeatRule } | { ok: false; message: string };

export const RULE_UNIT_MESSAGE = 'Choisissez « jours », « semaines » ou « mois ».';
export const RULE_EVERY_MESSAGE = `Le nombre de jours, de semaines ou de mois va de 1 à ${REPEAT_EVERY_MAX}.`;
export const RULE_ANCHOR_MESSAGE = 'Le jour du mois va de 1 à 31.';
export const RULE_SHAPE_MESSAGE = 'Cette répétition est mal formée.';

/** Valide une règle reçue : clé inconnue, unité inconnue, nombre non entier ou hors bornes → refusée (jamais corrigée en silence). */
export function validateRule(raw: unknown): RuleCheck {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false, message: RULE_SHAPE_MESSAGE };
  const o = raw as Record<string, unknown>;
  const keys = Object.keys(o);
  if (keys.length !== 3 || !['unit', 'every', 'anchorDay'].every((k) => keys.includes(k))) return { ok: false, message: RULE_SHAPE_MESSAGE };
  if (!(REPEAT_UNITS as readonly unknown[]).includes(o.unit)) return { ok: false, message: RULE_UNIT_MESSAGE };
  if (typeof o.every !== 'number' || !Number.isInteger(o.every) || o.every < 1 || o.every > REPEAT_EVERY_MAX) return { ok: false, message: RULE_EVERY_MESSAGE };
  if (typeof o.anchorDay !== 'number' || !Number.isInteger(o.anchorDay) || o.anchorDay < 1 || o.anchorDay > 31) return { ok: false, message: RULE_ANCHOR_MESSAGE };
  return { ok: true, value: { unit: o.unit as RepeatUnit, every: o.every, anchorDay: o.anchorDay } };
}

/** Règle lue en base : `null` si discordante (jamais d'exception). */
export function readRule(unit: unknown, every: unknown, anchorDay: unknown): RepeatRule | null {
  const r = validateRule({ unit, every, anchorDay });
  return r.ok ? r.value : null;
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
  if (rule.unit === 'month') return monthsLater(from, rule.every * k, rule.anchorDay);
  return addDays(from, rule.every * k * (rule.unit === 'week' ? 7 : 1));
}

/** La date qui suit `from` d'une période. `null` : `from` n'est pas une date valide. */
export function nextOccurrence(rule: RepeatRule, from: string): string | null {
  return isIsoDate(from) ? periodsLater(rule, from, 1) : null;
}

/** Première date de la cadence (partant de `from`) qui est `day` ou après. `null` : date invalide, ou trop loin (garde-fou). */
export function firstOnOrAfter(rule: RepeatRule, from: string, day: string): string | null {
  if (!isIsoDate(from) || !isIsoDate(day)) return null;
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
  if (due === null || !isIsoDate(due) || !isIsoDate(today)) return null;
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
  return k <= 0 ? from : periodsLater(rule, from, k);
}

/**
 * Plus grand rang `k ≥ 0` tel que la date de rang `k` est `day` ou avant ; `-1` si `from` est après `day`, ou si `from`/`day` est invalide, ou si
 * la suite est trop longue (garde-fou de calcul : 30 ans de jours).
 */
export function lastIndexOnOrBefore(rule: RepeatRule, from: string, day: string): number {
  if (!isIsoDate(from) || !isIsoDate(day) || from > day) return -1;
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
