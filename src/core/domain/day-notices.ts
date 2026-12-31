/**
 * Prévenir à l'heure d'une tâche du plan (D-1566, UC-16) : quelles lignes sonnent, et quand. Fonctions pures. Les lignes et leurs heures sont celles que
 * « Mon plan du jour » montre : une tâche pas faite la veille sonne donc à la même heure, comme elle s'affiche.
 */
import type { MyDay } from '../contracts/api/myday';
import { localInstant } from '../reminders/personal';
import { dayView, type DayLine } from './day-plan';
import { plural } from './text';

export interface HourNotice {
  line: DayLine;
  /** Instant de l'heure choisie, en millisecondes. */
  at: number;
}

/** À l'ouverture, une heure passée depuis plus longtemps ne sonne plus. */
const LATE_AT_START = 10 * 60_000;
/** Ordinateur en veille ou Espace de travail verrouillé à l'heure dite : on le dit encore, une heure au plus. */
export const LATE_MAX = 60 * 60_000;

/** `off` : jour non travaillé, où seule une tâche prévue ce jour-là sonne. `meetings` : réunions de ce jour, qui ont leurs propres heures. */
export function hourNotices(d: MyDay, day: string, off: boolean, meetings: ReadonlySet<string>): HourNotice[] {
  return dayView(d, day)
    .today.filter((l) => !l.done && l.start !== null && !meetings.has(l.id) && (!off || l.day === day || l.dueOn === day))
    .flatMap((line) => {
      const at = localInstant(day, line.start!);
      return at === null ? [] : [{ line, at: Date.parse(at) }];
    })
    .sort((a, b) => a.at - b.at || a.line.id.localeCompare(b.line.id));
}

/**
 * Lignes dont l'heure est venue depuis le dernier tour (`checked` ; 0 : premier tour). Une tâche posée à une heure déjà passée ne sonne donc pas, et
 * une tâche déplacée plus tard sonne à sa nouvelle heure.
 */
export function hoursReached(notices: readonly HourNotice[], checked: number, now: number): HourNotice[] {
  const since = checked === 0 ? now - LATE_AT_START : Math.max(checked, now - LATE_MAX);
  return notices.filter((n) => n.at > since && n.at <= now);
}

export function nextHour(notices: readonly HourNotice[], now: number): string | null {
  const next = Math.min(...notices.map((n) => n.at).filter((at) => at > now));
  return Number.isFinite(next) ? new Date(next).toISOString() : null;
}

/** Notification du poste : un nombre, jamais un titre. */
export const tasksNowText = (n: number): string => `${plural(n, 'tâche prévue', 'tâches prévues')} maintenant`;
