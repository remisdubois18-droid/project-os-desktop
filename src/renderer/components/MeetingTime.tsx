/** Heure de début d'une réunion, écrite devant son titre ; rien pour une journée entière. Le fuseau est nommé s'il n'est pas celui du poste. */
import { meetingHoursLabel, meetingStartLabel, type MeetingHours } from '../../core/contracts/api/meetings';
import { stationZone } from '../../core/meetings/order';

/** « 14 h 00 – 15 h 30 » ; vide pour une journée entière. */
export const meetingHoursText = (hours: MeetingHours | null | undefined): string => (hours ? meetingHoursLabel(hours, stationZone()) : '');

/** `away` : heures d'une réunion posée dans un autre fuseau, déjà ramenée à l'heure d'ici (D-1256). */
export function MeetingTime({ hours, away }: { hours: MeetingHours | null | undefined; away?: { start: string; whole: string } | undefined }) {
  if (!hours) return null;
  return (
    <>
      <span data-meeting-time={hours.start} title={away?.whole ?? meetingHoursText(hours)}>
        {away?.start ?? meetingStartLabel(hours, stationZone())}
      </span>{' '}
    </>
  );
}
