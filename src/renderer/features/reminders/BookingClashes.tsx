/**
 * Réservations de salles et de matériel dans « Rappels » : celles de la personne qui sont en conflit (D-822), et le message quand une réunion déplacée
 * emmène les siennes, ou qu'une réunion annulée les libère (D-821), d'où que le geste vienne.
 */
import { useEffect, useRef } from 'react';
import { bookingLine, datesText, spanText, thingText } from '../../../core/bookings/words';
import type { BookingClash } from '../../../core/contracts/api/bookings';
import { plural } from '../../../core/domain/text';
import { saveAgain } from '../../api/bookings';
import { call, onAppEvent, toApiError, withBatch } from '../../api/client';
import { useQuery, type QueryState } from '../../api/hooks';
import { refusalText } from '../../api/refusal';
import { ReadFailed } from '../../components/query-state';
import { useToast } from '../../components/toast';
import type { Route } from '../../shell/navigation';

export const CLASHES_TITLE = 'Réservations en conflit';
const TO_BOOKINGS: Route = { kind: 'section', key: 'bookings' };
const HOUR_MS = 3_600_000;

/** Monté une fois, avec le bouton « Rappels ». */
export function useBookingClashes(onOpen: (route: Route) => void): QueryState<BookingClash[]> {
  const q = useQuery(() => call('bookings.conflicts', {}), []);
  const { reload } = q;
  // Une réservation passée n'est plus un conflit, même si personne n'écrit rien.
  useEffect(() => {
    const timer = setInterval(reload, HOUR_MS);
    return () => clearInterval(timer);
  }, [reload]);
  const toast = useToast();
  const now = useRef({ toast, onOpen });
  now.current = { toast, onOpen };
  useEffect(
    () =>
      onAppEvent('data.changed', (notices) => {
        if (notices.some((n) => n.action === 'booking.cancelled')) {
          call('bookings.takeReleased', {}).then(
            (freed) => {
              if (freed.length === 0) return;
              const one = freed[0]!;
              const back = () => withBatch(async (by) => { for (const b of freed) await saveAgain(b, undefined, by); });
              now.current.toast.info(freed.length === 1 ? `Réunion annulée, réservation annulée aussi : ${thingText(one.thingName, one.quantity)}, ${spanText(one)}.` : `Réunion annulée, ${freed.length} réservations annulées aussi.`, {
                actions: [{ label: freed.length === 1 ? 'Garder la réservation' : 'Garder les réservations', run: () => void back().catch((e: unknown) => now.current.toast.error('La réservation n’a pas été remise.', [refusalText(toApiError(e))])) }],
              });
            },
            () => undefined,
          );
        }
        // Déplacée par un collègue, la réservation donne le même événement : seules celles d'ici sont rendues.
        if (!notices.some((n) => n.action === 'booking.moved')) return;
        call('bookings.takeMoved', {}).then(
          (moved) => {
            if (moved.length === 0) return;
            const one = moved[0]!;
            const clashes = moved.filter((b) => b.clash).length;
            const said = moved.length === 1 ? `Réservation déplacée avec la réunion : ${thingText(one.thingName, one.quantity)}, ${spanText(one)}.` : `Réservations déplacées avec leurs réunions : ${datesText(moved)}.`;
            const warned = clashes === 0 ? '' : moved.length === 1 ? ' Déjà pris à ce moment : la réservation est en conflit.' : ` ${plural(clashes, 'est en conflit', 'sont en conflit')} avec une autre réservation.`;
            now.current.toast.info(said + warned, { actions: [{ label: 'Voir', run: () => now.current.onOpen(TO_BOOKINGS) }] });
          },
          () => undefined,
        );
      }),
    [],
  );
  return q;
}

export function BookingClashes({ read, onOpen }: { read: QueryState<BookingClash[]>; onOpen(route: Route): void }) {
  const list = read.data ?? [];
  if (list.length === 0 && !read.failed) return null;
  return (
    <section className="reminders-group" aria-label={CLASHES_TITLE} data-testid="reminders-bookings">
      <h3>
        {CLASHES_TITLE}
        {read.data ? ` (${list.length})` : ''}
      </h3>
      {read.failed && <ReadFailed what="les réservations en conflit" error={read.error!} onRetry={read.reload} stale={read.data !== undefined} />}
      <ul className="reminders-list">
        {list.map(({ booking: b, others }) => (
          <li key={b.id}>
            <button type="button" className="reminders-line" onClick={() => onOpen(TO_BOOKINGS)}>
              {thingText(b.thingName, b.quantity)}, {spanText(b)}
              <span className="reminders-meta">{others.length > 0 ? `Aussi réservé : ${others.map(bookingLine).join(' ; ')}` : 'Il n’y a plus assez d’exemplaires.'}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
