/**
 * Rappels posés par la personne (D-602) : « me le rappeler » à une date et une heure, ou un certain temps avant l'échéance d'un élément. Pur.
 * Les heures sont celles du poste ; un rappel lié à l'échéance la suit quand elle change.
 */
import { addDays } from '../domain/dates';
import { plural } from '../domain/text';

export type ReminderWhen =
  /** Instant choisi (ISO, UTC). */
  | { kind: 'at'; at: string }
  /** `daysBefore` jours avant l'échéance, à l'heure `time` (HH:MM) du poste. */
  | { kind: 'due'; daysBefore: number; time: string };

export const REMINDER_NOTE_MAX = 200;
export const REMINDER_DAYS_BEFORE_MAX = 60;
export const REMINDERS_MAX = 500;
/** Au-delà, un automatisme n'en pose plus : le reste est gardé pour la personne (D-603). */
export const AUTO_REMINDERS_MAX = 400;

/** Date et heure du poste → instant ISO ; `null` si elles ne forment pas une date réelle. */
export function localInstant(day: string, time: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(`${day}T${time}`);
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  const at = new Date(y, mo - 1, d, h, mi);
  // Heure sautée au passage à l'heure d'été : acceptée (une heure plus tard) ; jour ou mois impossible : refusé.
  return at.getFullYear() === y && at.getMonth() === mo - 1 && at.getDate() === d && h < 24 && mi < 60 ? at.toISOString() : null;
}

/** Rappels arrivés à l'heure, à l'écran et sur le poste. « Demandés » serait faux : un automatisme a pu les poser (D-603). */
export const remindersNow = (n: number): string => `${plural(n, 'rappel', 'rappels')} pour maintenant`;

const two = (n: number): string => String(n).padStart(2, '0');
export const localDay = (at: Date): string => `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
export const localTime = (at: Date): string => `${two(at.getHours())}:${two(at.getMinutes())}`;

/** Instant du rappel ; `null` : lié à une échéance que l'élément n'a pas (ou plus). */
export const reminderInstant = (when: ReminderWhen, due: string | null): string | null => (when.kind === 'at' ? when.at : due === null ? null : localInstant(addDays(due, -when.daysBefore), when.time));

export interface ReminderPreset {
  key: string;
  label: string;
  when: ReminderWhen;
}

const MORNING = '09:00';

/** Choix tout faits. Un choix déjà passé n'est pas proposé ; ceux de l'échéance seulement si l'élément en a une. */
export function reminderPresets(now: Date, due: string | null): ReminderPreset[] {
  const today = localDay(now);
  const weekday = now.getDay();
  const monday = addDays(today, weekday === 0 ? 1 : 8 - weekday);
  const all: ReminderPreset[] = [
    { key: 'hour', label: 'Dans 1 heure', when: { kind: 'at', at: new Date(now.getTime() + 3_600_000).toISOString() } },
    { key: 'tomorrow', label: 'Demain à 9 h', when: { kind: 'at', at: localInstant(addDays(today, 1), MORNING)! } },
    // Le dimanche, lundi est demain : un seul des deux.
    ...(weekday === 0 ? [] : [{ key: 'monday', label: 'Lundi à 9 h', when: { kind: 'at', at: localInstant(monday, MORNING)! } as const }]),
    { key: 'due-eve', label: 'La veille de l’échéance à 9 h', when: { kind: 'due', daysBefore: 1, time: MORNING } },
    { key: 'due-day', label: 'Le jour de l’échéance à 9 h', when: { kind: 'due', daysBefore: 0, time: MORNING } },
  ];
  return all.filter((p) => {
    const at = reminderInstant(p.when, due);
    return at !== null && at > now.toISOString();
  });
}
