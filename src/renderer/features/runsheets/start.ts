/** Début proposé : 20 h le jour de l'élément s'il est à venir, sinon demain. Une opération se fait souvent le soir. */
import { addDays } from '../../../core/domain/dates';
import { localDay, localInstant } from '../../../core/reminders/personal';

export function defaultStart(day: string | null, now = new Date()): string {
  const today = localDay(now);
  return localInstant(day !== null && day >= today ? day : addDays(today, 1), '20:00')!;
}
