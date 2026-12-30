/** Une réunion posée dans un autre fuseau, dite aussi à l'heure de ce poste (D-1256). Fonctions pures. */
import { clockLabel, meetingHoursLabel, meetingStartLabel, type MeetingHours, type MeetingSummary } from '../contracts/api/meetings';
import { civilOf, zonedInstant } from '../connectors/agenda/moments';
import { isKnownTimeZone } from '../connectors/ics';
import { formatDateFr } from '../domain/dates';
import { stationZone } from './order';

interface Here {
  date: string;
  start: string;
  end: string;
  endDate: string;
}

/** Jour et heures d'ici ; `null` : mêmes heures qu'ici, ou fuseau que ce poste ne connaît pas. */
export function hoursHere(date: string, hours: MeetingHours | null | undefined, station = stationZone()): Here | null {
  if (!hours || hours.timeZone === station || !isKnownTimeZone(hours.timeZone) || !isKnownTimeZone(station)) return null;
  const from = civilOf(zonedInstant(date, hours.start, hours.timeZone), station);
  const to = civilOf(zonedInstant(date, hours.end, hours.timeZone), station);
  if (from.date === date && to.date === date && from.time === hours.start && to.time === hours.end) return null;
  return { date: from.date, start: from.time, end: to.time, endDate: to.date };
}

/** « 08 h 00 – 09 h 00 (fuseau Australia/Sydney), soit 22 h 00 – 23 h 00 ici, le 30/12/2026 » ; le jour n'est dit que s'il change. */
export function hoursWithHere(date: string | null | undefined, hours: MeetingHours | null | undefined, station = stationZone()): string {
  const label = meetingHoursLabel(hours, station);
  const here = date ? hoursHere(date, hours, station) : null;
  if (!here) return label;
  return `${label}, soit ${clockLabel(here.start)} – ${clockLabel(here.end)} ici${here.date === date ? '' : `, le ${formatDateFr(here.date)}`}`;
}

/** Début écrit devant un titre, à côté d'une date qui reste celle de là-bas : « 08 h 00 (22 h 00 ici, le 30/12/2026) ». */
export function startWithHere(date: string | null | undefined, hours: MeetingHours, station = stationZone()): string {
  const here = date ? hoursHere(date, hours, station) : null;
  return here ? `${clockLabel(hours.start)} (${clockLabel(here.start)} ici${here.date === date ? '' : `, le ${formatDateFr(here.date)}`})` : meetingStartLabel(hours, station);
}

/** Réunion placée à son jour et à son heure d'ici ; `away` : les heures d'origine, à écrire à côté. */
export type MeetingHere = MeetingSummary & { away?: { start: string; whole: string } };

export function meetingHere(m: MeetingSummary, station = stationZone()): MeetingHere {
  const here = m.date ? hoursHere(m.date, m.hours, station) : null;
  if (!here || !m.hours) return m;
  const note = (own: string) => `(${own}, fuseau ${m.hours!.timeZone})`;
  // Une fin le lendemain se compte jusqu'à minuit dans la journée ; le texte garde l'heure vraie.
  const hours = { start: here.start, end: here.endDate === here.date ? here.end : '24:00', timeZone: station };
  const away = {
    start: `${clockLabel(here.start)} ${note(meetingStartLabel(m.hours))}`,
    whole: `${clockLabel(here.start)} – ${clockLabel(here.end)} ${note(meetingHoursLabel(m.hours))}`,
  };
  return { ...m, date: here.date, hours, away };
}
