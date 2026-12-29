/**
 * Agenda dans les deux sens (D-586) : dates et heures d'un événement, sans réseau. Deux heures écrites dans deux fuseaux se
 * comparent par leur instant ; un jour civil reste un jour, jamais converti. Les décalages viennent de la base des fuseaux du
 * poste (`Intl`), donc l'heure d'été n'est jamais calculée à la main.
 */
import { addDays, dayNumber, formatDateFr } from '../../domain/dates';
import { zoneOffsetMinutes } from '../ics';
import type { AgendaEvent, AgendaMoment } from './port';

/** Moment d'un objet de Project OS : un jour, ou des heures le même jour. */
export type AgendaWhen = { date: string } | { date: string; start: string; end: string; timeZone: string };

export const hasHours = (w: AgendaWhen): w is Extract<AgendaWhen, { start: string }> => 'start' in w;
export const isDay = (m: AgendaMoment): m is { date: string } => 'date' in m;

/**
 * Instant d'une heure civile. Heure qui n'existe pas (passage à l'heure d'été) : décalage d'avant le changement ; heure qui
 * existe deux fois (passage à l'heure d'hiver) : la seconde, celle de l'heure d'hiver.
 */
export const zonedInstant = (date: string, time: string, zone: string): number => instantWith(date, time, (at) => zoneOffsetMinutes(zone, at) * 60_000);

/** Même règle, pour un décalage (ms) donné par une fonction : fuseau décrit par un fichier (`file-zones.ts`). */
export function instantWith(date: string, time: string, offsetAt: (instant: number) => number): number {
  const wall = Date.parse(`${date}T${time}:00Z`);
  const first = offsetAt(wall);
  const at = wall - first;
  const second = offsetAt(at);
  if (second === first) return at;
  const again = wall - second;
  return offsetAt(again) === second ? again : wall - Math.min(first, second);
}

/** Jour et heure civils d'un instant dans un fuseau. */
export function civilOf(instant: number, zone: string): { date: string; time: string } {
  const iso = new Date(instant + zoneOffsetMinutes(zone, instant) * 60_000).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

export const momentInstant = (m: { dateTime: string; timeZone: string }): number => zonedInstant(m.dateTime.slice(0, 10), m.dateTime.slice(11, 16), m.timeZone);

/** Clé de comparaison : même jour, ou mêmes instants quel que soit le fuseau écrit. */
export function whenKey(w: AgendaWhen | null): string {
  if (!w) return '';
  return hasHours(w) ? `${zonedInstant(w.date, w.start, w.timeZone)}/${zonedInstant(w.date, w.end, w.timeZone)}` : w.date;
}

export function whenLabel(w: AgendaWhen | null, stationZone?: string): string {
  if (!w) return '';
  if (!hasHours(w)) return `${formatDateFr(w.date)}, journée entière`;
  const h = (t: string) => t.replace(':', ' h ');
  return `${formatDateFr(w.date)}, ${h(w.start)} – ${h(w.end)}${stationZone && stationZone !== w.timeZone ? ` (fuseau ${w.timeZone})` : ''}`;
}

/** Premier jour civil d'un événement, dans son fuseau. */
export const firstDay = (e: Pick<AgendaEvent, 'start'>): string => (isDay(e.start) ? e.start.date : e.start.dateTime.slice(0, 10));

/** Dernier jour civil touché : la fin d'une journée entière est exclusive, comme une fin à minuit. */
export function lastDay(e: Pick<AgendaEvent, 'start' | 'end'>): string {
  const first = firstDay(e);
  const end = isDay(e.end) ? e.end.date : e.end.dateTime.slice(0, 10);
  const exclusive = isDay(e.end) || e.end.dateTime.slice(11, 16) === '00:00';
  return exclusive && end > first ? addDays(end, -1) : end > first ? end : first;
}

/** Vrai si l'événement touche `[from, to[` (jours civils). */
export const touches = (e: Pick<AgendaEvent, 'start' | 'end'>, from: string, to: string): boolean => firstDay(e) < to && lastDay(e) >= from;

/**
 * Moment d'un événement tel qu'une **réunion** peut le porter : un jour, ou des heures le même jour, dans le premier fuseau de
 * `zones` où il tient sur une journée. `null` : l'événement passe minuit ou dure zéro minute.
 */
export function meetingWhen(e: Pick<AgendaEvent, 'start' | 'end'>, zones: readonly string[]): AgendaWhen | null {
  if (isDay(e.start) || isDay(e.end)) return { date: firstDay(e) };
  const [from, to] = [momentInstant(e.start), momentInstant(e.end)];
  for (const zone of [...zones, e.start.timeZone]) {
    const [a, b] = [civilOf(from, zone), civilOf(to, zone)];
    if (a.date === b.date && b.time > a.time) return { date: a.date, start: a.time, end: b.time, timeZone: zone };
  }
  return null;
}

/** Jour d'un événement tel qu'une **échéance** ou un **jalon** le porte : son dernier jour, lu dans le fuseau du poste. */
export function dayWhen(e: Pick<AgendaEvent, 'start' | 'end'>, stationZone: string): AgendaWhen {
  if (isDay(e.start) || isDay(e.end)) return { date: lastDay(e) };
  const [start, end] = [momentInstant(e.start), momentInstant(e.end)];
  return { date: civilOf(end > start ? end - 60_000 : start, stationZone).date };
}

export function shiftMoment(m: AgendaMoment, days: number): AgendaMoment {
  return isDay(m) ? { date: addDays(m.date, days) } : { ...m, dateTime: `${addDays(m.dateTime.slice(0, 10), days)}T${m.dateTime.slice(11, 16)}` };
}

export const daysBetween = (from: string, to: string): number => dayNumber(to) - dayNumber(from);

/** Début et fin écrits pour un moment : la fin d'une journée entière est le lendemain. */
export function momentsOf(w: AgendaWhen): { start: AgendaMoment; end: AgendaMoment } {
  if (!hasHours(w)) return { start: { date: w.date }, end: { date: addDays(w.date, 1) } };
  return { start: { dateTime: `${w.date}T${w.start}`, timeZone: w.timeZone }, end: { dateTime: `${w.date}T${w.end}`, timeZone: w.timeZone } };
}
