/**
 * Heures d'un automatisme programmé (D-705), en fonctions pures. Un moment s'écrit « AAAA-MM-JJTHH:MM » à l'heure de l'ordinateur : il se compare
 * comme un texte, et un changement d'heure ne le déplace pas. Seul le dernier moment passé compte : application fermée trois semaines, un
 * automatisme de chaque lundi agit une fois à l'ouverture, pas trois.
 */
import type { FlowRhythm } from '../contracts/api/flows';
import { weekdayOf } from './automation-dates';
import { addDays, toIsoDate } from './dates';

/** Un mois et ses bords : tout rythme permis y tombe au moins une fois. */
const SPAN_DAYS = 32;

const two = (n: number): string => String(n).padStart(2, '0');
export const localMinute = (at: Date): string => `${toIsoDate(at)}T${two(at.getHours())}:${two(at.getMinutes())}`;

/** Un mois trop court : son dernier jour. */
function fallsOn(every: FlowRhythm, day: string): boolean {
  if (every.unit === 'week') return every.days.includes(weekdayOf(day));
  const n = Number(day.slice(8, 10));
  return n === every.day || (n < every.day && addDays(day, 1).endsWith('-01'));
}

/** Dernier moment venu, `now` compris. */
export function lastTime(every: FlowRhythm, at: string, now: string): string | null {
  for (let i = 0; i <= SPAN_DAYS; i += 1) {
    const day = addDays(now.slice(0, 10), -i);
    if (fallsOn(every, day) && `${day}T${at}` <= now) return `${day}T${at}`;
  }
  return null;
}

/** Prochain moment, après `now`. */
export function nextTime(every: FlowRhythm, at: string, now: string): string | null {
  for (let i = 0; i <= SPAN_DAYS; i += 1) {
    const day = addDays(now.slice(0, 10), i);
    if (fallsOn(every, day) && `${day}T${at}` > now) return `${day}T${at}`;
  }
  return null;
}

/* ------------------------------------------------------------------------------------------------ Mots */

/** 0 lundi … 6 dimanche. */
export const WEEKDAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'] as const;

export const hourText = (at: string): string => `${Number(at.slice(0, 2))} h${at.slice(3) === '00' ? '' : ` ${at.slice(3)}`}`;
export const monthDayText = (day: number): string => (day === 31 ? 'le dernier jour' : `le ${day === 1 ? '1er' : day}`);

function daysText(days: readonly number[]): string {
  if (days.length === 7) return 'chaque jour';
  if (days.join() === '0,1,2,3,4') return 'du lundi au vendredi';
  const names = days.map((d) => WEEKDAYS[d]!);
  return `chaque ${[names.slice(0, -1).join(', '), names.at(-1)!].filter(Boolean).join(' et ')}`;
}

/** « chaque lundi à 9 h », « le 1er de chaque mois à 8 h 30 ». */
export const rhythmText = (every: FlowRhythm, at: string): string => `${every.unit === 'week' ? daysText(every.days) : `${monthDayText(every.day)} de chaque mois`} à ${hourText(at)}`;
