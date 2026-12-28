/** Jour et heure des fenêtres d'un déroulé, à l'heure du poste. */
import { localDay, localInstant, localTime } from '../../../core/reminders/personal';

export const toDay = (iso: string): string => localDay(new Date(iso));
export const toTime = (iso: string): string => localTime(new Date(iso));

/**
 * Instant saisi, `null` s'il manque le jour ou l'heure. Un jour et une heure laissés tels quels gardent l'instant d'origine, secondes comprises : au
 * passage à l'heure d'hiver, 02:30 existe deux fois.
 */
export const instantOf = (kept: string, v: { day: string; time: string }): string | null => (v.day === toDay(kept) && v.time === toTime(kept) ? kept : localInstant(v.day, v.time));
