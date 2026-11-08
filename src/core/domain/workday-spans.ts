/**
 * Jours non travaillés d'une période et écarts en jours de travail (CAL-h, D-132 (2), D-136 Q1, Q2 (1), Q3 (1), Q6 (a), D-166, D-170, D-172, D-175) : noyau pur, sans horloge, sans
 * réseau. La logique d'un jour vient de `workdays.ts` (non modifié) ; ce fichier ne fait que la mettre en plages, par calendrier distinct.
 *
 * - `nonWorkingSpans` : les jours (ou demi-journées) non travaillés d'un calendrier, jours consécutifs de même partie fusionnés. Un jour hors de 2000 à 2999 n'est jamais
 *   grisé et rien ne lève d'exception.
 * - `planningSpan` : la période d'un élément au planning (début par les rôles début, date, échéance ; fin par échéance, date, début ; inversées, échangées).
 * - `planningDays` : pour chaque élément vivant et daté d'un Planning, le calendrier de sa personne responsable (`calendarFor` : la personne, sinon l'équipe, sinon lundi à
 *   vendredi) ; **un calcul par calendrier distinct**, jamais par ligne ; les plages d'un calendrier sont limitées à la réunion des périodes de ses lignes.
 * - `reducePlanningDays` : la même réponse restreinte aux éléments qu'un compte lit — **identique** à `planningDays` calculé sur ces seuls éléments (filtre d'accès, D-60 (14)).
 * - `workdayGap` : l'écart entre deux dates en jours de travail (les écarts des références, UC-19) ; une demi-journée compte 1, comme « en retard de N jours ».
 */
import type { PlanningCalendar, PlanningCalendarKey, PlanningDays, PlanningRow } from '../contracts/api/planning';
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { assigneeOf } from '../reminders/compute';
import { dayNumber, fromDayNumber, isIsoDate } from './dates';
import { findType, roleDate } from './method-model';
import { calendarFor, normalizeName, type WorkcalCalendars } from './workcal-resolve';
import { MAX_DATE, MIN_DATE, countWorkdays, workParts, type WorkCalendar } from './workdays';

/** Fenêtre au plus de 1 200 jours (l'échelle « par jour » dessine au plus 1 153 jours) : le contrat refuse avant. */
export const PLANNING_MAX_DAYS = 1200;

const MIN_DAY = dayNumber(MIN_DATE);
const MAX_DAY = dayNumber(MAX_DATE);

/** Partie non travaillée d'un jour : toute la journée, le matin seulement, l'après-midi seulement. */
export type OffPart = 'day' | 'am' | 'pm';
export interface OffSpan {
  from: string;
  to: string;
  part: OffPart;
}

/** Partie non travaillée du jour `n` (numéro de jour) : `null` s'il se travaille en entier, ou s'il est hors de 2000 à 2999 (jamais grisé). */
export function offPartOf(cal: WorkCalendar, n: number): OffPart | null {
  if (n < MIN_DAY || n > MAX_DAY) return null;
  const { am, pm } = workParts(cal, fromDayNumber(n));
  return !am && !pm ? 'day' : !am ? 'am' : !pm ? 'pm' : null;
}

/** Fusionne des jours (numéros, croissants) en plages : consécutifs et de même partie. */
function fuse(days: readonly { n: number; part: OffPart }[]): OffSpan[] {
  const out: { a: number; b: number; part: OffPart }[] = [];
  for (const d of days) {
    const last = out[out.length - 1];
    if (last && last.part === d.part && last.b + 1 === d.n) last.b = d.n;
    else out.push({ a: d.n, b: d.n, part: d.part });
  }
  return out.map((r) => ({ from: fromDayNumber(r.a), to: fromDayNumber(r.b), part: r.part }));
}

/** Jours non travaillés de `from` à `to` (bornes comprises) pour le calendrier `cal`, jours consécutifs de même partie fusionnés. */
export function nonWorkingSpans(cal: WorkCalendar, from: string, to: string): OffSpan[] {
  if (!isIsoDate(from) || !isIsoDate(to)) return [];
  const a = Math.max(MIN_DAY, dayNumber(from));
  const b = Math.min(MAX_DAY, dayNumber(to));
  const days: { n: number; part: OffPart }[] = [];
  for (let n = a; n <= b; n += 1) {
    const part = offPartOf(cal, n);
    if (part) days.push({ n, part });
  }
  return fuse(days);
}

/** Période d'un élément au planning : même règle que la vue (`TimelineView`) ; `null` sans date. */
export function planningSpan(def: MethodDefinition, item: Item): { start: string; end: string } | null {
  const type = findType(def, item.typeKey);
  const start = roleDate(type, item.fields, 'start', 'date', 'due');
  const end = roleDate(type, item.fields, 'due', 'date', 'start');
  if (!start || !end) return null;
  return start <= end ? { start, end } : { start: end, end: start };
}

const keyString = (k: PlanningCalendarKey): string => (k.kind === 'team' ? 'team' : `person:${k.name}`);
export const sameCalendarKey = (a: PlanningCalendarKey, b: PlanningCalendarKey): boolean => keyString(a) === keyString(b);

/** Réunion d'intervalles de numéros de jour, adjacents fusionnés. */
function unionOf(intervals: readonly (readonly [number, number])[]): [number, number][] {
  const sorted = [...intervals].sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const out: [number, number][] = [];
  for (const [a, b] of sorted) {
    const last = out[out.length - 1];
    if (last && a <= last[1] + 1) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

const orderCalendars = (calendars: PlanningCalendar[]): PlanningCalendar[] =>
  calendars.sort((x, y) => {
    if (x.key.kind !== y.key.kind) return x.key.kind === 'team' ? -1 : 1;
    const a = x.key.kind === 'person' ? x.key.name : '';
    const b = y.key.kind === 'person' ? y.key.name : '';
    return a < b ? -1 : a > b ? 1 : 0;
  });

export interface PlanningDaysInput {
  calendars: WorkcalCalendars;
  def: MethodDefinition;
  items: readonly Item[];
  /** Types de la vue Planning : seuls leurs éléments sont lus. */
  typeKeys: readonly string[];
  from: string;
  to: string;
}

/**
 * Jours non travaillés des responsables des éléments d'un Planning, dans la fenêtre `from`–`to`. Fenêtre invalide ou de plus de 1 200 jours : `RangeError` (le contrat
 * refuse avant). Un calendrier par personne dont les jours sont notés, un seul pour l'équipe (éléments sans responsable, ou responsable sans jours notés).
 */
export function planningDays(a: PlanningDaysInput): Omit<PlanningDays, 'projectId'> {
  if (!isIsoDate(a.from) || !isIsoDate(a.to)) throw new RangeError('Fenêtre du planning invalide.');
  const span = dayNumber(a.to) - dayNumber(a.from) + 1;
  if (span < 1 || span > PLANNING_MAX_DAYS) throw new RangeError(`Fenêtre du planning de ${span} jours : de 1 à ${PLANNING_MAX_DAYS} jours.`);
  const resolved = new Map<string, { key: PlanningCalendarKey; origin: PlanningCalendar['origin']; calendar: WorkCalendar }>();
  const resolve = (name: string) => {
    const known = resolved.get(name);
    if (known) return known;
    const r = calendarFor(name === '' ? null : name, a.calendars, { asOf: a.from });
    const entry = { key: (r.person !== null ? { kind: 'person', name: r.person } : { kind: 'team' }) as PlanningCalendarKey, origin: r.origin, calendar: r.calendar };
    resolved.set(name, entry);
    return entry;
  };
  const rows: PlanningRow[] = [];
  const groups = new Map<string, { key: PlanningCalendarKey; origin: PlanningCalendar['origin']; calendar: WorkCalendar; intervals: [number, number][] }>();
  for (const item of a.items) {
    if (item.deletedAt || !a.typeKeys.includes(item.typeKey)) continue;
    const period = planningSpan(a.def, item);
    if (!period) continue;
    const start = period.start < a.from ? a.from : period.start;
    const end = period.end > a.to ? a.to : period.end;
    if (start > end) continue;
    const written = assigneeOf(a.def, item);
    const name = normalizeName(written);
    const found = resolve(name);
    const id = keyString(found.key);
    let group = groups.get(id);
    if (!group) {
      group = { ...found, intervals: [] };
      groups.set(id, group);
    }
    group.intervals.push([dayNumber(start), dayNumber(end)]);
    rows.push({ itemId: item.id, calendar: found.key, assignee: name === '' ? null : name, from: start, to: end });
  }
  const calendars: PlanningCalendar[] = [...groups.values()].map((g) => {
    const days: { n: number; part: OffPart }[] = [];
    for (const [x, y] of unionOf(g.intervals)) {
      for (let n = x; n <= y; n += 1) {
        const part = offPartOf(g.calendar, n);
        if (part) days.push({ n, part });
      }
    }
    return { key: g.key, origin: g.origin, off: fuse(days) };
  });
  return { from: a.from, to: a.to, calendars: orderCalendars(calendars), rows };
}

/**
 * La réponse restreinte aux éléments que `readable` laisse passer : lignes gardées, calendrier sans ligne gardée retiré, plages ramenées à la réunion des périodes des
 * lignes gardées. **Identique** à `planningDays` calculé sur ces seuls éléments (mêmes calendriers, aucune autre valeur).
 */
export function reducePlanningDays<D extends Omit<PlanningDays, 'projectId'>>(days: D, readable: (itemId: string) => boolean): D {
  const rows = days.rows.filter((r) => readable(r.itemId));
  const intervals = new Map<string, [number, number][]>();
  for (const r of rows) {
    const id = keyString(r.calendar);
    const list = intervals.get(id) ?? [];
    list.push([dayNumber(r.from), dayNumber(r.to)]);
    intervals.set(id, list);
  }
  const calendars: PlanningCalendar[] = [];
  for (const c of days.calendars) {
    const kept = intervals.get(keyString(c.key));
    if (!kept) continue;
    const union = unionOf(kept);
    const inside = (n: number) => union.some(([x, y]) => n >= x && n <= y);
    const parts: { n: number; part: OffPart }[] = [];
    for (const s of c.off) for (let n = dayNumber(s.from); n <= dayNumber(s.to); n += 1) if (inside(n)) parts.push({ n, part: s.part });
    calendars.push({ key: c.key, origin: c.origin, off: fuse(parts) });
  }
  return { ...days, calendars, rows };
}

export interface BarDays {
  key: PlanningCalendarKey;
  origin: PlanningCalendar['origin'];
  assignee: string | null;
  /** Plages non travaillées pendant la période de l'élément (coupées à cette période). */
  off: OffSpan[];
  from: string;
  to: string;
}

/** Ce que la réponse du serveur dit d'un élément : l'origine de ses jours et les plages de sa période ; `null` si l'élément n'y figure pas. */
export function barDays(days: Pick<PlanningDays, 'calendars' | 'rows'>, itemId: string): BarDays | null {
  const row = days.rows.find((r) => r.itemId === itemId);
  if (!row) return null;
  const calendar = days.calendars.find((c) => sameCalendarKey(c.key, row.calendar));
  if (!calendar) return null;
  const off = calendar.off.flatMap((s) => (s.to < row.from || s.from > row.to ? [] : [{ from: s.from < row.from ? row.from : s.from, to: s.to > row.to ? row.to : s.to, part: s.part }]));
  return { key: row.calendar, origin: calendar.origin, assignee: row.assignee, off, from: row.from, to: row.to };
}

/**
 * Écart de `to` par rapport à `from` en jours de travail : le nombre de jours de travail de l'intervalle ]`from`, `to`], `from` exclu ; négatif dans l'autre sens (l'écart
 * inverse est exactement l'opposé). Une demi-journée compte 1. Date invalide ou hors de 2000 à 2999 : `undefined` (la ligne reste en jours du calendrier).
 */
export function workdayGap(cal: WorkCalendar, from: string, to: string): number | undefined {
  if (!isIsoDate(from) || !isIsoDate(to) || from < MIN_DATE || from > MAX_DATE || to < MIN_DATE || to > MAX_DATE) return undefined;
  if (from === to) return 0;
  try {
    if (to > from) return countWorkdays(cal, fromDayNumber(dayNumber(from) + 1), to);
    return -countWorkdays(cal, fromDayNumber(dayNumber(to) + 1), from) || 0;
  } catch {
    return undefined;
  }
}
