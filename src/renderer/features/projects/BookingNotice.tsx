/** Dans une question de suppression : les salles et le matériel réservés pour ces éléments restent réservés (D-1384). */
import { keptBookingsText } from '../../../core/bookings/kept';
import { nowMoment } from '../../api/bookings';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';

export function BookingNotice({ projectId, itemIds }: { projectId: string; itemIds: readonly string[] }) {
  const coming = useQuery(() => call('bookings.list', { projectId, from: nowMoment() }), [projectId], () => false);
  const text = keptBookingsText(coming.data ?? [], itemIds);
  return text ? (
    <p className="banner banner-warning small" role="note" data-testid="booking-notice">
      {text}
    </p>
  ) : null;
}
