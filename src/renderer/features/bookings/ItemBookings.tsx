/** Dans la fiche d'un élément et dans une réunion : ce qui est réservé pour lui, et « Réserver… » à ses dates (D-808). */
import { useState } from 'react';
import type { Span } from '../../../core/bookings';
import { spanText, thingText } from '../../../core/bookings/words';
import type { Booking } from '../../../core/contracts/api/bookings';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Sign } from '../../components/icons';
import { ReadFailed } from '../../components/query-state';
import { Badge, Button } from '../../components/ui';
import { BookingDialog, daysOf, type BookingStart } from './BookingDialog';
import { bookingName } from './data';

export interface ItemBookingsProps {
  projectId: string;
  item: { id: string; ref: string; title: string };
  from: string | null;
  to: string | null;
  /** Heures d'une réunion. */
  hours?: { start: string; end: string } | null;
  /** Pour une réunion : elle-même, et les suivantes de sa série (D-820). */
  meeting?: BookingStart['meeting'];
  writable: boolean;
  /** La méthode montre l'espace : sinon, seul ce qui est déjà réservé se voit. */
  offered: boolean;
}

const spanFor = ({ from, to, hours }: ItemBookingsProps): Span | undefined => {
  if (from === null) return undefined;
  return hours && hours.end > hours.start ? { startAt: `${from}T${hours.start}`, endAt: `${from}T${hours.end}` } : daysOf(from, to);
};

export function ItemBookings(p: ItemBookingsProps) {
  const [form, setForm] = useState<{ booking: Booking | null } | null>(null);
  const q = useQuery(() => call('bookings.list', { projectId: p.projectId, itemId: p.item.id }), [p.projectId, p.item.id]);
  const list = q.data ?? [];
  const canBook = p.writable && p.offered;
  if (!q.failed && !canBook && list.length === 0) return null;
  const span = spanFor(p);
  return (
    <section className="item-bookings" aria-label="Salles et matériel réservés" data-testid="item-bookings">
      {canBook && (
        <Button size="sm" onClick={() => setForm({ booking: null })}>
          Réserver une salle ou du matériel…
        </Button>
      )}
      {q.failed && <ReadFailed what="les réservations" error={q.error!} onRetry={q.reload} stale={q.data !== undefined} />}
      {list.length > 0 && (
        <ul>
          {list.map((b) => (
            <li key={b.id}>
              <Sign kind="timer" />
              <button type="button" className="link-button" aria-label={bookingName(b)} onClick={() => setForm({ booking: b })}>
                {thingText(b.thingName, b.quantity)}
              </button>
              <span className="muted small">{spanText(b)}</span>
              {b.clash && <Badge tone="danger">Conflit</Badge>}
            </li>
          ))}
        </ul>
      )}
      {form && <BookingDialog booking={form.booking} start={{ projectId: p.projectId, item: p.item, ...(span ? { span } : {}), ...(p.meeting ? { meeting: p.meeting } : {}) }} onClose={() => setForm(null)} />}
    </section>
  );
}
