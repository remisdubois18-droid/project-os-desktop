/** Heure de début d'une réunion, écrite devant son titre ; rien pour une journée entière. Le fuseau est nommé s'il n'est pas celui du poste. */
import { meetingHoursLabel, meetingStartLabel, type MeetingHours } from '../../core/contracts/api/meetings';
import { stationZone } from '../../core/meetings/order';

/** « 14 h 00 – 15 h 30 » ; vide pour une journée entière. */
export const meetingHoursText = (hours: MeetingHours | null | undefined): string => (hours ? meetingHoursLabel(hours, stationZone()) : '');

export function MeetingTime({ hours }: { hours: MeetingHours | null | undefined }) {
  if (!hours) return null;
  return (
    <>
      <span data-meeting-time={hours.start} title={meetingHoursText(hours)}>
        {meetingStartLabel(hours, stationZone())}
      </span>{' '}
    </>
  );
}
