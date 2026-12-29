/** Salle choisie dès la planification d'une réunion (D-1070) : ce qui est libre à ses dates et heures, puis la réservation une fois la réunion créée. */
import { useEffect } from 'react';
import { wholeDays, type Span } from '../../../core/bookings';
import type { MeetingHours } from '../../../core/contracts/api/meetings';
import { isIsoDate } from '../../../core/domain/dates';
import { plural } from '../../../core/domain/text';
import { call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { refusalText } from '../../api/refusal';
import { FormField } from '../../components/ui';
import type { MeetingRoomGesture, PickedRoom } from '../types';
import { offersBookings } from './offer';

type Hours = Pick<MeetingHours, 'start' | 'end'> | null;

/** Moments d'une réunion à ces dates : ses heures, sinon la journée entière. */
export const meetingSpans = (dates: readonly string[], hours: Hours): Span[] =>
  dates.filter((d) => isIsoDate(d)).map((d) => (hours ? { startAt: `${d}T${hours.start}`, endAt: `${d}T${hours.end}` } : wholeDays(d, d)));

function Choice({ id, dates, hours, value, onChange, disabled }: Parameters<MeetingRoomGesture['Choice']>[0]) {
  const things = useQuery(() => call('bookings.things', {}), []);
  const spans = meetingSpans(dates, hours);
  const free = useQuery(async () => {
    const [first, ...also] = spans;
    return first ? new Map((await call('bookings.free', { ...first, ...(also.length ? { also } : {}) })).map((f) => [f.thingId, f.free > 0])) : null;
  }, [JSON.stringify(spans)]);
  const rooms = (things.data?.things ?? []).filter((t) => t.kind === 'room' && !t.retired);
  // Salle retirée de la liste pendant que la fenêtre est ouverte : elle ne se réserve plus.
  const gone = value !== null && things.data !== undefined && !rooms.some((r) => r.id === value.id);
  useEffect(() => {
    if (gone) onChange(null);
  }, [gone, onChange]);
  if (things.failed) return <p className="small muted">Les salles n’ont pas pu être lues : vous pourrez en réserver une dans la réunion.</p>;
  if (rooms.length === 0) return null;
  const isFree = (roomId: string) => free.data?.get(roomId);
  const taken = value !== null && isFree(value.id) === false;
  const say = (roomId: string) => (isFree(roomId) === undefined ? '' : isFree(roomId) ? ' (libre)' : ' (pas libre)');
  return (
    <FormField label="Salle" htmlFor={id} hint={spans.length === 0 ? 'Choisissez d’abord la date de la réunion.' : hours ? 'Facultatif. Réservée avec la réunion.' : 'Facultatif. Réservée toute la journée : donnez les heures de la réunion pour la réserver moins longtemps.'}>
      <select id={id} value={value?.id ?? ''} disabled={disabled || spans.length === 0} aria-describedby={taken ? `${id}-taken` : undefined} onChange={(e) => {
        const room = rooms.find((r) => r.id === e.target.value);
        onChange(room ? { id: room.id, name: room.name, place: room.place } : null);
      }}>
        <option value="">Aucune</option>
        {rooms.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
            {r.place ? `, ${r.place}` : ''}
            {say(r.id)}
          </option>
        ))}
      </select>
      {taken && (
        <p id={`${id}-taken`} role="alert" className="small meetings-dirty" data-room-taken>
          {spans.length === 1 ? 'Cette salle n’est pas libre à ce moment : la réunion serait planifiée sans salle.' : 'Cette salle n’est pas libre à toutes les dates : les réunions des dates déjà prises resteraient sans salle.'}
        </p>
      )}
    </FormField>
  );
}

/** Réserve la salle pour des réunions qui viennent d'être créées. Une date prise entre-temps est laissée et dite, jamais réservée en double. */
async function book({ projectId, room, meetings, hours }: { projectId: string; room: PickedRoom; meetings: readonly { id: string; date: string }[]; hours: Hours }): ReturnType<MeetingRoomGesture['book']> {
  const slots = meetings.map((m) => ({ ...meetingSpans([m.date], hours)[0]!, itemId: m.id }));
  try {
    if (slots.length === 1) {
      const { itemId, ...span } = slots[0]!;
      const r = await call('bookings.save', { thingId: room.id, quantity: 1, label: '', projectId, itemId, ...span });
      return r.saved ? { booked: [itemId], problem: null } : { booked: [], problem: `« ${room.name} » vient d’être prise à ce moment.` };
    }
    const r = await call('bookings.saveSeries', { thingId: room.id, quantity: 1, label: '', projectId, slots, ifTaken: 'skip' });
    const taken = new Set(r.taken.map((t) => t.startAt));
    const booked = r.saved ? slots.filter((s) => !taken.has(s.startAt)).map((s) => s.itemId) : [];
    return { booked, problem: taken.size === 0 ? null : `« ${room.name} » n’est pas libre à ${plural(taken.size, 'date', 'dates')} sur ${slots.length}.` };
  } catch (e) {
    return { booked: [], problem: refusalText(toApiError(e)) };
  }
}

export const meetingRoom: MeetingRoomGesture = { offered: offersBookings, Choice, book };
