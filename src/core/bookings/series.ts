/**
 * Réservations qui se répètent (D-820) et qui suivent leur réunion (D-821). Règles pures. Une réservation répétée reste une réservation ordinaire :
 * la série n'est qu'un lien entre elles.
 */
import type { MeetingHours } from '../contracts/api/meetings';
import { addDays, dayNumber } from '../domain/dates';
import type { WorkCalendar } from '../domain/workdays';
import { seriesDates, SERIES_MAX } from '../meetings/recurrence';
import { dayOf, isWholeDays, lastDayOf, overlaps, spanProblem, timeOf, type Span } from './index';

/** Réservations faites en une fois, au plus : autant que de réunions dans une série. */
export const BOOKING_SERIES_MAX = SERIES_MAX;

const shiftDays = (s: Span, days: number): Span => ({ startAt: `${addDays(dayOf(s.startAt), days)}T${timeOf(s.startAt)}`, endAt: `${addDays(dayOf(s.endAt), days)}T${timeOf(s.endAt)}` });

export const BOOKING_RHYTHMS = [
  { key: 'week-1', label: 'Chaque semaine', unit: 'week', interval: 1 },
  { key: 'week-2', label: 'Toutes les 2 semaines', unit: 'week', interval: 2 },
  { key: 'month-1', label: 'Chaque mois, le même jour de la semaine', unit: 'month_weekday', interval: 1 },
] as const;
export type BookingRhythm = (typeof BOOKING_RHYTHMS)[number]['key'];

/** Les réservations d'un rythme, la première comprise, jusqu'à la date donnée. `calendar` : les dates non travaillées qui suivent la première sont sautées. */
export function repeatedSpans(first: Span, rhythm: BookingRhythm, until: string, calendar: WorkCalendar | null): Span[] {
  const { unit, interval } = BOOKING_RHYTHMS.find((r) => r.key === rhythm)!;
  const day = dayOf(first.startAt);
  return seriesDates(day, { unit, interval, until, ...(calendar ? { offDays: 'skip' as const } : {}) }, null, calendar).map((d) => shiftDays(first, dayNumber(d) - dayNumber(day)));
}

/** Pourquoi ces réservations ne se font pas ensemble ; `null` : tout va bien. */
export function seriesProblem(spans: readonly Span[]): string | null {
  const wrong = spans.map(spanProblem).find((p) => p !== null);
  if (wrong) return wrong;
  const sorted = [...spans].sort((a, b) => (a.startAt < b.startAt ? -1 : 1));
  return sorted.some((s, i) => i > 0 && overlaps(sorted[i - 1]!, s)) ? 'Chaque réservation doit finir avant que la suivante commence.' : null;
}

/** La réunion change de jour : une réservation qui couvrait l'ancien jour se décale d'autant. `null` : elle ne bouge pas. */
export function movedToDay(s: Span, from: string, to: string): Span | null {
  if (from === to || from < dayOf(s.startAt) || from > lastDayOf(s)) return null;
  const moved = shiftDays(s, dayNumber(to) - dayNumber(from));
  return spanProblem(moved) === null ? moved : null;
}

type Hours = Pick<MeetingHours, 'start' | 'end'>;
const minutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const DAY = 24 * 60;

/**
 * La réunion du jour `day` change d'heures : une réservation qui les couvrait suit, avec la même marge avant et après (salle prise 15 minutes plus tôt).
 * Une journée entière, ou une réservation posée à d'autres heures, ne bouge pas : `null`.
 */
export function movedToHours(s: Span, day: string, before: Hours, after: Hours): Span | null {
  if (isWholeDays(s) || dayOf(s.startAt) !== day || lastDayOf(s) !== day) return null;
  const start = minutes(timeOf(s.startAt));
  const end = timeOf(s.endAt) === '00:00' ? DAY : minutes(timeOf(s.endAt));
  if (start > minutes(before.start) || end < minutes(before.end)) return null;
  const at = (n: number): string => (n >= DAY ? `${addDays(day, 1)}T00:00` : `${day}T${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`);
  const moved = { startAt: at(Math.max(0, start + minutes(after.start) - minutes(before.start))), endAt: at(Math.min(DAY, end + minutes(after.end) - minutes(before.end))) };
  return (moved.startAt === s.startAt && moved.endAt === s.endAt) || spanProblem(moved) !== null ? null : moved;
}

/** Réunion d'une série, avec ce qu'il faut pour réserver à ses heures. */
export interface MeetingPlace {
  id: string;
  date: string;
  hours: Hours | null;
}

/**
 * La même réservation pour les réunions suivantes : même écart avec la réunion, jour et heures de chacune. Si celle-ci n'a pas d'heures, l'écart ne se
 * mesure pas : une suivante qui en a est réservée exactement aux siennes, sauf pour une journée entière.
 */
export function spansForMeetings(s: Span, here: Omit<MeetingPlace, 'id'>, next: readonly MeetingPlace[]): (Span & { itemId: string })[] {
  return next.map((m) => {
    const moved = shiftDays(s, dayNumber(m.date) - dayNumber(here.date));
    if (!here.hours && m.hours && !isWholeDays(s) && dayOf(moved.startAt) === m.date && lastDayOf(moved) === m.date) return { startAt: `${m.date}T${m.hours.start}`, endAt: `${m.date}T${m.hours.end}`, itemId: m.id };
    return { ...((here.hours && m.hours && movedToHours(moved, m.date, here.hours, m.hours)) || moved), itemId: m.id };
  });
}
