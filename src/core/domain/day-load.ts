/** Temps d'une journée (D-1100, UC-16) : ce qui est prévu, les réunions, ce qui reste libre. Fonctions pures. */
import type { MeetingHours } from '../contracts/api/meetings';

/** Durée d'une journée tant que la personne n'en a pas choisi une autre. */
export const DAY_MINUTES = 7 * 60;

const minuteOf = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

/** Temps passé en réunion : deux réunions qui se chevauchent ne comptent pas deux fois. */
export function meetingMinutes(hours: readonly Pick<MeetingHours, 'start' | 'end'>[]): number {
  const spans = hours.map((h) => [minuteOf(h.start), minuteOf(h.end)] as const).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  let total = 0;
  let until = 0;
  for (const [from, to] of spans) {
    total += Math.max(0, to - Math.max(from, until));
    until = Math.max(until, to);
  }
  return total;
}

export interface DayLoad {
  /** Durées prévues des lignes du jour, faites ou non. */
  planned: number;
  meetings: number;
  /** Réunions du jour sans heures : leur temps n'est pas compté. */
  untimed: number;
  /** Ce qui reste de la journée ; négatif : la journée déborde. */
  free: number;
}

/**
 * Une réunion rangée dans le plan compte par ses heures, pas en plus par sa durée prévue. Ce qui est déjà fait a pris du temps aujourd'hui : il
 * compte aussi, le temps libre ne remonte donc pas quand une case se coche.
 */
export function dayLoad(lines: readonly { id: string; minutes: number | null }[], meetings: readonly { id: string; hours?: Pick<MeetingHours, 'start' | 'end'> | null | undefined }[], length: number): DayLoad {
  const timed = meetings.filter((m) => m.hours);
  const counted = new Set(timed.map((m) => m.id));
  const planned = lines.reduce((n, l) => n + (counted.has(l.id) ? 0 : (l.minutes ?? 0)), 0);
  const met = meetingMinutes(timed.map((m) => m.hours!));
  const sized = new Set(lines.filter((l) => l.minutes !== null).map((l) => l.id));
  return { planned, meetings: met, untimed: meetings.filter((m) => !m.hours && !sized.has(m.id)).length, free: length - planned - met };
}
