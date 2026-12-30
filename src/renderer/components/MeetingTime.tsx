/** Heure de début d'une réunion, écrite devant son titre ; rien pour une journée entière. Le fuseau est nommé s'il n'est pas celui du poste. */
import { meetingHoursLabel, type MeetingHours } from '../../core/contracts/api/meetings';
import { hoursWithHere, startWithHere } from '../../core/meetings/here';
import { stationZone } from '../../core/meetings/order';

/** « 14 h 00 – 15 h 30 » ; vide pour une journée entière. */
export const meetingHoursText = (hours: MeetingHours | null | undefined): string => (hours ? meetingHoursLabel(hours, stationZone()) : '');

/** `date` : jour de la réunion, pour dire aussi l'heure d'ici si elle est posée ailleurs ; `away` : ses heures d'origine, quand elle est déjà ramenée à l'heure d'ici (D-1256). */
export function MeetingTime({ hours, date, away }: { hours: MeetingHours | null | undefined; date?: string | null | undefined; away?: { start: string; whole: string } | undefined }) {
  if (!hours) return null;
  return (
    <>
      <span data-meeting-time={hours.start} title={away?.whole ?? hoursWithHere(date, hours, stationZone())}>
        {away?.start ?? startWithHere(date, hours, stationZone())}
      </span>{' '}
    </>
  );
}
