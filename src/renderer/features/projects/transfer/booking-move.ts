/** Réservations qui suivent leur élément, dans une fusion ou vers un autre projet (D-861) : même salle, mêmes heures, même personne ; seul le lien change. */
import type { Booking } from '../../../../core/contracts/api/bookings';
import type { MovableBooking } from '../../../../core/transfer/project-transfer';
import type { CopyCall } from '../project-copy/project-copy-run';

export async function readMovableBookings(call: CopyCall, projectId: string): Promise<MovableBooking[]> {
  return ((await call('bookings.list', { projectId })) as Booking[]).flatMap((b) => (b.itemId === null ? [] : [{ id: b.id, itemId: b.itemId, movable: b.may === 'change' }]));
}

/**
 * Rend `false` si la réservation n'est plus à `from`, ou si le projet d'arrivée la refuse. Elle garde sa place : rien n'est demandé de nouveau, même si
 * la salle a été retirée de la liste ou réservée deux fois depuis.
 */
export async function moveBooking(call: CopyCall, id: string, from: { projectId: string; itemId: string }, to: { projectId: string; itemId: string }): Promise<boolean> {
  const b = ((await call('bookings.list', from)) as Booking[]).find((x) => x.id === id);
  if (!b) return false;
  try {
    await call('bookings.save', { id, rev: b.rev, thingId: b.thingId, startAt: b.startAt, endAt: b.endAt, quantity: b.quantity, label: b.label, ...to, anyway: true, restoring: true });
    return true;
  } catch (e) {
    if ((e as { code?: unknown }).code !== 'FORBIDDEN') throw e;
    return false;
  }
}
